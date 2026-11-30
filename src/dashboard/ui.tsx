// Small building blocks shared by the dashboard screens.
import { useEffect, useRef, useState, type ReactNode } from "react";

// Phosphor icons (regular), the same family as the website; only these are bundled.
import i_dots from "@phosphor-icons/core/assets/regular/dots-six-vertical.svg?raw";
import i_up from "@phosphor-icons/core/assets/regular/arrow-up.svg?raw";
import i_down from "@phosphor-icons/core/assets/regular/arrow-down.svg?raw";
import i_plus from "@phosphor-icons/core/assets/regular/plus.svg?raw";
import i_x from "@phosphor-icons/core/assets/regular/x.svg?raw";
import i_eye from "@phosphor-icons/core/assets/regular/eye.svg?raw";
import i_eyeOff from "@phosphor-icons/core/assets/regular/eye-slash.svg?raw";
import i_upload from "@phosphor-icons/core/assets/regular/upload-simple.svg?raw";
import i_trash from "@phosphor-icons/core/assets/regular/trash.svg?raw";
import i_arrowLeft from "@phosphor-icons/core/assets/regular/arrow-left.svg?raw";
import i_external from "@phosphor-icons/core/assets/regular/arrow-square-out.svg?raw";
import i_check from "@phosphor-icons/core/assets/regular/check.svg?raw";
import i_folder from "@phosphor-icons/core/assets/regular/folder-simple.svg?raw";
import i_house from "@phosphor-icons/core/assets/regular/house.svg?raw";
import i_user from "@phosphor-icons/core/assets/regular/user.svg?raw";
import i_brush from "@phosphor-icons/core/assets/regular/paint-brush.svg?raw";
import i_envelope from "@phosphor-icons/core/assets/regular/envelope-simple.svg?raw";
import i_rocket from "@phosphor-icons/core/assets/regular/rocket-launch.svg?raw";
import i_image from "@phosphor-icons/core/assets/regular/image-square.svg?raw";
import i_images from "@phosphor-icons/core/assets/regular/images.svg?raw";
import i_quotes from "@phosphor-icons/core/assets/regular/quotes.svg?raw";
import i_signOut from "@phosphor-icons/core/assets/regular/sign-out.svg?raw";
import i_list from "@phosphor-icons/core/assets/regular/list.svg?raw";
import i_warning from "@phosphor-icons/core/assets/regular/warning-circle.svg?raw";
const ICONS: Record<string, string> = { dots: i_dots, up: i_up, down: i_down, plus: i_plus, x: i_x, eye: i_eye, eyeOff: i_eyeOff, upload: i_upload, trash: i_trash, arrowLeft: i_arrowLeft, external: i_external, check: i_check, folder: i_folder, house: i_house, user: i_user, brush: i_brush, envelope: i_envelope, rocket: i_rocket, image: i_image, images: i_images, warning: i_warning, quotes: i_quotes, signOut: i_signOut, list: i_list };
const inner = (svg: string) => svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, "");
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: inner(ICONS[name] ?? "") }} />;
}

// A field with a label and an optional hint.
export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return <label className={`field${wide ? " wide" : ""}`}><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

// A list the user can reorder by dragging (mouse) or with the arrow buttons (keyboard, touch).
export function Sortable<T>({ items, onMove, render, className = "", itemClass = "" }: {
  items: T[]; onMove: (from: number, to: number) => void; render: (item: T, i: number, handle: ReactNode) => ReactNode; className?: string; itemClass?: string;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  return (
    <ul className={`sortable ${className}`}>
      {items.map((it, i) => {
        const handle = (
          <span className="handle">
            <span className="grip" title="Drag to reorder"><Icon name="dots" /></span>
            <button type="button" className="nudge" aria-label="Move up" disabled={i === 0} onClick={(e) => { e.stopPropagation(); onMove(i, i - 1); }}><Icon name="up" size={14} /></button>
            <button type="button" className="nudge" aria-label="Move down" disabled={i === items.length - 1} onClick={(e) => { e.stopPropagation(); onMove(i, i + 1); }}><Icon name="down" size={14} /></button>
          </span>
        );
        return (
          <li key={i} className={`${itemClass}${drag === i ? " dragging" : ""}${over === i && drag !== i ? " over" : ""}`} draggable
            onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; }}
            onDragOver={(e) => { e.preventDefault(); setOver(i); }}
            onDragEnd={() => { setDrag(null); setOver(null); }}
            onDrop={(e) => { e.preventDefault(); if (drag !== null && drag !== i) onMove(drag, i); setDrag(null); setOver(null); }}>
            {render(it, i, handle)}
          </li>
        );
      })}
    </ul>
  );
}
export const moved = <T,>(list: T[], from: number, to: number) => { const a = [...list]; const [x] = a.splice(from, 1); a.splice(to, 0, x); return a; };

// A panel that slides in from the right (native dialog: focus trap, Escape closes).
export function Drawer({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} className="drawer" onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="drawer-head"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" /></button></div>
      <div className="drawer-body">{open && children}</div>
      {footer && <div className="drawer-foot">{footer}</div>}
    </dialog>
  );
}

