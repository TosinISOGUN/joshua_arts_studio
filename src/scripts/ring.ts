// Home hero ring (1024 px and wider). The works sit on the inside of a cylinder around the viewer;
// the ring turns slowly on its own, can be dragged (with a glide afterwards), slows on hover and
// brings a focused work to the front. Joshua's name runs around the room above the works.
const room = document.querySelector<HTMLElement>("[data-room]");
const stage = document.querySelector<HTMLElement>("[data-stage]");
const ring = document.querySelector<HTMLElement>("[data-ring]");
const textRing = document.querySelector<HTMLElement>("[data-ring-text]");
const hint = document.querySelector<HTMLElement>("[data-hint]");
const starTpl = document.querySelector<HTMLTemplateElement>("[data-star]");

if (room && stage && ring && textRing) {
  const wide = matchMedia("(min-width: 1024px)");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const items = [...ring.querySelectorAll<HTMLElement>(".ring-item")];
  const WORDS = "JOSHUA LINDENBLATT * ";
  const CRUISE = reduce ? 0 : -3.2;   // degrees per second; negative turns the works to the left
  const HOVER = reduce ? 0 : -0.5;
  const CULL = 84;                    // works further round than this are behind the viewer

  let angles: number[] = [], letterAngles: number[] = [], letters: HTMLElement[] = [];
  let shown: boolean[] = [], letterShown: boolean[] = [];
  let rot = reduce ? 0 : 70, vel = reduce ? 0 : -60, cruise = CRUISE, textRot = 0;
  let dragging = false, moved = 0, lastX = 0, lastT = 0, focusTarget: number | null = null;
  let running = false, raf = 0, prev = 0, onScreen = true, built = false;

  const norm = (a: number) => ((a % 360) + 540) % 360 - 180;

  function layout() {
    const W = room!.clientWidth;
    const h = Math.max(130, Math.min(320, W * 0.165));        // height of a work, in world pixels
    const gap = h * 0.3;
    const widths = items.map((el) => h * Math.min(1.7, Math.max(0.6, parseFloat(el.dataset.aspect || "1"))));
    const total = widths.reduce((s, w) => s + w + gap, 0);
    const R = total / (2 * Math.PI);
    stage!.style.perspective = `${R * 1.02}px`;
    let acc = 0;
    angles = widths.map((w) => { const a = ((acc + w / 2) / total) * 360; acc += w + gap; return a; });
    items.forEach((el, i) => {
      el.style.width = `${widths[i]}px`;
      el.style.height = `${h}px`;
      el.style.transform = `translate(-50%, -50%) rotateY(${-angles[i]}deg) translateZ(${-R}px)`;
    });
    ring!.style.setProperty("--lift", `${h * 0.22}px`);
    room!.style.setProperty("--item-h", `${h}px`);

    // Name around the room, repeated to fill the circle, in even steps.
    const fs = h * 0.3;
    const pitch = fs * 0.86;
    // Whole repeats only, so the name never breaks where the loop joins.
    const reps = Math.max(1, Math.floor((2 * Math.PI * R) / (pitch * WORDS.length)));
    const seq = Array.from({ length: reps }, () => [...WORDS]).flat();
    const count = seq.length;
    textRing!.textContent = "";
    textRing!.style.fontSize = `${fs}px`;
    textRing!.style.setProperty("--ty", `${-(h / 2 + fs * 1.15)}px`);
    letters = []; letterAngles = [];
    seq.forEach((ch, i) => {
      const s = document.createElement("span");
      s.className = "ring-ch";
      if (ch === "*" && starTpl) s.append(starTpl.content.cloneNode(true)), s.classList.add("ring-star");
      else s.textContent = ch === " " ? " " : ch;
      const a = (i / count) * 360;
      s.style.transform = `translate(-50%, -50%) rotateY(${-a}deg) translateZ(${-R}px)`;
      textRing!.append(s);
      letters.push(s); letterAngles.push(a);
    });
    shown = items.map(() => true); letterShown = letters.map(() => true);
    built = true;
    paint(true);
  }

  function paint(force = false) {
    ring!.style.transform = `translateY(var(--lift)) rotateY(${-rot}deg)`;
    textRing!.style.transform = `translateY(var(--ty)) rotateY(${-textRot}deg)`;
    items.forEach((el, i) => {
      const v = Math.abs(norm(angles[i] + rot)) < CULL;
      if (v !== shown[i] || force) { el.classList.toggle("off", !v); shown[i] = v; }
    });
    letters.forEach((el, i) => {
      const v = Math.abs(norm(letterAngles[i] + textRot)) < CULL;
      if (v !== letterShown[i] || force) { el.classList.toggle("off", !v); letterShown[i] = v; }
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
    // The name turns a little slower than the works, which gives the room some depth.
    textRot += (reduce ? 0 : -2.1) * dt + (dragging || focusTarget !== null ? 0 : (vel - cruise) * dt * 0.6);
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
    const deg = dx * 0.09;
    rot += deg; textRot += deg * 0.7; moved += Math.abs(dx);
    vel = (deg / Math.max(8, now - lastT)) * 1000;
    lastX = e.clientX; lastT = now;
    if (moved > 8) hint?.classList.add("gone");
  });
  const end = () => { dragging = false; room.classList.remove("grabbing"); };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
  // A drag is not a click.
  stage.addEventListener("click", (e) => { if (moved > 8) { e.preventDefault(); e.stopPropagation(); } }, true);

  // Slow right down while the pointer rests on a work.
  ring.addEventListener("pointerover", (e) => { if ((e.target as Element).closest(".ring-item")) cruise = HOVER; });
  ring.addEventListener("pointerout", (e) => { if (!(e.relatedTarget as Element | null)?.closest?.(".ring-item")) cruise = CRUISE; });

  // Keyboard: the focused work turns to the front.
  items.forEach((el, i) => {
    el.addEventListener("focusin", () => { focusTarget = -angles[i]; hint?.classList.add("gone"); });
    el.addEventListener("focusout", () => { focusTarget = null; });
  });

  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; onScreen ? start() : stop(); }).observe(room);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));

  let resizeTimer = 0;
  addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { if (wide.matches) layout(); }, 150); });
  const activate = () => {
    if (wide.matches) { if (!built) layout(); room.classList.add("ready"); start(); }
    else stop();
  };
  wide.addEventListener("change", activate);
  activate();
}
