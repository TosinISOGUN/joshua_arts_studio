// Home hero ring (1024 px and wider). The works sit on the inside of a cylinder around the viewer;
// the ring turns slowly on its own, can be dragged (with a glide afterwards), slows on hover and
// brings a focused work to the front. The studio name is lettered on the far wall and stays put.
const room = document.querySelector<HTMLElement>("[data-room]");
const stage = document.querySelector<HTMLElement>("[data-stage]");
const ring = document.querySelector<HTMLElement>("[data-ring]");
const wallText = document.querySelector<HTMLElement>("[data-ring-text]");

if (room && stage && ring && wallText) {
  const wide = matchMedia("(min-width: 1024px)");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const items = [...ring.querySelectorAll<HTMLElement>(".ring-item")];
  const WORDS = wallText.dataset.words || "";
  const CRUISE = reduce ? 0 : -3.2;   // degrees per second; negative turns the works to the left
  const CULL = 84;                    // works further round than this are out of view
  // Viewpoint distance as a share of the room's radius. Smaller = closer to the wall = works at the
  // screen edges look much larger than the one in front, so the curve of the wall reads strongly.
  const DEPTH = 0.42;

  let angles: number[] = [], shown: boolean[] = [];
  // Intro: the works slide in from the side, slow down and settle into the cruising turn.
  let rot = reduce ? 0 : 70, vel = reduce ? 0 : -60, cruise = CRUISE;
  let dragging = false, moved = 0, lastX = 0, lastT = 0, focusTarget: number | null = null;
  let running = false, raf = 0, prev = 0, onScreen = true, built = false;

  const norm = (a: number) => ((a % 360) + 540) % 360 - 180;

  function layout() {
    const W = room!.clientWidth;
    const h = Math.max(300, Math.min(860, W * 0.44, room!.clientHeight * 0.66)); // height of a work, in world pixels (fits short laptop screens too)
    const gap = h * 0.2;
    const widths = items.map((el) => h * Math.min(1.7, Math.max(0.6, parseFloat(el.dataset.aspect || "1"))));
    const total = widths.reduce((s, w) => s + w + gap, 0);
    const R = total / (2 * Math.PI);
    stage!.style.perspective = `${R * DEPTH}px`;
    let acc = 0;
    angles = widths.map((w) => { const a = ((acc + w / 2) / total) * 360; acc += w + gap; return a; });
    items.forEach((el, i) => {
      el.style.width = `${widths[i]}px`;
      el.style.height = `${h}px`;
      el.style.transform = `translate(-50%, -50%) rotateY(${-angles[i]}deg) translateZ(${-R}px)`;
    });
    ring!.style.setProperty("--lift", `${h * 0.04}px`);

    // Studio name on the far wall: centred in front, letters spaced evenly along the curve.
    const fs = h * 0.24;
    const pitch = fs * 0.84;
    const chars = [...WORDS];
    // Narrow characters take less room along the wall.
    const weight = (ch: string) => (ch === "’" || ch === "'" ? 0.45 : ch === " " ? 0.75 : 1);
    const span = chars.reduce((t, ch) => t + weight(ch), 0);
    wallText!.textContent = "";
    wallText!.style.fontSize = `${fs}px`;
    wallText!.style.transform = `translateY(${-(h / 2 + fs * 1.05)}px)`;
    let along = -span / 2;
    chars.forEach((ch) => {
      const s = document.createElement("span");
      s.className = "ring-ch";
      s.textContent = ch === " " ? " " : ch;
      const wgt = weight(ch);
      const a = (((along + wgt / 2) * pitch) / R) * (180 / Math.PI);
      along += wgt;
      s.style.transform = `translate(-50%, -50%) rotateY(${-a}deg) translateZ(${-R}px)`;
      wallText!.append(s);
    });
    shown = items.map(() => true);
    built = true;
    paint(true);
  }

  function paint(force = false) {
    ring!.style.transform = `translateY(var(--lift)) rotateY(${-rot}deg)`;
    items.forEach((el, i) => {
      const v = Math.abs(norm(angles[i] + rot)) < CULL;
      if (v !== shown[i] || force) { el.classList.toggle("off", !v); shown[i] = v; }
    });
  }

  function frame(t: number) {
    const dt = Math.min(0.05, (t - prev) / 1000 || 0.016);
    prev = t;
    if (focusTarget !== null) {
      const d = norm(focusTarget - rot);
      rot += d * Math.min(1, dt * 6);
      vel = 0;
      if (Math.abs(d) < 0.05) rot = focusTarget;
    } else if (!dragging) {
      vel += (cruise - vel) * Math.min(1, dt * 1.6);   // glide back to the cruising speed
      rot += vel * dt;
    }
    paint();
    if (running) raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running || !wide.matches || !onScreen || document.hidden) return;
    running = true; prev = performance.now(); raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  // Drag to turn.
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    dragging = true; moved = 0; lastX = e.clientX; lastT = performance.now(); focusTarget = null;
    stage.setPointerCapture(e.pointerId);
    room.classList.add("grabbing");
  });
  stage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const now = performance.now(), dx = e.clientX - lastX;
    const deg = dx * 0.07;
    rot += deg; moved += Math.abs(dx);
    vel = (deg / Math.max(8, now - lastT)) * 1000;
    lastX = e.clientX; lastT = now;
  });
  const end = () => { dragging = false; room.classList.remove("grabbing"); };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
  // A drag is not a click.
  stage.addEventListener("click", (e) => { if (moved > 8) { e.preventDefault(); e.stopPropagation(); } }, true);

  // Keyboard: the focused work turns to the front.
  items.forEach((el, i) => {
    el.addEventListener("focusin", () => { focusTarget = -angles[i]; });
    el.addEventListener("focusout", () => { focusTarget = null; });
  });

  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; onScreen ? start() : stop(); }).observe(room);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));

  let resizeTimer = 0;
  // Re-lay the ring whenever the room itself changes size (window resize, late layout, scrollbar).
  let lastSize = "";
  new ResizeObserver(() => {
    const size = `${room.clientWidth}x${room.clientHeight}`;
    if (size === lastSize) return;
    lastSize = size;
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => { if (wide.matches && built) layout(); }, 150);
  }).observe(room);
  const activate = () => {
    if (wide.matches) { if (!built) layout(); room.classList.add("ready"); start(); }
    else stop();
  };
  wide.addEventListener("change", activate);
  // On a first visit the welcome screen plays first; the works slide in as its doors open.
  if (document.documentElement.classList.contains("intro")) {
    if (wide.matches) layout();   // place the works now so their pictures load behind the welcome screen
    // Measure again as the doors open: the room can report a wrong size while the welcome screen covers it.
    document.addEventListener("welcome:open", () => { built = false; activate(); }, { once: true });
  }
  else activate();
}