// Confirmation modal. Any screen calls `ask({...})` and awaits true (confirmed) or false (cancelled).
// One <ConfirmHost /> in App renders it: a native modal dialog, so focus stays inside, Escape and a click outside
// cancel, and it stacks above an open drawer. Cancel has focus first, so Enter never deletes by accident.
export type Ask = { title: string; body?: ReactNode; confirm: string; cancel?: string | false; danger?: boolean; icon?: string };
let opener: ((a: Ask) => Promise<boolean>) | null = null;
export const ask = (a: Ask): Promise<boolean> => (opener ? opener(a) : Promise.resolve(window.confirm(a.title)));

// A message with only an OK button (problems with an upload, for example).
export const tell = (title: string, body?: ReactNode) => ask({ title, body, confirm: "OK", cancel: false }).then(() => undefined);

// A button whose action takes a moment (saving, deleting). While it runs it shows a spinner and `busy` (for
// example "Saving…") and ignores further clicks. `confirm` asks first; the spinner starts only after a yes.
export function Act({ onClick, busy, confirm, children, className = "btn", disabled, title, ariaLabel }: {
  onClick: () => unknown; busy: string; confirm?: Ask | (() => Promise<boolean>); children: ReactNode;
  className?: string; disabled?: boolean; title?: string; ariaLabel?: string;
}) {
  const [working, setWorking] = useState(false);
  const alive = useRef(true), running = useRef(false);   // `running` blocks a second click before the re-render
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = async () => {
    if (running.current) return;
    running.current = true;
    try {
      if (confirm && !(await (typeof confirm === "function" ? confirm() : ask(confirm)))) return;
      setWorking(true);
      await onClick();
    } finally { running.current = false; if (alive.current) setWorking(false); }
  };
  return (
    <button type="button" className={`${className}${working ? " working" : ""}`} disabled={disabled || working} aria-busy={working || undefined}
      title={title} aria-label={working ? busy : ariaLabel} onClick={run}>
      {working ? <><span className="spinner" aria-hidden="true" /> {busy}</> : children}
    </button>
  );
}

export function ConfirmHost() {
  const [req, setReq] = useState<(Ask & { resolve: (ok: boolean) => void }) | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { opener = (a) => new Promise((resolve) => setReq({ ...a, resolve })); return () => { opener = null; }; }, []);
  useEffect(() => { const d = ref.current; if (!d) return; if (req && !d.open) d.showModal(); if (!req && d.open) d.close(); }, [req]);
  const done = (ok: boolean) => { req?.resolve(ok); setReq(null); };
  return (
    <dialog ref={ref} className="confirm" aria-labelledby="confirm-title" aria-describedby={req?.body ? "confirm-body" : undefined}
      onCancel={(e) => { e.preventDefault(); done(false); }} onClick={(e) => { if (e.target === ref.current) done(false); }}>
      {req && (
        <div className="confirm-in">
          <span className={`confirm-icon${req.danger ? " danger" : ""}`}><Icon name={req.icon ?? (req.danger ? "trash" : "warning")} size={22} /></span>
          <h2 id="confirm-title">{req.title}</h2>
          {req.body && <p id="confirm-body">{req.body}</p>}
          <div className="confirm-actions">
            {req.cancel !== false && <button type="button" className="btn-ghost" autoFocus onClick={() => done(false)}>{req.cancel ?? "Cancel"}</button>}
            <button type="button" className={`btn${req.danger ? " btn-danger" : ""}`} autoFocus={req.cancel === false} onClick={() => done(true)}>{req.confirm}</button>
          </div>
        </div>
      )}
    </dialog>
  );
}

// Upload area: click or drop files.
export function Drop({ onFiles, label, accept = "image/*", multiple = true, busy, sub }: { onFiles: (f: File[]) => void; label: string; accept?: string; multiple?: boolean; busy?: string; sub?: string }) {
  const [hot, setHot] = useState(false);
  return (
    <label className={`drop${hot ? " hot" : ""}`} onDragOver={(e) => { e.preventDefault(); setHot(true); }} onDragLeave={() => setHot(false)}
      onDrop={(e) => { e.preventDefault(); setHot(false); onFiles([...e.dataTransfer.files]); }}>
      <input type="file" accept={accept} multiple={multiple} onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <Icon name="upload" size={22} /><span>{busy || label}</span>{sub && !busy && <small className="drop-sub">{sub}</small>}
    </label>
  );
}

// Editable list of short text rows (bio paragraphs, commission types).
export function TextList({ values, onChange, multiline, addLabel, placeholder }: { values: string[]; onChange: (v: string[]) => void; multiline?: boolean; addLabel: string; placeholder?: string }) {
  return (
    <div className="text-list">
      <Sortable items={values} onMove={(a, b) => onChange(moved(values, a, b))} itemClass="text-row" render={(v, i, handle) => (
        <>
          {handle}
          {multiline
            ? <textarea rows={Math.max(3, Math.ceil(v.length / 62) + 1)} value={v} placeholder={placeholder} onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))} />
            : <input value={v} placeholder={placeholder} onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))} />}
          <button type="button" className="icon-btn" aria-label="Remove" onClick={() => onChange(values.filter((_, j) => j !== i))}><Icon name="x" /></button>
        </>
      )} />
      <button type="button" className="btn-ghost" onClick={() => onChange([...values, ""])}><Icon name="plus" size={16} /> {addLabel}</button>
    </div>
  );
}
