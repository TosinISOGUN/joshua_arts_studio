// About, Commissions, and Contact and links: the site's own words.
import { useState, type ReactNode } from "react";
import { api, key, ref, thumb, type Content, type Item, type Mutation } from "./api";
import { Drop, Field, Icon, Sortable, TextList, ask, moved, tell } from "./ui";

type Save = (m: Mutation[], done: string) => Promise<boolean>;

// Rows of small records (skills, schools, tools) with named fields.
function Records({ items, fields, onChange, addLabel }: { items: Item[]; fields: [string, string][]; onChange: (v: Item[]) => void; addLabel: string }) {
  return (
    <div className="text-list">
      <Sortable items={items} onMove={(a, b) => onChange(moved(items, a, b))} itemClass="text-row" render={(it, i, handle) => (
        <>
          {handle}
          <span className="rec">{fields.map(([f, label]) => (
            <input key={f} aria-label={label} placeholder={label} value={it[f] ?? ""} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, [f]: e.target.value } : x)))} />
          ))}</span>
          <button type="button" className="icon-btn" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}><Icon name="x" /></button>
        </>
      )} />
      <button type="button" className="btn-ghost" onClick={() => onChange([...items, { _key: key() }])}><Icon name="plus" size={16} /> {addLabel}</button>
    </div>
  );
}

// A screen whose fields save together.
function Screen({ eyebrow, title, lede, changed, onSave, children }: { eyebrow: string; title: string; lede: string; changed: boolean; onSave: () => void; children: ReactNode }) {
  return (
    <section>
      <header className="screen-head"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="lede">{lede}</p></div></header>
      {children}
      {changed && <div className="savebar"><span>You have unsaved changes.</span><button type="button" className="btn" onClick={onSave}>Save changes</button></div>}
    </section>
  );
}
const tidy = (items: Item[]) => items.map((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]))).filter((x) => Object.entries(x).some(([k, v]) => k !== "_key" && v)) as Item[];

export function About({ content, save }: { content: Content; save: Save }) {
  const s = content.site;
  const [bio, setBio] = useState(s.bio ?? []);
  const [skills, setSkills] = useState(s.skills ?? []);
  const [education, setEducation] = useState(s.education ?? []);
  const [tools, setTools] = useState(s.tools ?? []);
  const [busy, setBusy] = useState("");
  const changed = JSON.stringify([bio, skills, education, tools]) !== JSON.stringify([s.bio, s.skills, s.education, s.tools]);
  const portrait = async (files: File[]) => {
    const f = files.find((x) => x.type.startsWith("image/"));
    if (!f) return;
    if (content.assets.portrait && !(await ask({ title: "Replace your portrait?", body: `“${f.name}” will replace the photo on your About page and home page.`, confirm: "Replace portrait", icon: "upload" }))) return;
    setBusy("Uploading…");
    try { const up = await api.upload(f); await save([{ patch: { id: "siteSettings", set: { portrait: { _type: "image", asset: ref(up.id) } } } }], "Portrait changed"); }
    catch (e) { tell("The portrait could not be uploaded", (e as Error).message); }
    setBusy("");
  };
  return (
    <Screen eyebrow="Pages" title="About" lede="Your story, skills, schooling and tools, as they appear on the About page." changed={changed}
      onSave={() => save([{ patch: { id: "siteSettings", set: { bio: bio.map((b) => b.trim()).filter(Boolean), skills: tidy(skills), education: tidy(education), tools: tidy(tools) } } }], "About page saved")}>
      <div className="split">
        <div className="card">
          <h2 className="card-title">Your story</h2>
          <p className="note">The first paragraph is shown large. It also introduces you on the home page.</p>
          <TextList values={bio} onChange={setBio} multiline addLabel="Add a paragraph" />
        </div>
        <div className="card">
          <h2 className="card-title">Portrait</h2>
          <div className="portrait print">{content.assets.portrait ? <img src={thumb(content.assets.portrait, 500)} alt="" /> : <span className="ph" />}</div>
          <Drop onFiles={portrait} multiple={false} label="Replace the portrait" busy={busy} />
        </div>
      </div>
      <div className="card"><h2 className="card-title">Skills</h2><Records items={skills} onChange={setSkills} fields={[["name", "Skill"], ["detail", "Detail (optional)"]]} addLabel="Add a skill" /></div>
      <div className="card"><h2 className="card-title">Education</h2><Records items={education} onChange={setEducation} fields={[["school", "School"], ["program", "Programme"]]} addLabel="Add a school" /></div>
      <div className="card"><h2 className="card-title">Tools</h2><Records items={tools} onChange={setTools} fields={[["name", "Tool"], ["for", "Used for"]]} addLabel="Add a tool" /></div>
    </Screen>
  );
}

export function Commissions({ content, save }: { content: Content; save: Save }) {
  const c = content.site.commissions;
  const [lede, setLede] = useState(c.lede);
  const [takes, setTakes] = useState(c.takes);
  const [pricing, setPricing] = useState(c.pricing);
  const changed = JSON.stringify([lede, takes, pricing]) !== JSON.stringify([c.lede, c.takes, c.pricing]);
  return (
    <Screen eyebrow="Pages" title="Commissions" lede="What you take on. The list also fills the “Type of commission” choices on the enquiry form." changed={changed}
      onSave={() => save([{ patch: { id: "siteSettings", set: { commissions: { lede: lede.trim(), takes: takes.map((t) => t.trim()).filter(Boolean), pricing: pricing.trim() } } } }], "Commissions saved")}>
      <div className="card">
        <Field label="Introduction"><textarea rows={3} value={lede} onChange={(e) => setLede(e.target.value)} /></Field>
        <Field label="Pricing note"><textarea rows={2} value={pricing} onChange={(e) => setPricing(e.target.value)} /></Field>
        <h3 className="sub">What you take on</h3>
        <TextList values={takes} onChange={setTakes} addLabel="Add a type" placeholder="For example, Creature design concepts" />
      </div>
    </Screen>
  );
}

export function Contact({ content, save }: { content: Content; save: Save }) {
  const s = content.site;
  const [email, setEmail] = useState(s.email);
  const [handle, setHandle] = useState(s.instagram.handle);
  const changed = email !== s.email || handle !== s.instagram.handle;
  const h = handle.trim().replace(/^@/, "");
  const valid = /^\S+@\S+\.\S+$/.test(email.trim()) && /^[A-Za-z0-9._]+$/.test(h);
  return (
    <Screen eyebrow="Settings" title="Contact and links" lede="Where enquiries go, and your Instagram, shown in the footer and on the Enquire page." changed={changed && valid}
      onSave={() => save([{ patch: { id: "siteSettings", set: { email: email.trim(), instagram: { handle: h, url: `https://www.instagram.com/${h}` } } } }], "Contact details saved")}>
      <div className="card">
        <Field label="Email for enquiries" hint="The enquiry form sends to this address."><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Instagram username" hint={`Links to instagram.com/${h || "…"}`}><input value={handle} onChange={(e) => setHandle(e.target.value)} /></Field>
        {changed && !valid && <p className="note warn">Check the email address and the Instagram username.</p>}
      </div>
    </Screen>
  );
}
