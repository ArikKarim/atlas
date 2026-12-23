import { camera, islandPoints, onLand, radians } from "./geography.js";
import { createFlights, speed } from "./flights.js";

export function mountGlobe(stage, { escapes = false } = {}) {
  stage.innerHTML = `
    <canvas class="globe" tabindex="0" role="img"
      aria-label="ASCII globe. Drag or use arrow keys to rotate. Press space to pause or resume."></canvas>
    <canvas class="flight" aria-hidden="true"></canvas>`;
  stage.hidden = false;
  const canvas = stage.querySelector(".globe");
  const overlay = stage.querySelector(".flight");
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const flights = createFlights(canvas, overlay, motion, escapes);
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
    flights.draw(longitude, tilt);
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
    flights.advance(dt, longitude, tilt);
    if (!drag && now - lastMap >= 32) {
      draw();
      lastMap = now;
    } else flights.draw(longitude, tilt);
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
    canvas.onpointerdown = canvas.onpointermove = canvas.onlostpointercapture = canvas.onkeydown = null;
    resize.disconnect();
    theme.disconnect();
    motion.removeEventListener("change", preference);
    document.removeEventListener("visibilitychange", schedule);
  };
}
