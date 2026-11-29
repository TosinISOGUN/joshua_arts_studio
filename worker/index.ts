// Cloudflare Worker in front of the static site. Only /media/* reaches it (see run_worker_first in wrangler.jsonc);
// every other file is served straight from the assets.
// Why: static assets answer a byte-range request with the whole file (200). Safari, above all on iPhone, will
// only play <video> when the server answers ranges with 206 Partial Content, so this adds that for media files.
// The /dashboard API will live here too.
interface Env { ASSETS: { fetch: (req: Request) => Promise<Response> } }

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const range = req.headers.get("range");
    const res = await env.ASSETS.fetch(req);
    if (res.status !== 200) return res;
    const headers = new Headers(res.headers);
    headers.set("Accept-Ranges", "bytes");
    const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || req.method !== "GET") return new Response(res.body, { status: 200, headers });

    const body = await res.arrayBuffer();
    const size = body.byteLength;
    let start = m[1] === "" ? Math.max(0, size - Number(m[2])) : Number(m[1]);
    let end = m[1] !== "" && m[2] !== "" ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || start > end) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(body.slice(start, end + 1), { status: 206, headers });
  },
};
