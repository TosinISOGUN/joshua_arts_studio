// POST /send-enquiry: the enquiry form on /enquire, emailed to Joshua through Cloudflare Email Routing.
// Public (no login). Until sending is set up (the EMAIL binding and ENQUIRY_FROM, see HANDOVER Part 7) it answers
// 503 and the form falls back to opening the visitor's own email app, as before.
//
// Settings:
//   EMAIL (send_email binding)   Cloudflare Email Routing. Can only send to verified destination addresses.
//   ENQUIRY_FROM                 Sender on the Email Routing domain, e.g. enquiries@joshstudio.org
//   ENQUIRY_TO (optional)        Recipient; by default the email address saved in the dashboard (Contact and links)
//   TURNSTILE_SECRET (secret, optional)  Cloudflare Turnstile spam check; skipped while unset
//   ENQUIRY_ALSO (secret, optional)  Comma-separated addresses that get a copy of every enquiry (e.g. for testing).
//                                Each must be a verified destination address in Email Routing too.
import { EmailMessage } from "cloudflare:email";

export interface EnquiryEnv {
  EMAIL?: { send: (m: EmailMessage) => Promise<void> };
  ENQUIRY_FROM?: string; ENQUIRY_TO?: string; ENQUIRY_ALSO?: string; TURNSTILE_SECRET?: string;
  SANITY_PROJECT_ID: string; SANITY_DATASET: string;
}

const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/;
const LIMITS = { name: 120, email: 200, type: 80, deadline: 120, refs: 1500, details: 6000 } as const;
type Fields = Record<keyof typeof LIMITS, string> & { path: string };

export async function enquiry(req: Request, env: EnquiryEnv): Promise<Response> {
  if (req.method !== "POST") return reply({ error: "Use POST" }, 405);
  if (!env.EMAIL || !env.ENQUIRY_FROM) return reply({ error: "not-set-up" }, 503);
  if (Number(req.headers.get("Content-Length") || 0) > 20_000) return reply({ error: "Your message is too long." }, 413);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ error: "Please try again." }, 400); }
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "").replace(/\r\n?/g, "\n").trim();

  // Bots: a hidden field people never see, and forms sent faster than a person could fill them in, or with no
  // timing at all (something posting here without using the form). They are told it worked, so they do not try again.
  if (str("website") || !(Number(body.elapsed) >= 2500)) return reply({ ok: true });

  if (env.TURNSTILE_SECRET) {
    const form = new FormData();
    form.append("secret", env.TURNSTILE_SECRET);
    form.append("response", str("turnstile"));
    const ip = req.headers.get("CF-Connecting-IP");
    if (ip) form.append("remoteip", ip);
    const check = (await (await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form })).json()) as { success: boolean };
    if (!check.success) return reply({ error: "The spam check did not pass. Please reload the page and try again." }, 403);
  }

  const f = { path: str("path") } as Fields;
  for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) f[k] = str(k).slice(0, LIMITS[k]);
  f.name = f.name.replace(/\s+/g, " ");
  if (!f.name || !f.details) return reply({ error: "Please fill in your name and the project details." }, 400);
  if (!EMAIL_RE.test(f.email)) return reply({ error: "Please enter a valid email address." }, 400);
  if (!f.type) f.type = "Commission";

  // Who receives it, and the piece the visitor came from (looked up, never taken from the visitor).
  const slug = /^\/work\/[a-z0-9-]+\/([a-z0-9-]+)$/.exec(f.path)?.[1] ?? "";
  const q = `{ "to": *[_id == "siteSettings"][0].email, "studio": *[_id == "siteSettings"][0].studio,
    "piece": *[_type == "artwork" && slug.current == $slug && hidden != true][0]{ title, year, "img": images[0].image.asset->url } }`;
  const res = await fetch(`https://${env.SANITY_PROJECT_ID}.api.sanity.io/v2025-02-19/data/query/${env.SANITY_DATASET}?query=${encodeURIComponent(q)}&%24slug=${encodeURIComponent(JSON.stringify(slug))}&perspective=published`);
  const site = res.ok ? ((await res.json()) as { result: { to?: string; studio?: string; piece?: Piece | null } }).result : {};
  const to = env.ENQUIRY_TO || site.to;
  if (!to) return reply({ error: "not-set-up" }, 503);

  const origin = new URL(req.url).origin;
  const piece = site.piece && slug ? { ...site.piece, url: `${origin}${f.path}` } : null;
  const subject = `Commission enquiry from ${f.name}: ${f.type}`;
  const plain = text(f, piece), rich = html(f, piece, origin, site.studio || "Joshua's Studio of Arts");
  const message = (rcpt: string) => new EmailMessage(env.ENQUIRY_FROM!, rcpt, mime({ from: env.ENQUIRY_FROM!, to: rcpt, subject, replyTo: { name: f.name, email: f.email } }, plain, rich));

  try { await env.EMAIL.send(message(to)); }
  catch (e) { console.error("enquiry send failed", e); return reply({ error: "send-failed" }, 502); }
  // Copies (ENQUIRY_ALSO): the same email, each on its own. A failed copy never fails Joshua's.
  const copies = (env.ENQUIRY_ALSO || "").split(",").map((s) => s.trim()).filter((s) => EMAIL_RE.test(s) && s.toLowerCase() !== to.toLowerCase());
  for (const c of copies) { try { await env.EMAIL.send(message(c)); } catch (e) { console.error("enquiry copy failed", e); } }
  return reply({ ok: true });
}

