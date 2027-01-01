// Small progressive enhancements. Every page works without this file.
const root = document.documentElement;
root.classList.add("js");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Copyright year: the HTML carries the year the site was built in, so show the visitor's current year instead.
for (const el of document.querySelectorAll("[data-year]")) el.textContent = String(new Date().getFullYear());

// Header: solid once scrolled, tucks away on the way down, returns on the way up
// and as soon as scrolling stops.
const hd = document.querySelector<HTMLElement>("[data-hd]");
if (hd) {
  let last = scrollY, ticking = false, idle = 0;
  const update = () => {
    const y = scrollY;
    hd.classList.toggle("scrolled", y > 8);
    const sheetOpen = document.querySelector("dialog[open]");
    if (!sheetOpen) hd.classList.toggle("away", y > last && y > 240);
    last = y; ticking = false;
  };
  addEventListener("scroll", () => {
    if (!ticking) { requestAnimationFrame(update); ticking = true; }
    clearTimeout(idle);
    idle = window.setTimeout(() => hd.classList.remove("away"), 250);
  }, { passive: true });
  update();
}

// Phone menu (native dialog: traps focus and closes on Escape).
const sheet = document.querySelector<HTMLDialogElement>("[data-sheet]");
const menuBtn = document.querySelector<HTMLButtonElement>("[data-menu]");
if (sheet && menuBtn) {
  menuBtn.addEventListener("click", () => { sheet.showModal(); menuBtn.setAttribute("aria-expanded", "true"); });
  sheet.querySelector("[data-close]")?.addEventListener("click", () => sheet.close());
  sheet.addEventListener("close", () => menuBtn.setAttribute("aria-expanded", "false"));
  sheet.addEventListener("click", (e) => { if ((e.target as Element).closest("a")) sheet.close(); });
  matchMedia("(min-width: 768px)").addEventListener("change", (m) => { if (m.matches && sheet.open) sheet.close(); });
}

// Reveal on scroll, with a small stagger for items that arrive together.
const revealables = document.querySelectorAll<HTMLElement>("[data-reveal]");
if ("IntersectionObserver" in window && !reduce) {
  const io = new IntersectionObserver((entries) => {
    let n = 0;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target as HTMLElement;
      if (!el.style.getPropertyValue("--d")) el.style.setProperty("--d", `${Math.min(n++, 5) * 90}ms`);
      el.classList.add("in");
      io.unobserve(el);
    }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  revealables.forEach((el) => io.observe(el));
} else revealables.forEach((el) => el.classList.add("in"));

// Work index ("doors"): a clicked collection's row grows and its cover fades in behind it, then its page opens.
// Plain links underneath: new-tab clicks (Ctrl, Cmd, Shift, middle button) and reduced motion skip the effect.
const doors = [...document.querySelectorAll<HTMLAnchorElement>("[data-door] > a")];
if (doors.length) {
  const list = doors[0].closest("ol")!;
  const reset = () => {
    list.classList.remove("opening");
    list.querySelectorAll<HTMLElement>("li.open").forEach((li) => { li.classList.remove("open"); li.getAnimations().forEach((a) => a.cancel()); });
  };
  // Coming back with the Back button shows the list as it was, not mid-opening.
  addEventListener("pageshow", (e) => { if (e.persisted) reset(); });
  doors.forEach((a) => a.addEventListener("click", async (e) => {
    if (reduce || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || list.classList.contains("opening")) return;
    e.preventDefault();
    const li = a.parentElement!;
    const img = li.querySelector<HTMLImageElement>(".idx-bg img");
    if (img) img.loading = "eager";
    const from = li.offsetHeight;
    const to = Math.max(from, Math.round(Math.min(innerHeight * 0.62, 620)));
    list.classList.add("opening");
    li.classList.add("open");
    li.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 650, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "forwards" });
    // Keep the opening row on screen.
    const top = li.getBoundingClientRect().top, below = top + to - innerHeight + 24;
    if (top < 90) scrollBy({ top: top - 90, behavior: "smooth" });
    else if (below > 0) scrollBy({ top: below, behavior: "smooth" });
    // Give the row time to open (and the cover to load, at most a little longer), then go.
    await Promise.all([
      new Promise((r) => setTimeout(r, 720)),
      Promise.race([img?.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1400))]),
    ]);
    location.href = a.href;
  }));
}

