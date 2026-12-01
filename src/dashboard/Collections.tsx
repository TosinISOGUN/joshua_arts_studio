// Collections: reorder and hide them, edit their text, and manage the works inside each one.
import { useMemo, useState } from "react";
import { api, key, ref, slugify, thumb, uniqueId, pickImage, type Artwork, type Collection, type Content, type Mutation, type ArtImage, type ArtVideo } from "./api";
import { Act, Drawer, Drop, Field, Icon, Sortable, ask, moved, tell } from "./ui";

type Save = (m: Mutation[], done: string) => Promise<boolean>;
const reorder = (ids: string[]): Mutation[] => ids.map((id, n) => ({ patch: { id, set: { order: n + 1 } } }));

export function Collections({ content, save }: { content: Content; save: Save }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const open = content.collections.find((c) => c._id === openId);
  const works = (c: Collection) => content.artworks.filter((a) => a.collection._ref === c._id);

  if (open) return <CollectionView c={open} content={content} save={save} back={() => setOpenId(null)} />;
  return (
    <section>
      <header className="screen-head">
        <div><p className="eyebrow">Your gallery</p><h1>Collections</h1>
          <p className="lede">Drag to change the order they appear on the site. Hide a collection to take it off the site without deleting anything.</p></div>
        <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" /> New collection</button>
      </header>
      <Sortable items={content.collections} className="rows" itemClass="row"
        onMove={(a, b) => save(reorder(moved(content.collections, a, b).map((c) => c._id)), "Order saved")}
        render={(c, _i, handle) => {
          const coverUrl = c.coverImageUrl || pickImage(content, c.cover)?.image?.url;
          const n = works(c).length;
          return (
            <>
              {handle}
              <button type="button" className="row-main" onClick={() => setOpenId(c._id)}>
                <span className="print print-sm">{coverUrl ? <img src={thumb(coverUrl, 160, 160)} alt="" /> : <span className="ph" />}</span>
                <span className="row-text"><b>{c.title}</b><span>{n} {n === 1 ? "work" : "works"}{c.theme === "night" ? " · night theme" : ""}</span></span>
              </button>
              <Act className={`pill${c.hidden ? " off" : ""}`} busy={c.hidden ? "Showing…" : "Hiding…"} onClick={() => save([{ patch: { id: c._id, set: { hidden: !c.hidden } } }], c.hidden ? `${c.title} is shown` : `${c.title} is hidden`)}>
                <Icon name={c.hidden ? "eyeOff" : "eye"} size={16} /> {c.hidden ? "Hidden" : "Shown"}
              </Act>
            </>
          );
        }} />
      <NewCollection open={adding} close={() => setAdding(false)} content={content} save={save} />
    </section>
  );
}

function NewCollection({ open, close, content, save }: { open: boolean; close: () => void; content: Content; save: Save }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const create = async () => {
    const slug = slugify(title);
    const id = uniqueId("collection", slug, new Set(content.collections.map((c) => c._id)));
    const ok = await save([{ create: { _id: id, _type: "collection", title: title.trim(), slug: { _type: "slug", current: id.replace(/^collection-/, "") }, description: description.trim(), theme: "paper", bandFocus: "50% 50%", order: content.collections.length + 1 } }], `${title} created. Add works to it to show it on the site.`);
    if (ok) { setTitle(""); setDescription(""); close(); }
  };
  return (
    <Drawer open={open} title="New collection" onClose={close}
      footer={<><button type="button" className="btn-ghost" onClick={close}>Cancel</button><Act disabled={!title.trim()} busy="Creating…" onClick={create}>Create collection</Act></>}>
      <Field label="Name"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example, Sketchbook" autoFocus /></Field>
      <Field label="Description" hint="One or two sentences shown at the top of the collection."><textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      <p className="note">A collection appears on the site once it has at least one work in it.</p>
    </Drawer>
  );
}

