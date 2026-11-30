// Joshua's studio dashboard: the shell (sidebar, publish bar, messages) around the screens.
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Content, type Mutation } from "./api";
import { ConfirmHost, Icon, ask } from "./ui";
import { Collections } from "./Collections";
import { Home } from "./Home";
import { About, Commissions, Contact } from "./Texts";
import { Reviews } from "./Reviews";

const SCREENS = [
  { id: "home", label: "Home page", icon: "house" },
  { id: "collections", label: "Collections", icon: "folder" },
  { id: "about", label: "About", icon: "user" },
  { id: "commissions", label: "Commissions", icon: "brush" },
  { id: "reviews", label: "Reviews", icon: "quotes" },
  { id: "contact", label: "Contact and links", icon: "envelope" },
] as const;
type ScreenId = (typeof SCREENS)[number]["id"];

const since = (iso?: string) => {
  if (!iso) return "never";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

export default function App() {
  const [content, setContent] = useState<Content | null>(null);
  const [me, setMe] = useState("");
  const [screen, setScreen] = useState<ScreenId>(() => (location.hash.slice(1) as ScreenId) || "home");
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const [publishing, setPublishing] = useState<number | null>(null);   // time the update started
  const [error, setError] = useState("");
  // Phones and tablets: the sidebar slides in from the left behind a menu button.
  const [menu, setMenu] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const side = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeMenu(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    side.current?.querySelector<HTMLElement>("[aria-current=page], .nav-item")?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [menu]);
  const closeMenu = () => { setMenu(false); menuBtn.current?.focus(); };
  const go = (id: ScreenId) => { setScreen(id); setMenu(false); window.scrollTo(0, 0); };
  // Always asks; warns about unsaved changes when there are any.
  const [signingOut, setSigningOut] = useState(false);
  const signOut = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    const unsaved = !!document.querySelector(".savebar");
    setMenu(false);
    if (await ask({
      title: "Sign out of your studio?",
      body: unsaved ? "You have changes you have not saved. They will be lost if you sign out now." : "To come back, you will sign in again with a new code sent to your email.",
      confirm: "Sign out", danger: unsaved, icon: "signOut",
    })) { setSigningOut(true); location.href = "/cdn-cgi/access/logout"; }
  };

  const load = useCallback(async () => {
    try { setContent(await api.content()); setError(""); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); api.me().then((r) => setMe(r.email)).catch(() => {}); }, [load]);
  useEffect(() => { history.replaceState(null, "", `#${screen}`); }, [screen]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.bad ? 7000 : 3500); return () => clearTimeout(t); }, [toast]);
  // The website rebuild takes about 3 to 4 minutes; show progress for that long.
  const [, tick] = useState(0);
  useEffect(() => { if (!publishing) return; const t = setInterval(() => { tick((n) => n + 1); if (Date.now() - publishing > 240_000) setPublishing(null); }, 1000); return () => clearInterval(t); }, [publishing]);

  const save = useCallback(async (mutations: Mutation[], done: string) => {
    try { await api.save(mutations); await load(); setToast({ text: done }); return true; }
    catch (e) { setToast({ text: (e as Error).message, bad: true }); return false; }
  }, [load]);

  // `starting`: the click is being sent; `publishing`: the website is rebuilding. The button spins through both.
  const [starting, setStarting] = useState(false);
  const publish = async () => {
    setStarting(true);
    try { await api.publish(); setPublishing(Date.now()); await load(); setToast({ text: "Updating the website. It takes about 3 minutes." }); }
    catch (e) { setToast({ text: (e as Error).message, bad: true }); }
    setStarting(false);
  };

  if (error && !content) return <div className="boot"><Icon name="warning" size={28} /><p>{error}</p><button type="button" className="btn" onClick={() => location.reload()}>Try again</button></div>;
  if (!content) return <div className="boot"><span className="sig-mark big" /><p>Opening your studio…</p></div>;

  const s = content.site;
  const pending = s.lastEditedAt && (!s.lastPublishedAt || s.lastEditedAt > s.lastPublishedAt);
  const left = publishing ? Math.max(0, 210 - Math.round((Date.now() - publishing) / 1000)) : 0;
  const props = { content, save };

  return (
    <div className={`shell${menu ? " menu-open" : ""}`}>
      {/* Phones and tablets only */}
      <header className="topbar">
        <button ref={menuBtn} type="button" className="menu-btn" aria-label="Open the menu" aria-expanded={menu} aria-controls="side" onClick={() => setMenu(true)}><Icon name="list" size={24} /></button>
        <span className="topbar-title"><span className="sig-mark" /><span><b>{s.name}</b><small>{SCREENS.find((x) => x.id === screen)?.label}</small></span></span>
      </header>
      <div className="scrim" aria-hidden="true" onClick={closeMenu} />

      <aside className="side" id="side" ref={side} aria-label="Menu">
        <div className="side-top">
          <a className="brand" href="/" target="_blank" rel="noopener"><span className="sig-mark" /><span><b>{s.name}</b><small>Studio dashboard</small></span></a>
          <button type="button" className="side-close" aria-label="Close the menu" onClick={closeMenu}><Icon name="x" size={22} /></button>
        </div>
        <nav aria-label="Dashboard">
          {SCREENS.map((x) => (
            <button key={x.id} type="button" className="nav-item" aria-current={screen === x.id ? "page" : undefined} onClick={() => go(x.id)}>
              <Icon name={x.icon} size={20} /> {x.label}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <a className="nav-item" href="/" target="_blank" rel="noopener" aria-label="View the website"><Icon name="external" size={20} /> View the website</a>
          {/* Cloudflare Access ends the session at this address on the site itself. */}
          <a className="nav-item" href="/cdn-cgi/access/logout" aria-label="Sign out" onClick={signOut} aria-busy={signingOut || undefined}>{signingOut ? <><span className="spinner" aria-hidden="true" /> Signing out…</> : <><Icon name="signOut" size={20} /> Sign out</>}</a>
          {me && <p className="who">Signed in as {me}</p>}
        </div>
      </aside>

      <div className="main">
        <div className={`publish${pending ? " pending" : ""}${publishing ? " busy" : ""}`} role="status">
          <span className="dot" />
          <span className="publish-text">
            {publishing ? <><b>Updating the website</b> about {Math.ceil(left / 60) || 1} min left. You can keep working.</>
              : pending ? <><b>You have changes that are not on the website yet.</b> Publish when you are ready.</>
                : <><b>The website is up to date.</b> Last published {since(s.lastPublishedAt)}.</>}
          </span>
          <button type="button" className={`btn btn-accent${starting || publishing ? " working" : ""}`} disabled={starting || !!publishing || !pending} onClick={publish} aria-busy={starting || !!publishing}>
            {starting || publishing ? <><span className="spinner" aria-hidden="true" /> {starting ? "Publishing…" : "Updating…"}</> : <><Icon name="rocket" /> Publish</>}
          </button>
        </div>
        <main className="screen" key={screen}>
          {screen === "collections" && <Collections {...props} />}
          {screen === "home" && <Home {...props} />}
          {screen === "about" && <About {...props} />}
          {screen === "commissions" && <Commissions {...props} />}
          {screen === "reviews" && <Reviews {...props} />}
          {screen === "contact" && <Contact {...props} />}
        </main>
      </div>

      {toast && <div className={`toast${toast.bad ? " bad" : ""}`} role="alert"><Icon name={toast.bad ? "warning" : "check"} /> {toast.text}</div>}
      <ConfirmHost />
    </div>
  );
}
