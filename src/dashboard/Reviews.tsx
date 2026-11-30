// Reviews: what clients say. They appear on the Commissions page as soon as one is shown.
import { useState } from "react";
import { key, ref, thumb, type Content, type Mutation, type Review } from "./api";
import { Field, Icon, Sortable, ask, moved } from "./ui";
import { Picker } from "./Home";

type Save = (m: Mutation[], done: string) => Promise<boolean>;

const blank = (): Review => ({ _key: key(), _type: "review", quote: "", name: "", context: "" });
// Drop empty optional fields so Sanity keeps clean records.
const tidy = (r: Review): Review => {
  const out: Review = { _key: r._key, _type: "review", quote: r.quote.trim(), name: r.name.trim() };
  if (r.context?.trim()) out.context = r.context.trim();
  if (r.artwork) out.artwork = ref(r.artwork._ref);
  if (r.hidden) out.hidden = true;
  return out;
};

export function Reviews({ content, save }: { content: Content; save: Save }) {
  const saved = content.site.reviews ?? [];
  const [list, setList] = useState<Review[]>(saved);
  const [linking, setLinking] = useState<number | null>(null);
  const changed = JSON.stringify(list.map(tidy)) !== JSON.stringify(saved.map(tidy));
  const incomplete = list.some((r) => !r.quote.trim() || !r.name.trim());
  const shown = list.filter((r) => !r.hidden && r.quote.trim() && r.name.trim()).length;
  const edit = (i: number, patch: Partial<Review>) => setList(list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const work = (r: Review) => content.artworks.find((a) => a._id === r.artwork?._ref);

  return (
    <section>
      <header className="screen-head">
        <div>
          <p className="eyebrow">Pages</p><h1>Reviews</h1>
          <p className="lede">Kind words from clients. They appear on the Commissions page once at least one is shown, and the first three also appear on the home page. Drag to choose the order. Only add words the client agreed to share.</p>
        </div>
        <button type="button" className="btn" onClick={() => setList([blank(), ...list])}><Icon name="plus" /> Add a review</button>
      </header>

      {!list.length && <p className="empty">No reviews yet. When a client sends you kind words, add them here with “Add a review”.</p>}
      {!!list.length && <p className="note">{shown ? `${shown} ${shown === 1 ? "review is" : "reviews are"} shown on the Commissions page.` : "None are shown yet, so the Commissions page has no reviews section."}</p>}

      <Sortable items={list} onMove={(a, b) => setList(moved(list, a, b))} className="reviews" itemClass="review-card card" render={(r, i, handle) => {
        const w = work(r);
        const img = w?.images[0];
        return (
          <>
            <div className="review-top">
              {handle}
              <span className="grow" />
              <button type="button" className={`pill${r.hidden ? " off" : ""}`} onClick={() => edit(i, { hidden: !r.hidden })}>
                <Icon name={r.hidden ? "eyeOff" : "eye"} size={16} /> {r.hidden ? "Hidden" : "Shown"}
              </button>
              <button type="button" className="icon-btn" aria-label="Delete this review" onClick={async () => { if (await ask({ title: "Delete this review?", body: `${r.name.trim() ? `${r.name.trim()}'s review` : "It"} will be removed when you save. Until then, Undo brings it back. To keep it but take it off the site, set it to Hidden instead.`, confirm: "Delete review", danger: true })) setList((cur) => cur.filter((x) => x._key !== r._key)); }}><Icon name="trash" /></button>
            </div>
            <Field label="What they said" wide>
              <textarea rows={Math.max(3, Math.ceil(r.quote.length / 70) + 1)} value={r.quote} placeholder="Paste their words exactly as they wrote them" onChange={(e) => edit(i, { quote: e.target.value })} />
            </Field>
            <div className="review-who">
              <Field label="Their name" hint="Or how they want to be named, for example a first name.">
                <input value={r.name} onChange={(e) => edit(i, { name: e.target.value })} />
              </Field>
              <Field label="Who they are (optional)" hint="For example, Indie game studio, or Creature commission, 2026.">
                <input value={r.context ?? ""} onChange={(e) => edit(i, { context: e.target.value })} />
              </Field>
            </div>
            <div className="review-work">
              <span className="field-label">The piece it was about (optional)</span>
              {w ? (
                <div className="review-linked">
                  {img && <span className="print print-sm"><img src={thumb(img.url, 120, 120)} alt="" /></span>}
                  <b>{w.title}</b>
                  <button type="button" className="btn-ghost" onClick={() => setLinking(i)}>Change</button>
                  <button type="button" className="icon-btn" aria-label="Remove the link to this piece" onClick={() => edit(i, { artwork: undefined })}><Icon name="x" /></button>
                </div>
              ) : (
                <button type="button" className="btn-ghost" onClick={() => setLinking(i)}><Icon name="image" size={16} /> Link a piece</button>
              )}
            </div>
            {(!r.quote.trim() || !r.name.trim()) && <p className="note warn">Add their words and their name before saving.</p>}
          </>
        );
      }} />

      <Picker content={content} open={linking !== null} title="Which piece was it about?" close={() => setLinking(null)}
        onPick={([p]) => { if (p && linking !== null) edit(linking, { artwork: ref(p.artworkId) }); setLinking(null); }} />

      {changed && (
        <div className="savebar">
          <span>{incomplete ? "Each review needs their words and their name." : "You have unsaved changes."}</span>
          <button type="button" className="btn-ghost" onClick={() => setList(saved)}>Undo</button>
          <button type="button" className="btn" disabled={incomplete} onClick={() => save([{ patch: { id: "siteSettings", set: { reviews: list.map(tidy) } } }], "Reviews saved")}>Save reviews</button>
        </div>
      )}
    </section>
  );
}