function CollectionView({ c, content, save, back }: { c: Collection; content: Content; save: Save; back: () => void }) {
  const works = content.artworks.filter((a) => a.collection._ref === c._id);
  const [editing, setEditing] = useState<string | null>(null);   // artwork id, or "new"
  const [form, setForm] = useState({ title: c.title, description: c.description, theme: c.theme, bandFocus: c.bandFocus || "50% 50%" });
  const changed = form.title !== c.title || form.description !== c.description || form.theme !== c.theme || form.bandFocus !== (c.bandFocus || "50% 50%");
  const coverUrl = c.coverImageUrl || pickImage(content, c.cover)?.image?.url;
  const editingWork = works.find((w) => w._id === editing);

  const confirmRemove = async () => {
    if (works.length) {
      await ask({ title: "This collection still has works", body: `Move its ${works.length} ${works.length === 1 ? "work" : "works"} to another collection, or delete them, before deleting "${c.title}".`, confirm: "OK", cancel: false });
      return false;
    }
    return ask({ title: `Delete "${c.title}"?`, body: "The collection will be removed from your dashboard and, after you publish, from the website. This cannot be undone.", confirm: "Delete collection", danger: true });
  };
  const remove = async () => { if (await save([{ delete: { id: c._id } }], `${c.title} deleted`)) back(); };

  return (
    <section>
      <button type="button" className="back" onClick={back}><Icon name="arrowLeft" size={16} /> All collections</button>
      <header className="screen-head">
        <div><p className="eyebrow">Collection</p><h1>{c.title}</h1></div>
        <button type="button" className="btn" onClick={() => setEditing("new")}><Icon name="plus" /> Add a work</button>
      </header>

      <div className="split">
        <div className="card">
          <h2 className="card-title">Details</h2>
          <Field label="Name"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Description"><textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Look" hint="Night gives the collection pages a dark gallery wall, as WYLD has.">
            <span className="seg">
              {(["paper", "night"] as const).map((t) => <button key={t} type="button" aria-pressed={form.theme === t} onClick={() => setForm({ ...form, theme: t })}>{t === "paper" ? "Paper" : "Night"}</button>)}
            </span>
          </Field>
          <div className="row-actions">
            <Act className="btn-ghost danger" busy="Deleting…" confirm={confirmRemove} onClick={remove}><Icon name="trash" size={16} /> Delete collection</Act>
            <Act disabled={!changed || !form.title.trim()} busy="Saving…" onClick={() => save([{ patch: { id: c._id, set: { title: form.title.trim(), description: form.description.trim(), theme: form.theme, bandFocus: form.bandFocus } } }], "Collection saved")}>Save details</Act>
          </div>
        </div>
        <div className="card">
          <h2 className="card-title">Cover</h2>
          {c.coverVideoUrl
            ? <p className="note">This collection has a <b>video cover</b>. It plays on the home page band. The cover picture shows on the Work page, and while the video loads.</p>
            : <p className="note">Shown on the home page band and the Work page. Choose a picture from the works below with “Use as cover”, or upload one here. Upload a video to make it move.</p>}
          <div className="cover-box">
            {c.coverVideoUrl
              ? <video key={c.coverVideoUrl} src={c.coverVideoUrl} poster={c.coverPosterUrl ? thumb(c.coverPosterUrl, 900) : coverUrl ? thumb(coverUrl, 900) : undefined}
                  muted loop autoPlay playsInline style={{ objectPosition: form.bandFocus }} />
              : coverUrl ? <img src={thumb(coverUrl, 900)} alt="" style={{ objectPosition: form.bandFocus }} /> : <span className="ph" />}
          </div>
          <CoverUpload c={c} save={save} />
          <Field label="Which part of the cover to show on the home page band" hint="Slide to move the crop up or down.">
            <input type="range" min={0} max={100} value={parseInt(form.bandFocus.split(" ")[1]) || 50} onChange={(e) => setForm({ ...form, bandFocus: `50% ${e.target.value}%` })} />
          </Field>
        </div>
      </div>

      <h2 className="section-title">Works <span>{works.length}</span></h2>
      {!works.length && <p className="empty">No works yet. Add the first one with “Add a work”.</p>}
      <Sortable items={works} className="tiles" itemClass="tile"
        onMove={(a, b) => save(reorder(moved(works, a, b).map((w) => w._id)), "Order saved")}
        render={(w, _i, handle) => (
          <>
            <button type="button" className="tile-main" onClick={() => setEditing(w._id)}>
              <span className="print">{w.images[0]?.url ? <img src={thumb(w.images[0].url, 400, 400)} alt="" loading="lazy" /> : <span className="ph" />}</span>
              <span className="tile-cap"><b>{w.title}</b><span>{w.year}{w.images.length > 1 ? ` · ${w.images.length} images` : ""}{w.videos?.length ? ` · ${w.videos.length === 1 ? "1 video" : `${w.videos.length} videos`}` : ""}</span></span>
              {w.hidden && <span className="badge">Hidden</span>}
            </button>
            <div className="tile-tools">
              {handle}
              {w.images[0] && <Act className="btn-ghost sm" busy="Saving…" onClick={() => save([{ patch: { id: c._id, set: { cover: { _type: "pick", artwork: ref(w._id), imageKey: w.images[0]._key } }, unset: ["coverImage"] } }], "Cover changed")}>Use as cover</Act>}
            </div>
          </>
        )} />

      <ArtworkEditor key={editing ?? "none"} open={!!editing} work={editingWork} collection={c} content={content} save={save} close={() => setEditing(null)} />
    </section>
  );
}