type Piece = { title: string; year?: string; img?: string; url?: string };

// ---------- The message ----------
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const first = (name: string) => name.split(" ")[0];
const article = (w: string) => (/^[aeiou]/i.test(w) ? "an" : "a");
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const replyHref = (f: Fields) => `mailto:${encodeURIComponent(f.email).replace(/%40/g, "@")}?subject=${encodeURIComponent(`Re: your ${lower(f.type)} enquiry`)}`;

function text(f: Fields, piece: Piece | null) {
  return [
    `New commission enquiry`,
    ``,
    `Name: ${f.name}`,
    `Email: ${f.email}`,
    `Commission: ${f.type}`,
    f.deadline && `Deadline: ${f.deadline}`,
    f.refs && `References: ${f.refs}`,
    piece && `Enquired from: ${piece.title} (${piece.url})`,
    ``,
    f.details,
    ``,
    `--`,
    `Sent from the enquiry form on your website. Reply to this email to answer ${first(f.name)} directly.`,
  ].filter((l): l is string => typeof l === "string").join("\n");
}

function html(f: Fields, piece: Piece | null, origin: string, studio: string) {
  const C = { paper: "#eeefeb", mat: "#fbfbf8", ink: "#1b1c20", ink2: "#34363c", muted: "#595c62", line: "#d9dad5", accent: "#c2361d" };
  const display = `'Bricolage Grotesque','Arial Narrow',Arial,Helvetica,sans-serif`;
  const body = `Figtree,'Segoe UI',Helvetica,Arial,sans-serif`;
  const links = (s: string) => esc(s).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:${C.accent};text-decoration:underline;word-break:break-all;">${u}</a>`).replace(/\n/g, "<br>");
  const row = (label: string, value: string) => `
          <tr>
            <td class="lbl" valign="top" style="padding:12px 16px 12px 0;border-top:1px solid ${C.line};width:120px;font:600 12px/1.4 ${body};letter-spacing:.08em;text-transform:uppercase;color:${C.muted};">${label}</td>
            <td valign="top" style="padding:12px 0;border-top:1px solid ${C.line};font:400 16px/1.5 ${body};color:${C.ink};">${value}</td>
          </tr>`;
  const rows = [
    row("Email", `<a href="${replyHref(f)}" style="color:${C.ink};text-decoration:underline;">${esc(f.email)}</a>`),
    row("Commission", esc(f.type)),
    f.deadline ? row("Deadline", esc(f.deadline)) : "",
    f.refs ? row("References", links(f.refs)) : "",
  ].join("");
  const pieceBlock = piece ? `
          <tr><td style="padding:28px 0 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};border-radius:12px;">
              <tr>
                ${piece.img ? `<td width="96" valign="middle" style="padding:14px 0 14px 14px;"><a href="${esc(piece.url!)}"><img src="${esc(piece.img)}?w=192&h=192&fit=crop&auto=format" width="96" height="96" alt="" style="display:block;width:96px;height:96px;border:4px solid #ffffff;border-radius:2px;object-fit:cover;"></a></td>` : ""}
                <td valign="middle" style="padding:14px 18px;">
                  <p style="margin:0 0 4px;font:600 12px/1.4 ${body};letter-spacing:.08em;text-transform:uppercase;color:${C.muted};">They enquired from</p>
                  <p style="margin:0 0 6px;font:700 18px/1.25 ${display};color:${C.ink};">${esc(piece.title)}${piece.year ? `<span style="font-weight:400;color:${C.muted};">, ${esc(piece.year)}</span>` : ""}</p>
                  <a href="${esc(piece.url!)}" style="font:600 14px/1.4 ${body};color:${C.accent};text-decoration:underline;">View the piece</a>
                </td>
              </tr>
            </table>
          </td></tr>` : "";

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(`Commission enquiry from ${f.name}`)}</title>
<style>@media (max-width: 480px) { .card { padding: 28px 20px 26px !important; } .lbl { width: 92px !important; padding-right: 10px !important; } }</style></head>
<body style="margin:0;padding:0;background:${C.paper};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(f.details.slice(0, 140))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};">
  <tr><td align="center" style="padding:32px 16px 40px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
      <tr><td style="padding:0 4px 22px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td valign="middle"><img src="${origin}/signature.png" width="58" height="48" alt="${esc(studio)}" style="display:block;width:58px;height:48px;"></td>
          <td valign="middle" align="right" style="font:600 12px/1.4 ${body};letter-spacing:.08em;text-transform:uppercase;color:${C.muted};">${esc(studio)}</td>
        </tr></table>
      </td></tr>
      <tr><td class="card" style="background:${C.mat};border:1px solid ${C.line};border-radius:4px;padding:36px 32px 34px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="font:700 12px/1.4 ${body};letter-spacing:.12em;text-transform:uppercase;color:${C.accent};padding-bottom:12px;">New commission enquiry</td></tr>
          <tr><td style="font:800 30px/1.08 ${display};letter-spacing:-.01em;color:${C.ink};padding-bottom:24px;">${esc(f.name)} would like ${article(f.type)} ${esc(lower(f.type))}.</td></tr>
          <tr><td style="padding-bottom:30px;">
            <a href="${replyHref(f)}" style="display:inline-block;background:${C.ink};color:#ffffff;font:600 15px/1 ${body};text-decoration:none;padding:15px 24px;border-radius:999px;">Reply to ${esc(first(f.name))} &rarr;</a>
          </td></tr>
          <tr><td>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}
            </table>
          </td></tr>
          <tr><td style="padding:28px 0 10px;font:600 12px/1.4 ${body};letter-spacing:.08em;text-transform:uppercase;color:${C.muted};">About the project</td></tr>
          <tr><td style="border-left:3px solid ${C.accent};padding:4px 0 4px 18px;font:400 16px/1.6 ${body};color:${C.ink2};">${links(f.details)}</td></tr>${pieceBlock}
        </table>
      </td></tr>
      <tr><td style="padding:22px 8px 0;font:400 13px/1.55 ${body};color:${C.muted};text-align:center;">
        Sent from the enquiry form on your website. Pressing Reply in your email app also answers ${esc(first(f.name))} directly.
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

