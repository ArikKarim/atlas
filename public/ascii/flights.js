import { camera, onLand, radians, unit } from "./geography.js";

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

export const speed = 6;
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

const lifetime = travel + ripple;

function flightPoint(a, b, path, time) {
  const t = Math.min(1, time);
  if (path.escape) {
    // Peel away from the rotating origin towards a fixed point in the sky.
    // Stay inside the overlay's 1.32-radius boundary, even during a drag.
    const { nx, ny } = path;
    const u = 1 - t;
    return [
      u*u*a[0] + 2*u*t*nx + t*t*path.escape[0],
      u*u*a[1] + 2*u*t*ny + t*t*path.escape[1],
      u*u*a[2] + t,
    ];
  }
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

function launch(flights, longitude, tilt, compact, escape) {
  // Keep the hemisphere draw independent of the spacing preference.
  const bits = new Uint32Array(1);
  let sides;
  do { sides = crypto.getRandomValues(bits)[0] & 3; } while (!sides);
  if (escape) sides = 3; // Visible launch with a projected arc normal.
  let chosen, best = -1;
  for (let i = 0; i < 8; i++) {
    const path = randomRoute(longitude, tilt, sides);
    if (!path) continue;
    if (escape) {
      const { nx, ny } = path;
      const [x, y] = camera(longitude, tilt)(path.start);
      const turn = x * ny > y * nx ? .76 : -.76;
      path.escape = [nx - turn * ny, ny + turn * nx];
    }
    const gap = separation(path, flights, longitude, tilt);
    if (gap > best) {
      best = gap;
      chosen = path;
    }
    if (best >= (compact ? .38 : .3)) break;
  }
  if (chosen) flights.push({ path: chosen, elapsed: 0 });
}

export function createFlights(canvas, overlay, motion, escapes = false) {
  const flights = [];
  let untilLaunch = 0;
  let ordinaryFlightsLeft = 0;

  // A separate transparent layer lets the arc extend beyond the map without
  // enlarging the drag target. Draw it at the display's refresh rate.
  function draw(longitude, tilt) {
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
    const fade = t => path.escape ? Math.max(0, Math.min(1, (1 - t) * 7)) : 1;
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
      glyph(pos, ramp[Math.floor(strength * ramp.length)], strength * .88 * fade(t));
      prev = pos;
    }

    if (age < 1 && (!path.escape || time < 1)) {
      pen.font = 'bold ' + em * 1.2 + 'px "Courier New", monospace';
      glyph(head, "@", Math.min(time * 12, 1 - age) * fade(time));
    }
    if (!path.escape && age >= 0 && age < 1) {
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

  function advance(dt, longitude, tilt) {
    for (const flight of flights) flight.elapsed += dt;
    while (flights.length && flights[0].elapsed >= lifetime) flights.shift();
    untilLaunch -= dt;
    // Include fading ripples in the cap. Never stack two impacts.
    if (untilLaunch <= 0 && flights.length < 3) {
      const compact = canvas.clientWidth < 310;
      const escape = escapes && ordinaryFlightsLeft === 0;
      launch(flights, longitude, tilt, compact, escape);
      if (escapes) ordinaryFlightsLeft = escape ? 2 + Math.floor(Math.random() * 2) : ordinaryFlightsLeft - 1;
      untilLaunch = (compact ? 1.15 : 1) + Math.random() * .46;
    }
  }

  return { advance, draw };
}
