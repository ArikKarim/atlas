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

// Fix the outward direction at launch. The endpoints continue to rotate
// with the sphere while the midpoint clears the silhouette by 16%.
function route(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const side = Math.sign(a.x * dy - a.y * dx) || 1;
  const length = Math.hypot(dx, dy);
  return { start: a.xyz, end: b.xyz, nx: side * dy / length, ny: -side * dx / length };
}

function arcPoint(a, b, path, t) {
  const u = 1 - t;
  const lift = 4 * t * u;
  return [
    u * a[0] + t * b[0] + lift * (1.16 * path.nx - (a[0] + b[0]) / 2),
    u * a[1] + t * b[1] + lift * (1.16 * path.ny - (a[1] + b[1]) / 2),
  ];
}

// Sample the same half-degree land mask used by the ASCII renderer.
function onLand(row, column) {
  const bit = row * 720 + ((column + 720) % 720);
  return Boolean(land.charCodeAt(bit >> 3) & (128 >> (bit & 7)));
}

const speed = 6;
const travel = 2.6;
const ripple = .85;

function randomRoute(longitude, tilt) {
  const now = camera(longitude, tilt);
  const arrival = camera(longitude + speed * (travel + ripple), tilt);
  const candidates = [];
  // Favor inland cells so the dot reads as landing on land even on a small grid.
  for (let i = 0; i < 1800 && candidates.length < 36; i++) {
    const row = 16 + Math.floor(Math.random() * 328);
    const col = Math.floor(Math.random() * 720);
    if (!onLand(row, col) || !onLand(row - 4, col) || !onLand(row + 4, col) ||
        !onLand(row, col - 5) || !onLand(row, col + 5)) continue;
    const point = [col / 2 - 179.75, 89.75 - row / 2];
    const xyz = unit(point);
    const [x, y, z] = now(xyz);
    if (z > .36 && arrival(xyz)[2] > .36) candidates.push({ xyz, x, y });
  }
  let best = 0, pair;
  for (const a of candidates) {
    for (const b of candidates) {
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const clearance = Math.abs(a.x * b.y - a.y * b.x);
      if (distance > .8 && distance < 1.5 && clearance > .35) return route(a, b);
      if (distance > best) {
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

function animateGlobe(canvas, overlay) {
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

  let elapsed = 0, path = randomRoute(longitude, tilt);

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
    if (!path || motion.matches || drag) return;
    const view = camera(longitude, tilt);
    const a = view(path.start), b = view(path.end);
    if (a[2] <= 0 || b[2] <= 0) return;
    const scale = canvas.width / canvas.clientWidth;
    const dot = scale * Math.max(2.6, Math.min(3.8, canvas.clientWidth / 115));
    const color = getComputedStyle(canvas).getPropertyValue("--trail").trim();
    pen.save();
    pen.translate(size / 2, size / 2);
    pen.fillStyle = pen.strokeStyle = color;
    pen.lineCap = "round";

    // Smooth acceleration at takeoff and a tapered wake that catches up
    // with the head when it touches down.
    const time = elapsed / travel;
    const progress = t => t - .32 * Math.sin(2 * Math.PI * t) / (2 * Math.PI);
    const point = t => arcPoint(a, b, path, progress(Math.max(0, Math.min(1, t))));
    const [x, y] = point(time);
    const age = (elapsed - travel) / ripple;
    const alpha = Math.max(0, Math.min(1, time * 12, 1 - age));
    if (time < 1.26) {
      let previous = point(time - .26);
      for (let i = 1; i <= 48; i++) {
        const weight = i / 48;
        const next = point(time - .26 * (1 - weight));
        pen.globalAlpha = alpha * weight ** 1.5;
        pen.lineWidth = dot * (.16 + .65 * weight);
        pen.beginPath();
        pen.moveTo(previous[0] * radius, previous[1] * radius);
        pen.lineTo(next[0] * radius, next[1] * radius);
        pen.stroke();
        previous = next;
      }
    }

    pen.translate(x * radius, y * radius);
    pen.globalAlpha = alpha;
    pen.shadowColor = color;
    pen.shadowBlur = 2.4 * dot;
    pen.beginPath();
    pen.arc(0, 0, dot, 0, 2 * Math.PI);
    pen.fill();
    pen.shadowBlur = 0;
    pen.fillStyle = "#fff";
    pen.beginPath();
    pen.arc(0, 0, dot * .42, 0, 2 * Math.PI);
    pen.fill();

    if (age >= 0 && age < 1) {
      pen.lineWidth = 1.4 * scale;
      for (const delay of [0, .23]) {
        const phase = (age - delay) / (1 - delay);
        if (phase < 0) continue;
        const r = dot + radius * .14 * (1 - (1 - phase) ** 2);
        pen.globalAlpha = .9 * (1 - phase);
        pen.beginPath();
        pen.ellipse(0, 0, r * b[2], r, Math.atan2(b[1], b[0]), 0, 2 * Math.PI);
        pen.stroke();
      }
    }
    pen.restore();
  }

  function advance(dt) {
    elapsed += dt;
    if (Math.abs(velocity - speed) > 12) return;
    if (elapsed >= travel + ripple + .1 || !path) {
      elapsed = 0;
      path = randomRoute(longitude, tilt);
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
    velocity += (speed - velocity) * (1 - Math.exp(-3 * dt));
    longitude = (longitude + velocity * dt) % 360;
    advance(dt);
    if (now - lastMap >= 32) {
      draw();
      lastMap = now;
    } else drawFlight();
    frame = requestAnimationFrame(tick);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    if (paused || drag || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  canvas.onpointerdown = e => {
    if (drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e;
    drawFlight();
    velocity = speed;
    schedule();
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
    path = null;
    schedule();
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
