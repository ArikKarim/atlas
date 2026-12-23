import { pageUrl } from "./routes.js";
import { land, islands } from "./land.js";

export function mountLanding(main) {
  main.innerHTML = `
    <div class="landing">
      <div>
        <h1 id="landing-title">Atlas</h1>
        <p class="tagline">AI policy, in focus.</p>
        <p>Federal AI bills and technology legislation across all 50 states.</p>
        <div class="landing-links">
          <a class="plain" href="${pageUrl("federal")}" data-view-link="tracker">Explore Federal <span aria-hidden="true">→</span></a>
          <a class="plain" href="${pageUrl("state")}" data-view-link="state">Explore States <span aria-hidden="true">→</span></a>
        </div>
      </div>
      <div class="globe-stage">
        <canvas class="globe" tabindex="0" role="img"
          aria-label="ASCII globe. Drag or use arrow keys to rotate. Press space to pause or resume."></canvas>
        <canvas class="flight" aria-hidden="true"></canvas>
      </div>
    </div>`;
  return animateGlobe(main.querySelector(".globe"), main.querySelector(".flight"));
}

// Unit vectors keep the island marks and traveling dots on the same sphere.
const radians = Math.PI / 180;
function unit([lon, lat]) {
  const phi = lat * radians, lambda = lon * radians;
  return [Math.cos(phi) * Math.sin(lambda), Math.sin(phi), Math.cos(phi) * Math.cos(lambda)];
}
const islandPoints = islands.map(unit);

// For a far-side origin or destination, follow an elevated great circle in 3D.
// The projected arc is visible beyond the rim even when its depth is negative.
function route(a, b) {
  const start = a.xyz, end = b.xyz;
  if (a.z < 0 || b.depth < 0) {
    const angle = Math.acos(start.reduce((sum, v, i) => sum + v * end[i], 0));
    return { start, end, angle };
  }
  const dx = b.x - a.x, dy = b.y - a.y;
  const side = Math.sign(a.x * dy - a.y * dx) || 1;
  const length = Math.hypot(dx, dy);
  return { start, end, nx: side * dy / length, ny: -side * dx / length };
}

function arcPoint(a, b, path, t) {
  const u = 1 - t;
  if (path.angle) {
    const height = 1 + .18 * Math.sin(Math.PI * t);
    const scale = height / Math.sin(path.angle);
    const from = scale * Math.sin(u * path.angle);
    const to = scale * Math.sin(t * path.angle);
    return a.map((v, i) => from * v + to * b[i]);
  }
  const lift = 4 * t * u;
  return [
    u * a[0] + t * b[0] + lift * (1.16 * path.nx - (a[0] + b[0]) / 2),
    u * a[1] + t * b[1] + lift * (1.16 * path.ny - (a[1] + b[1]) / 2),
    u * a[2] + t * b[2],
  ];
}

// Rotate a small circle on the sphere with its impact point. Each character
// has its own depth, so a wave can pass partly across the horizon.
function ringPoint([x, y, z], arc, bearing) {
  const d = Math.hypot(x, y);
  const c = d ? x / d : 1, s = d ? y / d : 0;
  const along = Math.sin(arc) * Math.cos(bearing);
  const across = Math.sin(arc) * Math.sin(bearing);
  const radial = d * Math.cos(arc) + z * along;
  return [c * radial - s * across, s * radial + c * across, z * Math.cos(arc) - d * along];
}

// Sample the same half-degree land mask used by the ASCII renderer.
function onLand(row, column) {
  const bit = row * 720 + ((column + 720) % 720);
  return Boolean(land.charCodeAt(bit >> 3) & (128 >> (bit & 7)));
}

const speed = 6;
const travel = 2.6;
const ripple = .85;

