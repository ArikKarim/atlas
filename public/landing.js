import { pageUrl } from "./routes.js";
import { land } from "./land.js";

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
      <canvas class="globe" tabindex="0" role="img"
        aria-label="ASCII globe. Drag or use arrow keys to rotate. Press space to pause or resume."></canvas>
    </div>`;
  return animateGlobe(main.querySelector("canvas"));
}

function animateGlobe(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const rad = Math.PI / 180;
  const speed = 5;
  let paused = motion.matches, longitude = -42, tilt = 19, velocity = speed;
  let drag, frame, last = 0, rows = [];

  // Invert the orthographic projection once per resize or tilt. A spin
  // then requires only a longitude offset into the packed land mask.
  function project() {
    const size = canvas.clientWidth;
    if (!size) return;
    const pixels = Math.round(size * Math.min(devicePixelRatio, 2));
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    const count = Math.max(30, Math.min(54, Math.round(size / 9)));
    const step = pixels / count;
    ctx.font = step + 'px "Courier New", monospace';
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    const dx = ctx.measureText("0").width;
    const sin = Math.sin(tilt * rad), cos = Math.cos(tilt * rad);
    rows = [];
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * i + 1) / count;
      const half = Math.floor(Math.sqrt(1 - y*y) * pixels / (2 * dx));
      const cells = [];
      for (let j = -half; j < half; j++) {
        const x = (2*j + 1) * dx / pixels;
        const z = Math.sqrt(Math.max(0, 1 - x*x - y*y));
        const latitude = Math.asin(y*cos + z*sin) / rad;
        const offset = Math.atan2(x, z*cos - y*sin) / rad;
        const row = Math.max(0, Math.min(179, Math.floor(90 - latitude)));
        cells.push({ row: row * 360, offset, glyph: z > .8 ? "@" : z > .52 ? "0" : z > .27 ? "o" : "+" });
      }
      rows.push({ cells, y: (i + .5) * step });
    }
    draw();
  }

  function draw() {
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = getComputedStyle(canvas).color;
    for (const { cells, y } of rows) {
      let continents = "", ocean = "";
      for (const { row, offset, glyph } of cells) {
        const bit = row + Math.floor((longitude + offset + 540) % 360);
        const solid = land.charCodeAt(bit >> 3) & (128 >> (bit & 7));
        continents += solid ? glyph : " ";
        ocean += solid ? " " : ":";
      }
      ctx.globalAlpha = .36;
      ctx.fillText(ocean, size / 2, y);
      ctx.globalAlpha = .85;
      ctx.fillText(continents, size / 2, y);
    }
  }

  function rotate(dx, dy) {
    longitude = (longitude + dx) % 360;
    if (dy) {
      tilt = Math.max(-85, Math.min(85, tilt + dy));
      project();
    } else draw();
  }
  function tick(now) {
    const dt = Math.min(.08, (now - last) / 1000);
    if (dt >= 1/30) {
      velocity += (speed - velocity) * (1 - Math.exp(-3 * dt));
      rotate(velocity * dt, 0);
      last = now;
    }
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
  const preference = () => { paused = motion.matches; schedule(); };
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
