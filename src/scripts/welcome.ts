// Home welcome screen (first visit in a session, and on every reload; the decision is made in <head>, see Base.astro).
// Joshua's signature inks in from 0 to 100% as the hero pictures arrive, then the gallery doors open
// and the room is revealed. Click or press any key to skip. Without JavaScript none of this shows.
const root = document.documentElement;
const el = document.querySelector<HTMLElement>("[data-welcome]");

if (el && root.classList.contains("welcoming")) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ink = el.querySelector<HTMLElement>("[data-welcome-ink]")!;
  const num = el.querySelector<HTMLElement>("[data-welcome-num]")!;
  const MIN = reduce ? 600 : 4000;   // long enough to read the welcome, even on a fast connection
  const MAX = 10000;                 // never hold a visitor longer than this

  // What the reveal needs: the pictures in the hero shown at this width, and the fonts.
  const imgs = [...document.querySelectorAll<HTMLImageElement>(".ring-item img")];
  imgs.forEach((img) => { img.loading = "eager"; });
  let ready = 0;
  const total = imgs.length + 1;
  const tick = () => { ready++; };
  // A picture counts once it has downloaded. Decoding is started straight away too (not waited on): the ring is
  // already turning behind this screen, so the pictures are painted there before the doors open.
  imgs.forEach((img) => {
    if (img.complete) tick(); else { img.addEventListener("load", tick, { once: true }); img.addEventListener("error", tick, { once: true }); }
    img.decode().catch(() => {});
  });
  document.fonts.ready.then(tick);

  // Show the welcome text only once its fonts are in (or after 2.5 s at most), never in a stand-in font.
  const fontsIn = Promise.all([
    document.fonts.load('700 1em "Bricolage Grotesque Variable"'),
    document.fonts.load('500 1em "Figtree Variable"'),
  ]).catch(() => {});
  Promise.race([fontsIn, new Promise((r) => setTimeout(r, 2500))]).then(() => el.classList.add("typeset"));

  const t0 = performance.now();
  let shown = 0, done = false, last = t0;
  const step = (t: number) => {
    if (done) return;
    const elapsed = t - t0, dt = Math.min(0.25, (t - last) / 1000);
    last = t;
    const real = elapsed > MAX ? 1 : ready / total;
    const pace = Math.min(1, elapsed / MIN);
    const target = Math.min(real, pace) * 100;
    // Ease by time, not by frame, so a busy phone (fewer frames) counts at the same speed.
    shown += (target - shown) * Math.min(1, dt * 7);
    if (target === 100 && shown > 99.5) shown = 100;
    num.textContent = String(Math.floor(shown));
    ink.style.clipPath = `inset(0 ${100 - shown}% 0 0)`;
    if (shown === 100) return open(320);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);

  function open(pause = 0) {
    if (done) return;
    done = true;
    num.textContent = "100";
    ink.style.clipPath = "inset(0 0 0 0)";
    el!.classList.add("full");
    setTimeout(() => {
      el!.classList.add("open");                        // doors part, text fades
      try { sessionStorage.setItem("welcomed", "1"); } catch {}
      setTimeout(() => {
        root.classList.remove("welcoming");                 // hero animations start now
        document.dispatchEvent(new Event("welcome:open"));
      }, reduce ? 0 : 380);
      setTimeout(() => el!.remove(), reduce ? 400 : 1700);
    }, pause);
  }

  const skip = () => open();
  el.addEventListener("click", skip);
  addEventListener("keydown", skip, { once: true });
}