function randomRoute(longitude, tilt, sides) {
  const now = camera(longitude, tilt);
  const arrival = camera(longitude + speed * travel, tilt);
  const pool = new Uint32Array(256);
  let cursor = pool.length;
  function next() {
    if (cursor === pool.length) {
      crypto.getRandomValues(pool);
      cursor = 0;
    }
    return pool[cursor++];
  }
  const nearStart = sides & 1;
  const nearEnd = sides & 2;
  const starts = [], ends = [];
  for (let i = 0; i < 1800 && (starts.length < 16 || ends.length < 16); i++) {
    // Uniform spherical samples avoid overrepresenting polar land.
    const row = Math.floor(Math.acos(2 * next() / 2 ** 32 - 1) / radians * 2);
    const col = Math.floor(next() / 2 ** 32 * 720);
    if (row < 4 || row >= 356) continue;
    if (!onLand(row, col) || !onLand(row - 4, col) || !onLand(row + 4, col) ||
        !onLand(row, col - 5) || !onLand(row, col + 5)) continue;
    const xyz = unit([col / 2 - 179.75, 89.75 - row / 2]);
    const [x, y, z] = now(xyz);
    const depth = arrival(xyz)[2];
    const candidate = { xyz, x, y, z, depth };
    if (nearStart ? z > .36 && depth > .25 : z < -.15 && depth < 0) starts.push(candidate);
    if (nearEnd ? depth > .36 && z > .25 : depth < -.04) ends.push(candidate);
  }
  let best = 0, pair;
  for (const a of starts) {
    for (const b of ends) {
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const clearance = Math.abs(a.x * b.y - a.y * b.x);
      if (distance > .8 && distance < 1.5 && clearance > .35) return route(a, b);
      if (distance > best && clearance > .05) {
        best = distance;
        pair = [a, b];
      }
    }
  }
  return pair && route(...pair);
}

function camera(longitude, tilt) {
  const sin = Math.sin(longitude * radians), cos = Math.cos(longitude * radians);
  const up = Math.sin(tilt * radians), front = Math.cos(tilt * radians);
  return ([x, y, z]) => {
    const depth = z * cos + x * sin;
    return [x * cos - z * sin, depth * up - y * front, depth * front + y * up];
  };
}

const lifetime = travel + ripple;

function flightPoint(a, b, path, time) {
  const t = Math.min(1, time);
  return arcPoint(a, b, path, t - .32 * Math.sin(2 * Math.PI * t) / (2 * Math.PI));
}

// Compare the projected heads and wakes during the time the flights overlap.
// A drag can change that projection, so this is a preference at launch.
function separation(path, flights, longitude, tilt) {
  let gap = Infinity;
  for (const other of flights) {
    for (let dt = 0; dt < lifetime - other.elapsed; dt += .12) {
      const view = camera(longitude + speed * dt, tilt);
      const positions = (p, age) => {
        const a = view(p.start), b = view(p.end);
        return [0, .11, .22].map(lag =>
          flightPoint(a, b, p, Math.max(0, age / travel - lag)));
      };
      const next = positions(path, dt);
      const current = positions(other.path, other.elapsed + dt);
      for (const [x, y] of next) {
        for (const [u, v] of current) gap = Math.min(gap, Math.hypot(x - u, y - v));
      }
    }
  }
  return gap;
}

function launch(flights, longitude, tilt, compact) {
  // Keep the hemisphere draw independent of the spacing preference.
  const bits = new Uint32Array(1);
  let sides;
  do { sides = crypto.getRandomValues(bits)[0] & 3; } while (!sides);
  let chosen, best = -1;
  for (let i = 0; i < 8; i++) {
    const path = randomRoute(longitude, tilt, sides);
    if (!path) continue;
    const gap = separation(path, flights, longitude, tilt);
    if (gap > best) {
      best = gap;
      chosen = path;
    }
    if (best >= (compact ? .38 : .3)) break;
  }
  if (chosen) flights.push({ path: chosen, elapsed: 0 });
}