// Lightbox for artwork pages.
const lb = document.querySelector<HTMLDialogElement>("[data-lb]");
const zooms = [...document.querySelectorAll<HTMLButtonElement>("[data-zoom]")];
if (lb && zooms.length) {
  const fig = lb.querySelector("img")!, cap = lb.querySelector("[data-lb-cap]")!, count = lb.querySelector("[data-lb-count]")!;
  let i = 0;
  if (zooms.length === 1) lb.setAttribute("data-single", "");
  const show = (n: number) => {
    i = (n + zooms.length) % zooms.length;
    const src = zooms[i].querySelector("img")!;
    fig.removeAttribute("srcset");
    fig.src = src.currentSrc || src.src;
    fig.srcset = src.srcset; fig.sizes = "100vw"; fig.alt = src.alt;
    fig.style.animation = "none"; void fig.offsetWidth; fig.style.animation = "";
    cap.textContent = src.alt;
    count.textContent = `${i + 1} of ${zooms.length}`;
  };
  zooms.forEach((z, n) => z.addEventListener("click", () => { show(n); lb.showModal(); }));
  lb.querySelector("[data-lb-close]")!.addEventListener("click", () => lb.close());
  lb.querySelector("[data-lb-prev]")!.addEventListener("click", () => show(i - 1));
  lb.querySelector("[data-lb-next]")!.addEventListener("click", () => show(i + 1));
  lb.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") show(i - 1); if (e.key === "ArrowRight") show(i + 1); });
  lb.addEventListener("click", (e) => { if (e.target === lb || (e.target as Element).matches(".lb-fig")) lb.close(); });
  let sx = 0;
  lb.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(dx < 0 ? i + 1 : i - 1); });
}

// Videos play only while on screen.
document.querySelectorAll<HTMLVideoElement>("video[data-inview]").forEach((v) => {
  if (reduce) { v.removeAttribute("autoplay"); return; }
  new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.4 }).observe(v);
});

// Enquiry form: sent straight to Joshua by the Worker (worker/enquiry.ts). If sending is not set up or fails, it
// falls back to building the email in the visitor's own mail app.
const form = document.querySelector<HTMLFormElement>("[data-enquiry]");
if (form) {
  const started = Date.now();
  const params = new URLSearchParams(location.search);
  const piece = params.get("piece");
  const from = params.get("from");
  const about = form.querySelector<HTMLTextAreaElement>("[name=details]")!;
  if (piece && !about.value) about.value = `I saw "${piece}" on your site and would like something in a similar spirit.\n\n`;
  if (from && /^\/work\/[a-z0-9-]+\/[a-z0-9-]+$/.test(from)) form.querySelector<HTMLInputElement>("[name=path]")!.value = from;
  const note = form.querySelector<HTMLElement>("[data-sent]")!;
  const button = form.querySelector<HTMLButtonElement>("[type=submit]")!;
  const done = document.querySelector<HTMLElement>("[data-done]");
  const say = (msg: string, bad = false) => { note.textContent = msg; note.classList.toggle("bad", bad); };

  // Ask the Worker to send it. true: sent; false: use the mail app instead; a string: a problem to show.
  const send = async (d: FormData): Promise<boolean | string> => {
    try {
      const res = await fetch("/send-enquiry", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(d), elapsed: Date.now() - started }),
      });
      if (res.ok) return true;
      const { error } = await res.json().catch(() => ({ error: "" }));
      return res.status === 400 || res.status === 403 || res.status === 413 ? String(error || "Please check the form and try again.") : false;
    } catch { return false; }
  };

  done?.querySelector("[data-again]")?.addEventListener("click", () => {
    done.hidden = true; form.hidden = false;
    form.querySelector<HTMLInputElement>("[name=name]")!.focus();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (button.getAttribute("aria-busy") === "true") return;
    let ok = true;
    form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[required]").forEach((f) => {
      const bad = !f.value.trim() || (f.type === "email" && !/^\S+@\S+\.\S+$/.test(f.value));
      f.setAttribute("aria-invalid", String(bad));
      const err = form.querySelector(`[data-err="${f.name}"]`);
      if (err) err.textContent = bad ? (f.type === "email" ? "Please enter a valid email address." : "Please fill this in.") : "";
      if (bad && ok) { f.focus(); ok = false; }
    });
    if (!ok) return;
    const d = new FormData(form);

    const label = button.innerHTML;
    button.setAttribute("aria-busy", "true");
    button.textContent = "Sending…";
    say("");
    const sent = await send(d);
    button.removeAttribute("aria-busy");
    button.innerHTML = label;
    if (sent === true) {
      if (done) {
        done.querySelector("[data-done-name]")!.textContent = String(d.get("name")).trim().split(/\s+/)[0];
        done.querySelector("[data-done-email]")!.textContent = String(d.get("email")).trim();
        form.reset();
        form.hidden = true; done.hidden = false; done.focus();
        done.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      } else say("Thank you. Your enquiry has been sent, and I will reply by email.");
      return;
    }
    if (typeof sent === "string") return say(sent, true);

    // Fallback: the visitor's own email app.
    const kind = String(d.get("type"));
    const lines = [
      `Name: ${d.get("name")}`,
      `Email: ${d.get("email")}`,
      `Commission: ${kind}`,
      d.get("deadline") ? `Deadline: ${d.get("deadline")}` : "",
      d.get("refs") ? `References: ${d.get("refs")}` : "",
      "",
      String(d.get("details")),
    ].filter((l, n) => l !== "" || n === 5);
    const subject = `Commission enquiry: ${kind}`;
    location.href = `mailto:${form.dataset.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
    say("Your email app should now open with everything filled in. If it does not, email me at the address on the left.");
  });
}