// Upload a cover: a picture (used instead of the one picked from the works) or a video (plays on the home page
// band). A new video uses the cover picture as its still (the old still belonged to the old video), so the poster
// is cleared. Cloudflare accepts uploads up to 100 MB.
const MAX_VIDEO_MB = 95;
const MAX_IMAGE_MB = 20;
const VIDEO_LIMIT = `MP4, WebM or MOV, up to ${MAX_VIDEO_MB} MB. A clip of 10 to 20 seconds is usually under 20 MB.`;
const COVER_LIMIT = `Pictures (JPG, PNG or WebP) up to ${MAX_IMAGE_MB} MB · videos (MP4, WebM or MOV) up to ${MAX_VIDEO_MB} MB.`;
const IMAGE_TYPES = /^image\/(jpeg|png|webp|avif)$/;
const VIDEO_TYPES = /^video\/(mp4|webm|quicktime)$/;
const mb = (f: File) => Math.max(1, Math.round(f.size / 1048576));
function CoverUpload({ c, save }: { c: Collection; save: Save }) {
  const [busy, setBusy] = useState("");
  const upload = async (files: File[]) => {
    const f = files.find((x) => IMAGE_TYPES.test(x.type) || VIDEO_TYPES.test(x.type));
    if (!f) return tell("That file cannot be used as a cover", "Choose a picture (JPG, PNG or WebP) or a video (MP4, WebM or MOV).");
    if (IMAGE_TYPES.test(f.type)) {
      if (f.size > MAX_IMAGE_MB * 1024 * 1024) return tell("That picture is too large", `It is ${mb(f)} MB; pictures must be under ${MAX_IMAGE_MB} MB. Save it as a JPG or WebP and try again.`);
      if (c.coverImageUrl && !(await ask({ title: "Replace the cover picture?", body: `“${f.name}” will be the cover instead of the current picture.`, confirm: "Replace picture", icon: "upload" }))) return;
      setBusy(`Uploading the picture (${mb(f)} MB)…`);
      try {
        const up = await api.upload(f);
        await save([{ patch: { id: c._id, set: { coverImage: { _type: "image", asset: ref(up.id) } } } }], c.coverImageUrl ? "Cover picture replaced" : "Cover picture added");
      } catch (e) { tell("The picture could not be uploaded", (e as Error).message); }
      return setBusy("");
    }
    if (f.size > MAX_VIDEO_MB * 1024 * 1024) return tell("That video is too large", `It is ${mb(f)} MB; videos must be under ${MAX_VIDEO_MB} MB. A short clip of 10 to 20 seconds is usually under 20 MB, and loads faster for visitors too.`);
    if (c.coverVideoUrl && !(await ask({ title: "Replace the cover video?", body: `“${f.name}” will play on the home page band instead of the current video.`, confirm: "Replace video", icon: "upload" }))) return;
    setBusy(`Uploading the video (${mb(f)} MB)…`);
    try {
      const up = await api.upload(f, "file");
      await save([{ patch: { id: c._id, set: { coverVideo: { _type: "file", asset: ref(up.id) } }, unset: ["coverPoster"] } }], c.coverVideoUrl ? "Video replaced" : "Video cover added");
    } catch (e) { tell("The video could not be uploaded", (e as Error).message); }
    setBusy("");
  };
  const confirmRemoveVideo = { title: "Remove the cover video?", body: "The cover picture will show on the home page band instead. You can add a video again at any time.", confirm: "Remove video", danger: true };
  const removeVideo = () => save([{ patch: { id: c._id, unset: ["coverVideo", "coverPoster"] } }], "Video removed");
  const confirmRemovePicture = { title: "Remove the uploaded cover picture?", body: "The picture chosen from the works with “Use as cover” will be the cover again.", confirm: "Remove picture", danger: true };
  const removePicture = () => save([{ patch: { id: c._id, unset: ["coverImage"] } }], "Cover picture removed");
  return (
    <div className="cover-video">
      <Drop onFiles={upload} accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime" multiple={false} busy={busy} sub={COVER_LIMIT}
        label="Upload a cover: drop a picture or a video here, or click to choose" />
      <p className="field-hint">A picture replaces the cover chosen from the works. A video plays on the home page band: MP4 works best, kept short (10 to 20 seconds) and without sound, since it plays muted and on repeat.</p>
      {!busy && (c.coverImageUrl || c.coverVideoUrl) && (
        <div className="cover-remove">
          {c.coverImageUrl && <Act className="btn-ghost sm danger" busy="Removing…" confirm={confirmRemovePicture} onClick={removePicture}><Icon name="trash" size={14} /> Remove uploaded picture</Act>}
          {c.coverVideoUrl && <Act className="btn-ghost sm danger" busy="Removing…" confirm={confirmRemoveVideo} onClick={removeVideo}><Icon name="trash" size={14} /> Remove video</Act>}
        </div>
      )}
    </div>
  );
}