export function animateGlobe(canvas, overlay) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = motion.matches, longitude = -42, tilt = 19, velocity = speed;
  let drag, frame, last = 0, rows = [];

  // Invert the orthographic projection once per resize or tilt. A spin
  // then requires only a longitude offset into the packed land mask.
  function project() {
    const size = canvas.clientWidth;
    if (!size) return;
    const pixels = Math.round(size * Math.min(devicePixelRatio, 2));
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    const extent = Math.round(pixels * 1.32);
    if (overlay.width !== extent) overlay.width = overlay.height = extent;
    const count = Math.max(30, Math.min(54, Math.round(size / 9)));
    const step = pixels / count;
    ctx.font = step + 'px "Courier New", monospace';
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    const dx = ctx.measureText("0").width;
    const sin = Math.sin(tilt * radians), cos = Math.cos(tilt * radians);
    rows = [];
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * i + 1) / count;
      const half = Math.floor(Math.sqrt(1 - y*y) * pixels / (2 * dx));
      const cells = [];
      for (let j = -half; j < half; j++) {
        const x = (2*j + 1) * dx / pixels;
        const z = Math.sqrt(Math.max(0, 1 - x*x - y*y));
        const latitude = Math.asin(y*cos + z*sin) / radians;
        const offset = Math.atan2(x, z*cos - y*sin) / radians;
        const row = Math.max(0, Math.min(359, Math.floor(2 * (90 - latitude))));
        cells.push({ row, offset, glyph: z > .8 ? "@" : z > .52 ? "0" : z > .27 ? "o" : "+" });
      }
      rows.push({ cells, y: (i + .5) * step });
    }
    draw();
  }

  const flights = [];
  let untilLaunch = 0;

  function details(size) {
    const view = camera(longitude, tilt);
    const radius = size / 2;
    const scale = size / canvas.clientWidth;
    ctx.save();
    ctx.translate(radius, radius);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    ctx.clip();

    // Project sub-cell islands directly so they cannot slip between samples.
    ctx.globalAlpha = .88;
    ctx.font = 'bold ' + Math.max(6 * scale, size / 64) + 'px monospace';
    const dot = ctx.measureText(".");
    const baseline = (dot.actualBoundingBoxAscent - dot.actualBoundingBoxDescent) / 2;
    for (const point of islandPoints) {
      const [x, y, z] = view(point);
      if (z > 0) ctx.fillText(".", x * radius, y * radius + baseline);
    }

    ctx.restore();
  }

  // A separate transparent layer lets the arc extend beyond the map without
  // enlarging the drag target. Draw it at the display's refresh rate.
  function drawFlight() {
    const pen = overlay.getContext("2d");
    if (!pen) return;
    const size = overlay.width, radius = canvas.width / 2;
    pen.clearRect(0, 0, size, size);
    if (motion.matches || !flights.length) return;
    const view = camera(longitude, tilt);
    const scale = canvas.width / canvas.clientWidth;
    const em = scale * Math.max(9, Math.min(13, canvas.clientWidth / 34));
    pen.save();
    pen.translate(size / 2, size / 2);
    pen.fillStyle = getComputedStyle(canvas).getPropertyValue("--trail").trim();
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    for (const flight of flights) drawStreak(pen, flight, view, radius, em);
    pen.restore();
  }

  function drawStreak(pen, { path, elapsed }, view, radius, em) {
    const a = view(path.start), b = view(path.end);
    pen.font = 'bold ' + em + 'px "Courier New", monospace';
    function glyph([x, y, z], char, opacity) {
      // Only the part of a rear flight outside the globe's outline is visible.
      if (z < 0 && x*x + y*y <= 1 + 1e-8) return;
      pen.globalAlpha = Math.min(1, opacity);
      pen.fillText(char, radius * x, radius * y);
    }

    const time = elapsed / travel;
    const age = (elapsed - travel) / ripple;
    const point = t => flightPoint(a, b, path, t);
    const head = point(time);
    // Space tail glyphs by projected distance so they don't pile up near the rim.
    const ramp = "..::++*";
    const tail = canvas.clientWidth < 310 ? .18 : .22;
    let prev = head;
    for (let i = 1; i <= 64; i++) {
      const lag = tail * i / 64, t = time - lag;
      if (t < 0) break;
      if (t > 1) continue;
      const pos = point(t);
      if (radius * Math.hypot(pos[0] - prev[0], pos[1] - prev[1]) < em * .64) continue;
      const strength = 1 - i / 65;
      glyph(pos, ramp[Math.floor(strength * ramp.length)], strength * .88);
      prev = pos;
    }

    if (age < 1) {
      pen.font = 'bold ' + em * 1.2 + 'px "Courier New", monospace';
      glyph(head, "@", Math.min(time * 12, 1 - age));
    }
    if (age >= 0 && age < 1) {
      pen.font = 'bold ' + em * .85 + 'px "Courier New", monospace';
      for (const delay of [0, .24]) {
        const phase = (age - delay) / (1 - delay);
        if (phase < 0) continue;
        const arc = em * .72 / radius + .12 * (1 - (1 - phase) ** 2);
        const count = Math.max(6, Math.floor(2 * Math.PI * arc * radius / (em * .74)));
        const char = phase < .28 ? "+" : phase < .62 ? "o" : ".";
        for (let i = 0; i < count; i++) {
          glyph(ringPoint(b, arc, i * 2 * Math.PI / count), char, 1 - phase);
        }
      }
    }
  }

  function advance(dt) {
    for (const flight of flights) flight.elapsed += dt;
    while (flights.length && flights[0].elapsed >= lifetime) flights.shift();
    untilLaunch -= dt;
    // Include fading ripples in the cap. Never stack two impacts.
    if (untilLaunch <= 0 && flights.length < 3) {
      const compact = canvas.clientWidth < 310;
      launch(flights, longitude, tilt, compact);
      untilLaunch = (compact ? 1.15 : 1) + Math.random() * .46;
    }
  }

  function draw() {
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = getComputedStyle(canvas).color;
    for (const { cells, y } of rows) {
      let continents = "", ocean = "";
      for (const { row, offset, glyph } of cells) {
        const solid = onLand(row, Math.floor(2 * ((longitude + offset + 540) % 360)));
        continents += solid ? glyph : " ";
        ocean += solid ? " " : ":";
      }
      ctx.globalAlpha = .36;
      ctx.fillText(ocean, size / 2, y);
      ctx.globalAlpha = .85;
      ctx.fillText(continents, size / 2, y);
    }
    details(size);
    drawFlight();
  }

  function rotate(dx, dy) {
    longitude = (longitude + dx) % 360;
    if (dy) {
      tilt = Math.max(-85, Math.min(85, tilt + dy));
      project();
    } else draw();
  }
  let lastMap = 0;
  function tick(now) {
    const dt = Math.min(.08, (now - last) / 1000);
    last = now;
    // Dragging controls the map, but the flight and ripple keep their clock.
    if (!drag) {
      velocity += (speed - velocity) * (1 - Math.exp(-3 * dt));
      longitude = (longitude + velocity * dt) % 360;
    }
    advance(dt);
    if (!drag && now - lastMap >= 32) {
      draw();
      lastMap = now;
    } else drawFlight();
    frame = requestAnimationFrame(tick);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    if (paused || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  canvas.onpointerdown = e => {
    if (drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e;
    velocity = speed;
  };
  canvas.onpointermove = e => {
    if (drag?.pointerId !== e.pointerId) return;
    const scale = 150 / canvas.clientWidth;
    const dx = (drag.clientX - e.clientX) * scale;
    velocity = Math.max(-180, Math.min(180, dx * 1000 / Math.max(8, e.timeStamp - drag.timeStamp)));
    rotate(dx, (e.clientY - drag.clientY) * scale);
    drag = e;
  };
  canvas.onlostpointercapture = e => {
    if (drag?.pointerId !== e.pointerId) return;
    if (e.timeStamp - drag.timeStamp > 100) velocity = speed;
    drag = null;
  };
  canvas.onkeydown = e => {
    if (e.key === " ") {
      paused = !paused;
      schedule();
    } else if (e.key === "ArrowLeft") rotate(-10, 0);
    else if (e.key === "ArrowRight") rotate(10, 0);
    else if (e.key === "ArrowUp") rotate(0, 10);
    else if (e.key === "ArrowDown") rotate(0, -10);
    else return;
    e.preventDefault();
  };
  const preference = () => { paused = motion.matches; draw(); schedule(); };
  const resize = new ResizeObserver(project);
  const theme = new MutationObserver(draw);
  resize.observe(canvas);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  motion.addEventListener("change", preference);
  document.addEventListener("visibilitychange", schedule);
  schedule();
  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    theme.disconnect();
    motion.removeEventListener("change", preference);
    document.removeEventListener("visibilitychange", schedule);
  };
}