// ---------- MIME ----------
// A plain multipart/alternative message (text and HTML). Header values never contain line breaks, so a visitor
// cannot add headers of their own.
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ");
const utf8b64 = (s: string) => { const b = new TextEncoder().encode(s); let bin = ""; for (const x of b) bin += String.fromCharCode(x); return btoa(bin); };
const word = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${utf8b64(s)}?=`);
const named = (name: string, email: string) => {
  const n = oneLine(name);
  return `${/^[\x20-\x7e]*$/.test(n) ? `"${n.replace(/["\\]/g, "\\$&")}"` : word(n)} <${oneLine(email)}>`;
};
const wrap = (b64: string) => b64.replace(/.{1,76}/g, "$&\r\n");

function mime(m: { from: string; to: string; subject: string; replyTo: { name: string; email: string } }, plain: string, rich: string) {
  const boundary = `b_${crypto.randomUUID()}`;
  const domain = m.from.split("@")[1] || "localhost";
  return [
    `From: ${named("Website enquiries", m.from)}`,
    `To: ${oneLine(m.to)}`,
    `Reply-To: ${named(m.replyTo.name, m.replyTo.email)}`,
    `Subject: ${word(oneLine(m.subject))}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ``,
    `--${boundary}`,
    `Content-Type: text/plain; charset=utf-8`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrap(utf8b64(plain)),
    `--${boundary}`,
    `Content-Type: text/html; charset=utf-8`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrap(utf8b64(rich)),
    `--${boundary}--`,
    ``,
  ].join("\r\n");
}
