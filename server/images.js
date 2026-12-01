// Thumbnails and channel pictures, fetched by the VM and served from this
// site, so browser privacy extensions don't block them as third-party
// images. Only YouTube's image hosts and image files: not a general proxy.

import { SITE_IMAGE_HOST } from './ids.js';

const MAX_BYTES = 3 * 1024 * 1024;
const CACHE_BYTES = 60 * 1024 * 1024;
const cache = new Map(); // url -> { type, body, at }
let cached = 0;

const THUMB_PATH = /^\/(vi|vi_webp)\/[\w-]{11}\/[\w-]{1,40}\.(jpg|webp)$|^\/pl_c\/[\w-]{10,64}\/[\w-]{1,40}\.(jpg|webp)$/;
const STATION_PATH = /^\/s_p\/[\w-]{10,64}\/[\w-]{1,40}\.(jpg|webp)$/; // YouTube Music playlist covers (Explore → Music)
const AVATAR_HOST = /^yt\d?\.(ggpht|googleusercontent)\.com$/;
// The other sites' thumbnails and channel pictures (owner, Nov 30, 2026): Rumble's, Odysee's and
// BitChute's own image servers only (ids.js).

// "/img/vi/<id>/<file>.jpg?<YouTube's own query>" -> i.ytimg.com (also /img/pl_c/<list>/<file>.jpg: podcast covers)
// "/img/s_p/<list>/<file>.jpg?<sqp, rs>" -> i9.ytimg.com (YouTube Music playlist covers)
// "/img/a?u=<encoded yt3.ggpht.com / yt3.googleusercontent.com URL>"
// "/img/r?u=<encoded URL>" (Rumble, Odysee and BitChute thumbnails and channel pictures)
export function upstream(url) {
  if (url.pathname.startsWith('/img/s_p/')) {
    const path = url.pathname.slice(4);
    if (!STATION_PATH.test(path)) return null;
    const q = new URLSearchParams();
    for (const k of ['sqp', 'rs']) if (url.searchParams.get(k)) q.set(k, url.searchParams.get(k));
    return `https://i9.ytimg.com${path}${q.size ? `?${q}` : ''}`;
  }
  if (url.pathname.startsWith('/img/vi') || url.pathname.startsWith('/img/pl_c/')) {
    const path = url.pathname.slice(4);
    if (!THUMB_PATH.test(path)) return null;
    const q = new URLSearchParams();
    for (const k of ['sqp', 'rs']) if (url.searchParams.get(k)) q.set(k, url.searchParams.get(k));
    return `https://i.ytimg.com${path}${q.size ? `?${q}` : ''}`;
  }
  if (url.pathname === '/img/r') {
    try {
      const u = new URL(url.searchParams.get('u') || '');
      if (u.protocol !== 'https:' || !SITE_IMAGE_HOST.test(u.hostname) || u.port || u.username || u.password) return null;
      return u.href;
    } catch { return null; }
  }
  if (url.pathname === '/img/a') {
    try {
      const u = new URL(url.searchParams.get('u') || '');
      if (u.protocol !== 'https:' || !AVATAR_HOST.test(u.hostname) || u.port) return null;
      return u.href;
    } catch { return null; }
  }
  return null;
}

async function fetchImage(target) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(target, { signal: ctrl.signal, redirect: 'error' });
    if (!r.ok) return { status: r.status === 404 ? 404 : 502 };
    const type = r.headers.get('content-type') || '';
    if (!/^image\/(jpeg|png|webp|gif)$/.test(type.split(';')[0])) return { status: 502 };
    const len = Number(r.headers.get('content-length') || 0);
    if (len > MAX_BYTES) return { status: 502 };
    const body = Buffer.from(await r.arrayBuffer());
    if (body.length > MAX_BYTES) return { status: 502 };
    return { status: 200, type: type.split(';')[0], body };
  } catch {
    return { status: 504 };
  } finally { clearTimeout(timer); }
}

// Several requests for the same picture at once (a channel's picture on each of its videos)
// share one fetch. Before, each fetched it and added its size to the total while only one
// copy was kept, so the total drifted up until the cache emptied itself on every new picture
// (bug hunt, Nov 26).
const inFlight = new Map(); // url -> Promise of fetchImage's result

export function remember(target, hit) {
  const old = cache.get(target);
  if (old) { cache.delete(target); cached -= old.body.length; }
  cache.set(target, hit);
  cached += hit.body.length;
  for (const [k, v] of cache) {
    if (cached <= CACHE_BYTES) break;
    cache.delete(k); cached -= v.body.length;
  }
}
export const cacheBytes = () => cached;

export async function serve(req, res, url) {
  const target = upstream(url);
  if (!target) { res.writeHead(404); res.end(); return; }
  let hit = cache.get(target);
  if (hit) { cache.delete(target); cache.set(target, hit); } // keep recently used
  else {
    let pending = inFlight.get(target);
    if (!pending) {
      pending = fetchImage(target).finally(() => inFlight.delete(target));
      inFlight.set(target, pending);
    }
    const got = await pending;
    if (got.status !== 200) {
      res.writeHead(got.status, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    hit = cache.get(target);
    if (!hit) { hit = { type: got.type, body: got.body }; remember(target, hit); }
  }
  res.writeHead(200, { 'Content-Type': hit.type, 'Content-Length': hit.body.length, 'Cache-Control': 'private, max-age=86400' });
  res.end(req.method === 'HEAD' ? undefined : hit.body);
}
