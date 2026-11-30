// Home page: the words on the gallery wall, the intro line, the works on the turning ring and the favourite pieces.
import { useState } from "react";
import { key, ref, thumb, pickImage, type Content, type Mutation, type Pick } from "./api";
import { Drawer, Field, Icon, Sortable, moved } from "./ui";

type Save = (m: Mutation[], done: string) => Promise<boolean>;
const asPick = (artworkId: string, imageKey: string): Pick => ({ _type: "pick", _key: key(), artwork: ref(artworkId), imageKey });
// Which image a pick shows, as "artworkId|imageKey" (the same form the Picker uses).
const pickId = (p: { artwork: { _ref: string }; imageKey: string }) => `${p.artwork._ref}|${p.imageKey}`;

export function Home({ content, save }: { content: Content; save: Save }) {
  const s = content.site;
  const [wallText, setWallText] = useState(s.wallText || "");
  const [heroLine, setHeroLine] = useState(s.heroLine || "");
  const [ring, setRing] = useState<Pick[]>(s.home.ring);
  const [selected, setSelected] = useState<Pick[]>(s.home.selected);
  const [picker, setPicker] = useState<null | { mode: "ring" } | { mode: "slot"; slot: number }>(null);
  const textChanged = wallText !== (s.wallText || "") || heroLine !== (s.heroLine || "");
  const picksChanged = JSON.stringify(ring) !== JSON.stringify(s.home.ring) || JSON.stringify(selected) !== JSON.stringify(s.home.selected);
  // The same image twice on the ring would show twice to visitors.
  const counts = new Map<string, number>();
  ring.forEach((p) => counts.set(pickId(p), (counts.get(pickId(p)) ?? 0) + 1));
  const dupes = new Set([...counts].filter(([, n]) => n > 1).map(([id]) => id));
  const onRing = new Set(ring.map(pickId));
  const ringAdvice = ring.length < 12 ? "add a few more to fill the room." : ring.length > 24 ? "more works make the welcome screen take longer to load, especially on phones." : "";

  return (
    <section>
      <header className="screen-head"><div><p className="eyebrow">Home page</p><h1>The gallery room</h1>
        <p className="lede">What visitors see first: the words on the curved wall, the line under your name, and the works turning around the room.</p></div></header>

      <div className="split">
        <div className="card">
          <h2 className="card-title">Words</h2>
          <Field label="On the gallery wall" hint="Shown in capitals along the curved wall above the works. Short works best (2 to 4 words).">
            <input value={wallText} onChange={(e) => setWallText(e.target.value)} />
          </Field>
          <div className="wall-preview" aria-hidden="true">{wallText.toUpperCase() || " "}</div>
          <Field label="Line under your name"><textarea rows={3} value={heroLine} onChange={(e) => setHeroLine(e.target.value)} /></Field>
          <div className="row-actions"><span className="grow" />
            <button type="button" className="btn" disabled={!textChanged || !wallText.trim()} onClick={() => save([{ patch: { id: "siteSettings", set: { wallText: wallText.trim(), heroLine: heroLine.trim() } } }], "Home page words saved")}>Save words</button>
          </div>
        </div>
        <div className="card">
          <h2 className="card-title">Favourite pieces</h2>
          <p className="note">The three works in the “Favourite pieces” section, large first.</p>
          <div className="slots">
            {[0, 1, 2].map((n) => {
              const it = pickImage(content, selected[n]);
              return (
                <button key={n} type="button" className={`slot slot-${n}`} onClick={() => setPicker({ mode: "slot", slot: n })}>
                  <span className="print">{it?.image?.url ? <img src={thumb(it.image.url, 400, 400)} alt="" /> : <span className="ph"><Icon name="plus" /></span>}</span>
                  <span className="slot-cap">{it ? it.artwork.title : "Choose a work"}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="section-head">
        <h2 className="section-title">On the turning ring <span>{ring.length}</span></h2>
        <button type="button" className="btn-ghost" onClick={() => setPicker({ mode: "ring" })}><Icon name="plus" size={16} /> Add works</button>
      </div>
      <p className="note">These travel around the room in this order, and frames are added automatically. <b>Works best with 12 to 24 works.</b> You have {ring.length}{ringAdvice ? `: ${ringAdvice}` : "."}</p>
      {dupes.size > 0 && (
        <p className="note warn ring-dupes">
          <Icon name="warning" size={16} /> The same image is on the ring more than once, so visitors would see it twice.
          <button type="button" className="btn-ghost sm" onClick={() => setRing(ring.filter((p, i) => ring.findIndex((q) => pickId(q) === pickId(p)) === i))}>Remove the extra copies</button>
        </p>
      )}
      <Sortable items={ring} className="tiles tiles-sm" itemClass="tile" onMove={(a, b) => setRing(moved(ring, a, b))} render={(p, i, handle) => {
        const it = pickImage(content, p);
        return (
          <>
            <span className="tile-main static">
              <span className={`print frame-${i % 4}`}>{it?.image?.url ? <img src={thumb(it.image.url, 300, 300)} alt="" loading="lazy" /> : <span className="ph" />}</span>
              <span className="tile-cap"><b>{it?.artwork.title ?? "Removed work"}</b></span>
              {dupes.has(pickId(p)) && <span className="badge warn">Twice</span>}
            </span>
            <div className="tile-tools">{handle}<button type="button" className="icon-btn" aria-label="Take off the ring" onClick={() => setRing(ring.filter((_, j) => j !== i))}><Icon name="x" size={16} /></button></div>
          </>
        );
      }} />

      {picksChanged && (
        <div className="savebar">
          <span>You changed the ring or the favourite pieces.</span>
          <button type="button" className="btn-ghost" onClick={() => { setRing(s.home.ring); setSelected(s.home.selected); }}>Undo</button>
          <button type="button" className="btn" onClick={() => save([{ patch: { id: "siteSettings", set: { "home.ring": ring, "home.selected": selected } } }], "Home page works saved")}>Save works</button>
        </div>
      )}

      <Picker content={content} open={!!picker} multi={picker?.mode === "ring"} close={() => setPicker(null)} taken={picker?.mode === "ring" ? onRing : undefined}
        title={picker?.mode === "ring" ? "Add works to the ring" : "Choose a favourite piece"}
        onPick={(chosen) => {
          if (picker?.mode === "ring") setRing([...ring, ...chosen.filter((c) => !onRing.has(`${c.artworkId}|${c.imageKey}`)).map((c) => asPick(c.artworkId, c.imageKey))]);
          else if (picker?.mode === "slot" && chosen[0]) { const next = [...selected]; next[picker.slot] = asPick(chosen[0].artworkId, chosen[0].imageKey); setSelected(next.filter(Boolean)); }
          setPicker(null);
        }} />
    </section>
  );
}

// Choose works (and which of their images) from every collection.
// `taken`: images that are already used ("artworkId|imageKey"); shown dimmed, labelled, and not selectable.
export function Picker({ content, open, multi, title, close, onPick, taken }: {
  content: Content; open: boolean; multi?: boolean; title: string; close: () => void; onPick: (c: { artworkId: string; imageKey: string }[]) => void; taken?: Set<string>;
}) {
  const [chosen, setChosen] = useState<string[]>([]);   // "artworkId|imageKey"
  const toggle = (v: string) => setChosen(multi ? (chosen.includes(v) ? chosen.filter((x) => x !== v) : [...chosen, v]) : [v]);
  const done = () => { onPick(chosen.map((v) => { const [artworkId, imageKey] = v.split("|"); return { artworkId, imageKey }; })); setChosen([]); };
  return (
    <Drawer open={open} title={title} onClose={() => { setChosen([]); close(); }}
      footer={<><span className="foot-hint">{chosen.length ? `${chosen.length} selected` : "Tap an image to select it"}</span><span className="grow" /><button type="button" className="btn" disabled={!chosen.length} onClick={done}>{multi ? "Add selected" : "Use this one"}</button></>}>
      {content.collections.map((c) => {
        const works = content.artworks.filter((a) => a.collection._ref === c._id && a.images.length);
        if (!works.length) return null;
        return (
          <div key={c._id} className="pick-group">
            <h3 className="sub">{c.title}</h3>
            <div className="pick-grid">
              {works.flatMap((w) => w.images.map((img, n) => {
                const v = `${w._id}|${img._key}`;
                const used = taken?.has(v);
                return (
                  <button key={v} type="button" className={`pick${chosen.includes(v) ? " on" : ""}${used ? " taken" : ""}`} aria-pressed={chosen.includes(v)} disabled={used}
                    onClick={() => toggle(v)} title={used ? `${w.title} (already on the ring)` : w.title}>
                    <img src={thumb(img.url, 200, 200)} alt={`${w.title}${w.images.length > 1 ? `, image ${n + 1}` : ""}${used ? ", already on the ring" : ""}`} loading="lazy" />
                    {chosen.includes(v) && <span className="tick"><Icon name="check" size={14} /></span>}
                    {used && <span className="taken-label">On the ring</span>}
                  </button>
                );
              }))}
            </div>
          </div>
        );
      })}
    </Drawer>
  );
}
