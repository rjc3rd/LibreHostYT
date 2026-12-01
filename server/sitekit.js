// Small shared tools for the other sites' readers (Odysee, BitChute; Rumble keeps its own).
// Every request looks like a plain browser visit, has a time limit and a size limit, and a
// failure carries a message a person can act on.
const TIMEOUT_MS = 15000;
const MAX_BYTES = 4 * 1024 * 1024;
export const HEADERS = {
  'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
  'accept-language': 'en-US,en;q=0.9',
};

export const err = (status, message) => Object.assign(new Error(message), { status });

// JSON from a site's own API (POST with a JSON body, or GET).
export async function getJson(site, url, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    let r;
    try {
      r = await fetch(url, body === undefined ? { headers: { ...HEADERS, accept: 'application/json' }, signal: ctrl.signal }
        : { method: 'POST', headers: { ...HEADERS, accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
    } catch { throw err(502, `${site} did not answer. Your VM may be offline, or ${site} may be having trouble; try again in a few minutes.`); }
    if (r.status === 404) throw err(404, `${site} has nothing at that address.`);
    if (!r.ok) throw err(502, `${site} answered with an error (${r.status}). Try again in a few minutes.`);
    const text = await r.text();
    if (text.length > MAX_BYTES) throw err(502, `${site} sent far more than expected, so it was not read.`);
    try { return JSON.parse(text); } catch { throw err(502, `${site} sent an answer this app could not read.`); }
  } catch (e) {
    if (e.status) throw e;
    throw err(502, `${site} did not answer in time. Try again in a few minutes.`);
  } finally { clearTimeout(timer); }
}

export function lengthText(sec) {
  sec = Math.round(sec || 0);
  if (!sec) return '';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
}
// "1:02:03" → 3723
export const seconds = t => (/^\d{1,3}(:\d{1,2}){0,2}$/.test(String(t || '')) ? String(t).split(':').reduce((s, x) => s * 60 + Number(x), 0) : 0);
// 68717 → "68K", like YouTube's short counts on cards.
export function viewsText(n) {
  n = Number(n);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n >= 1e9) return `${+(n / 1e9).toFixed(n < 1e10 ? 1 : 0)}B`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(n < 1e7 ? 1 : 0)}M`;
  if (n >= 1e3) return `${+(n / 1e3).toFixed(n < 1e4 ? 1 : 0)}K`;
  return String(n);
}
export const unescapeHtml = s => String(s || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// Plain text (or simple HTML) as description runs like YouTube's: text, and http(s) links as
// { text, url }. At most about 10,000 characters.
export function textRuns(input) {
  let s = String(input || '');
  if (/<(p|br|a)\b/i.test(s)) s = unescapeHtml(s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, ''));
  s = s.replace(/\r\n?/g, '\n').slice(0, 10000);
  const runs = [];
  let at = 0;
  for (const m of s.matchAll(/https?:\/\/[^\s<>"')\]]+/g)) {
    if (m.index > at) runs.push({ text: s.slice(at, m.index) });
    const url = m[0].replace(/[.,;:!?]+$/, '');
    runs.push({ text: url, url });
    at = m.index + url.length;
  }
  if (at < s.length) runs.push({ text: s.slice(at) });
  return runs.filter(r => r.text);
}

// A small cache for single answers (descriptions, details), kept an hour, at most 50.
export function smallCache() {
  const map = new Map();
  return async (key, make) => {
    const hit = map.get(key);
    if (hit && Date.now() - hit.at < 3600e3) return hit.value;
    const value = await make();
    map.set(key, { at: Date.now(), value });
    while (map.size > 50) map.delete(map.keys().next().value);
    return value;
  };
}