// Add or edit one work: its details and images.
function ArtworkEditor({ open, work, collection, content, save, close }: {
  open: boolean; work?: Artwork; collection: Collection; content: Content; save: Save; close: () => void;
}) {
  const [title, setTitle] = useState(work?.title ?? "");
  const [year, setYear] = useState(work?.year ?? String(new Date().getFullYear()));
  const [medium, setMedium] = useState(work?.medium ?? "");
  const [colId, setColId] = useState(work?.collection._ref ?? collection._id);
  const [hidden, setHidden] = useState(!!work?.hidden);
  const [images, setImages] = useState<ArtImage[]>(work?.images ?? []);
  const [videos, setVideos] = useState<ArtVideo[]>(work?.videos ?? []);
  const [busy, setBusy] = useState("");
  const [vidBusy, setVidBusy] = useState("");
  const missingAlt = images.some((i) => !i.alt?.trim()) || videos.some((v) => !v.label?.trim());
  const ids = useMemo(() => new Set(content.artworks.map((a) => a._id)), [content.artworks]);

  const add = async (files: File[]) => {
    const list = files.filter((f) => f.type.startsWith("image/"));
    for (const [n, f] of list.entries()) {
      setBusy(`Uploading ${n + 1} of ${list.length}…`);
      try {
        const up = await api.upload(f);
        setImages((xs) => [...xs, { _type: "artImage", _key: key(), image: { _type: "image", asset: ref(up.id) }, alt: "", source: f.name, url: up.url }]);
      } catch (e) { await tell(`“${f.name}” could not be uploaded`, (e as Error).message); }
    }
    setBusy("");
  };

  // Videos play after the images on the work's page. A new video uses the main image as its still.
  const addVideos = async (files: File[]) => {
    const list = files.filter((f) => /^video\/(mp4|webm|quicktime)$/.test(f.type));
    if (!list.length) return tell("That is not a video", "Choose a video file: MP4, WebM or MOV.");
    for (const [n, f] of list.entries()) {
      if (f.size > MAX_VIDEO_MB * 1024 * 1024) { await tell(`“${f.name}” is too large`, `It is ${Math.round(f.size / 1048576)} MB; videos must be under ${MAX_VIDEO_MB} MB. A short clip of 10 to 20 seconds is usually under 20 MB, and loads faster for visitors too.`); continue; }
      setVidBusy(`Uploading ${list.length > 1 ? `video ${n + 1} of ${list.length}` : "the video"} (${Math.round(f.size / 1048576)} MB)…`);
      try {
        const up = await api.upload(f, "file");
        setVideos((xs) => [...xs, { _type: "artVideo", _key: key(), label: "", file: { _type: "file", asset: ref(up.id) }, source: f.name, url: up.url }]);
      } catch (e) { await tell(`“${f.name}” could not be uploaded`, (e as Error).message); }
    }
    setVidBusy("");
  };
  const removeVideo = async (i: number) => {
    if (await ask({ title: "Remove this video?", body: "It comes off this work when you save. Until then you can close the panel without saving to keep it.", confirm: "Remove video", danger: true }))
      setVideos((xs) => xs.filter((_, j) => j !== i));
  };

  const submit = async () => {
    const clean = images.map(({ url, ...i }) => ({ ...i, alt: i.alt.trim() }));
    const cleanVideos = videos.map(({ url, posterUrl, ...v }) => ({ ...v, label: v.label.trim() }));
    const fields = { title: title.trim(), year: year.trim(), medium: medium.trim(), hidden, images: clean, videos: cleanVideos };
    if (work) {
      const moving = colId !== work.collection._ref;
      const order = moving ? content.artworks.filter((a) => a.collection._ref === colId).length + 1 : work.order;
      if (await save([{ patch: { id: work._id, set: { ...fields, collection: ref(colId), order } } }], `${fields.title} saved`)) close();
    } else {
      const id = uniqueId("artwork", slugify(fields.title), ids);
      const order = content.artworks.filter((a) => a.collection._ref === colId).length + 1;
      if (await save([{ create: { _id: id, _type: "artwork", ...fields, slug: { _type: "slug", current: id.replace(/^artwork-/, "") }, collection: ref(colId), order } }], `${fields.title} added`)) close();
    }
  };

  // Deleting a work also takes it off the home page and out of any collection cover that uses it.
  const confirmRemove = { title: `Delete "${work?.title}"?`, body: "The work and its images will be removed, including from the home page if it is shown there. This cannot be undone. To take it off the site for now, set it to Hidden instead.", confirm: "Delete work", danger: true };
  const remove = async () => {
    if (!work) return;
    const s = content.site;
    const keep = (list: typeof s.home.ring) => list.filter((p) => p.artwork._ref !== work._id);
    const m: Mutation[] = [{ patch: { id: "siteSettings", set: { "home.ring": keep(s.home.ring), "home.selected": keep(s.home.selected), "home.collage": keep(s.home.collage) } } }];
    for (const c of content.collections.filter((c) => c.cover?.artwork._ref === work._id)) {
      const other = content.artworks.find((a) => a.collection._ref === c._id && a._id !== work._id && a.images.length);
      m.push(other ? { patch: { id: c._id, set: { cover: { _type: "pick", artwork: ref(other._id), imageKey: other.images[0]._key } } } } : { patch: { id: c._id, unset: ["cover"] } });
    }
    m.push({ delete: { id: work._id } });
    if (await save(m, `${work.title} deleted`)) close();
  };

  const ready = title.trim() && images.length && !missingAlt && !busy && !vidBusy;
  return (
    <Drawer open={open} title={work ? work.title : "New work"} onClose={close}
      footer={<>
        {work && <Act className="btn-ghost danger" busy="Deleting…" confirm={confirmRemove} onClick={remove}><Icon name="trash" size={16} /> Delete</Act>}
        <span className="grow" />
        {!ready && !busy && <span className="foot-hint">{!title.trim() ? "Add a title" : !images.length ? "Add at least one image" : missingAlt ? (videos.some((v) => !v.label?.trim()) ? "Describe every video" : "Describe every image") : ""}</span>}
        <Act disabled={!ready} busy={work ? "Saving…" : "Adding…"} onClick={submit}>{work ? "Save changes" : "Add to collection"}</Act>
      </>}>
      <div className="f2">
        <Field label="Title" wide><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title of the work" /></Field>
        <Field label="Year"><input value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" /></Field>
      </div>
      <Field label="Medium" hint="For example, Digital illustration, or Ink and watercolour."><input value={medium} onChange={(e) => setMedium(e.target.value)} /></Field>
      <div className="f2">
        <Field label="Collection">
          <select value={colId} onChange={(e) => setColId(e.target.value)}>{content.collections.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}</select>
        </Field>
        <Field label="On the site">
          <span className="seg"><button type="button" aria-pressed={!hidden} onClick={() => setHidden(false)}>Shown</button><button type="button" aria-pressed={hidden} onClick={() => setHidden(true)}>Hidden</button></span>
        </Field>
      </div>

      <h3 className="sub">Images <span>The first one leads; drag to reorder.</span></h3>
      <Sortable items={images} className="img-list" itemClass="img-row" onMove={(a, b) => setImages(moved(images, a, b))} render={(img, i, handle) => (
        <>
          {handle}
          <span className="print print-sm">{img.url ? <img src={thumb(img.url, 160, 160)} alt="" /> : <span className="ph" />}</span>
          <Field label={i === 0 ? "Description (main image)" : "Description"} hint={!img.alt.trim() ? "Needed: describe what the image shows, for people who cannot see it." : undefined}>
            <input value={img.alt} placeholder="What does the image show?" className={!img.alt.trim() ? "needs" : ""}
              onChange={(e) => setImages(images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))} />
          </Field>
          <button type="button" className="icon-btn" aria-label="Remove image" onClick={() => setImages(images.filter((_, j) => j !== i))}><Icon name="x" /></button>
        </>
      )} />
      <Drop onFiles={add} label="Drop images here, or click to choose" busy={busy} />

      <h3 className="sub">Videos <span>They play after the images on the work's page.</span></h3>
      {videos.length > 0 && <Sortable items={videos} className="img-list" itemClass="img-row" onMove={(a, b) => setVideos(moved(videos, a, b))} render={(v, i, handle) => (
        <>
          {handle}
          <span className="print print-vid">{v.url ? <video src={v.url} poster={v.posterUrl ? thumb(v.posterUrl, 320) : images[0]?.url ? thumb(images[0].url, 320) : undefined} muted loop playsInline preload="metadata"
            onMouseEnter={(e) => e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} /> : <span className="ph" />}</span>
          <Field label="Description" hint={!v.label?.trim() ? "Needed: describe what happens in the video, for people who cannot see it." : undefined}>
            <input value={v.label ?? ""} placeholder="What does the video show?" className={!v.label?.trim() ? "needs" : ""}
              onChange={(e) => setVideos(videos.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          </Field>
          <button type="button" className="icon-btn" aria-label="Remove video" onClick={() => removeVideo(i)}><Icon name="x" /></button>
        </>
      )} />}
      <Drop onFiles={addVideos} accept="video/mp4,video/webm,video/quicktime" label={videos.length ? "Add another video: drop it here, or click to choose" : "Add a video: drop it here, or click to choose"} busy={vidBusy} sub={`${VIDEO_LIMIT.replace("MB.", "MB each.")}`} />
    </Drawer>
  );
}
