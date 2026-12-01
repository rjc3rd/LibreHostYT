// Rumble channels (owner, Nov 30, 2026): their videos join the Subscriptions feed, sorted by time
// with the YouTube ones, and play on the app's watch page in Rumble's embedded player.
//
// Rumble has no feed made for apps, so the VM reads a channel's own page the way a browser opens
// it: the page carries a data block with the channel's newest videos (title, length, thumbnail,
// upload time, views, Short or live), which is all a card needs. One request per channel check,
// on the same slow schedule as YouTube channels (feed.js). If Rumble changes its page, only the
// Rumble part stops working; the rest of the app carries on.
import { RUMBLE_CHANNEL, RUMBLE_VIDEO } from './ids.js';

const BASE = 'https://rumble.com';
export const LABEL = 'Rumble';
const MAX_PAGE_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 15000;
// A plain browser request: the VM opens the page the way a visitor's browser would.
const HEADERS = {
  'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
  'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9',
};

const err = (status, message) => Object.assign(new Error(message), { status });

// "https://rumble.com/c/Name?e9s=…", "rumble.com/user/Name", "c/Name" → { kind, slug }.
export function parseChannelAddress(input) {
  let s = String(input ?? '').trim();
  if (!s) return null;
  s = s.replace(/^https?:\/\//i, '').replace(/^(www\.)?rumble\.com/i, '');
  const m = /^\/?(c|user)\/([A-Za-z0-9_.-]{1,80})\/?(?:(?:videos|livestreams|about|shorts)\/?)?(?:[?#].*)?$/i.exec(s);
  return m ? { kind: m[1].toLowerCase(), slug: m[2] } : null;
}

export const channelId = (kind, slug) => `rumble:${kind}:${slug}`;
export function channelUrl(id) {
  const m = RUMBLE_CHANNEL.exec(id || '');
  return m ? `${BASE}/${m[1]}/${id.split(':')[2]}` : '';
}

// Rumble's embedded player uses the video's number in base 36, not the code in its address
// (v7j52zk on the page is v7gyq22 in the player), so the player needs no extra request.
export const embedCode = num => (Number.isSafeInteger(num) && num > 0 ? `v${num.toString(36)}` : '');

// Pictures come only from Rumble's own image servers (and through the VM, images.js).
export const RUMBLE_IMAGE = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.rumble\.cloud\//i;
const cleanImage = u => (RUMBLE_IMAGE.test(u || '') ? String(u).slice(0, 600) : '');

function lengthText(sec) {
  sec = Math.round(sec || 0);
  if (!sec) return '';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
}
// 68717 → "68K", like YouTube's short counts on cards.
function viewsText(n) {
  if (!Number.isFinite(n)) return '';
  if (n >= 1e9) return `${+(n / 1e9).toFixed(n < 1e10 ? 1 : 0)}B`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(n < 1e7 ? 1 : 0)}M`;
  if (n >= 1e3) return `${+(n / 1e3).toFixed(n < 1e4 ? 1 : 0)}K`;
  return String(n);
}

// Every object in the page's data blocks that looks like a video.
function videoObjects(html) {
  const out = [];
  const walk = o => {
    if (Array.isArray(o)) { for (const x of o) walk(x); return; }
    if (!o || typeof o !== 'object') return;
    if (typeof o.upload_date === 'string' && typeof o.url === 'string' && typeof o.title === 'string') out.push(o);
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
  };
  const re = /<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) {
    try { walk(JSON.parse(m[1])); } catch { /* one damaged block: the others still count */ }
  }
  return out;
}

// One Rumble video in the same shape as a YouTube one in the feed (normalize.js), plus what the
// Rumble player needs.
export function toVideo(o, chId = '') {
  const page = /^https:\/\/rumble\.com\/(v[a-z0-9]{3,12})-[^/?#]*\.html/.exec(o.url || '');
  const num = Number(o.id);
  if (!page || !embedCode(num)) return null;
  const id = `rumble:${page[1]}`;
  if (!RUMBLE_VIDEO.test(id)) return null;
  const published = Date.parse(o.upload_date) || 0;
  const live = o.live === true || o.livestream_status === 'live';
  const liveAt = Date.parse(o.live_datetime || '') || 0;
  const upcoming = !live && (o.live_placeholder === true || o.livestream_status === 'upcoming' || (liveAt > Date.now() && !o.duration));
  const by = o.by && typeof o.by === 'object' ? o.by : {};
  return {
    id, source: 'rumble', embed: embedCode(num), url: o.url.split('?')[0].slice(0, 400),
    title: String(o.title).slice(0, 300),
    channelId: chId, channelName: String(by.name || by.title || '').slice(0, 120), avatar: '',
    thumb: cleanImage(o.thumb),
    duration: live ? '' : lengthText(o.duration), lengthSeconds: Math.round(Number(o.duration) || 0),
    views: Number.isFinite(o.views) ? viewsText(o.views) : '',
    published: upcoming && liveAt ? liveAt : published, age: '',
    live, upcoming, short: o.is_short === true, members: false,
  };
}

async function getPage(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    let r;
    try { r = await fetch(url, { headers: HEADERS, signal: ctrl.signal, redirect: 'follow' }); }
    catch { throw err(502, 'Rumble did not answer. Your VM may be offline, or Rumble may be having trouble; try again in a few minutes.'); }
    if (r.status === 404 || r.status === 410) throw err(404, 'Rumble has no channel at that address.');
    if (!r.ok) throw err(502, `Rumble answered with an error (${r.status}). Try again in a few minutes.`);
    const len = Number(r.headers.get('content-length') || 0);
    if (len > MAX_PAGE_BYTES) throw err(502, 'Rumble sent a page far larger than a channel page, so it was not read.');
    const text = await r.text();
    if (text.length > MAX_PAGE_BYTES) throw err(502, 'Rumble sent a page far larger than a channel page, so it was not read.');
    return text;
  } catch (e) {
    if (e.status) throw e;
    throw err(502, 'Rumble did not answer in time. Try again in a few minutes.');
  } finally { clearTimeout(timer); }
}

const unescapeHtml = s => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// The channel's details and newest videos from its page. The id's spelling follows Rumble's own
// (rumble.com/c/thinkingaperumble and /c/ThinkingApeRumble are the same channel).
export function parseChannelPage(html, kind, slug) {
  const want = `/${kind}/${slug}`.toLowerCase();
  const all = videoObjects(html);
  const own = all.filter(o => String(o.by?.relative_url || '').toLowerCase() === want);
  const list = own.length ? own : all;
  const by = own[0]?.by || {};
  const realSlug = String(by.relative_url || '').split('/')[2];
  const id = channelId(kind, realSlug && realSlug.toLowerCase() === slug.toLowerCase() ? realSlug : slug);
  const seen = new Set();
  const videos = [];
  for (const o of list) {
    const v = toVideo(o, id);
    if (!v || seen.has(v.id)) continue;
    seen.add(v.id);
    videos.push(v);
  }
  videos.sort((a, b) => b.published - a.published);
  const ogTitle = unescapeHtml((/<meta property="og:title" content="([^"]*)"/.exec(html) || [])[1]);
  const name = String(by.name || by.title || ogTitle || slug).slice(0, 120);
  for (const v of videos) v.channelName = name;
  const banner = cleanImage(unescapeHtml((/class="channel-header--backsplash-img"\s+src="([^"]+)"/.exec(html) || [])[1]));
  return { id, name, avatar: cleanImage(by.thumb), banner, followers: Number.isFinite(by.followers) ? by.followers : null, videos };
}

// A channel's newest videos (the background check and adding a channel).
export async function channel(id) {
  const m = RUMBLE_CHANNEL.exec(id || '');
  if (!m) throw err(400, 'That is not a Rumble channel.');
  const slug = id.split(':')[2];
  const html = await getPage(`${BASE}/${m[1]}/${encodeURIComponent(slug)}`);
  const c = parseChannelPage(html, m[1], slug);
  if (!c.videos.length && !/rumble\.com/i.test(html)) throw err(502, 'Rumble sent a page this app could not read.');
  return c;
}

// Rumble's picks for Home (owner, Nov 30, 2026). Rumble's front page and editor picks refuse the
// VM, and "most viewed today" is nearly all live streams, so Home uses Rumble's most viewed long
// videos of the week: the same list for everyone, not personal. One request, kept a while (main.js).
export const PICKS_URL = `${BASE}/videos?sort=views&date=this-week&duration=long`;
export function parseListing(html) {
  const out = [];
  const seen = new Set();
  for (const m of html.matchAll(/<article class="video-item[^"]*">([\s\S]*?)<\/article>/g)) {
    const a = m[1];
    const href = (/class="video-item--a" href="(\/v[a-z0-9]{3,12}-[^"?#]*\.html)/.exec(a) || [])[1];
    const num = Number((/data-id="(\d{1,15})"/.exec(a) || [])[1]);
    if (!href || !embedCode(num)) continue;
    const id = `rumble:${href.slice(1).split('-')[0]}`;
    if (!RUMBLE_VIDEO.test(id) || seen.has(id)) continue;
    seen.add(id);
    const by = /class="video-item--by-a[^"]*" href="\/(c|user)\/([A-Za-z0-9_.-]{1,80})[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(a);
    const live = /class="video-item--live"/.test(a);
    const length = (/video-item--duration" data-value="([\d:]{1,9})"/.exec(a) || [])[1] || '';
    const secs = length.split(':').reduce((s, x) => s * 60 + Number(x), 0) || 0;
    out.push({
      id, source: 'rumble', embed: embedCode(num), url: `${BASE}${href}`,
      title: unescapeHtml((/video-item--title>([\s\S]*?)<\/h3>/.exec(a) || [])[1] || '').replace(/<[^>]+>/g, '').trim().slice(0, 300),
      channelId: by ? channelId(by[1], by[2]) : '',
      channelName: by ? unescapeHtml(by[3].replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '')).trim().slice(0, 120) : '',
      avatar: '', thumb: cleanImage((/class="video-item--img"\s+src="([^"]+)"/.exec(a) || [])[1]),
      duration: live ? '' : length, lengthSeconds: live ? 0 : secs,
      views: unescapeHtml(((/video-item--views">([\s\S]*?)<\/div>/.exec(a) || [])[1] || '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '')).trim().slice(0, 20),
      published: Date.parse((/datetime=["']?([0-9T:+-]{19,25})/.exec(a) || [])[1] || '') || 0, age: '',
      live, upcoming: false, short: false, members: false,
    });
  }
  return out;
}
export async function picks() { return parseListing(await getPage(PICKS_URL)); }

// A video's description from its own page (owner, Nov 30, 2026), as text runs like YouTube's:
// paragraphs and line breaks as "\n", links as { text, url } (only http and https links).
export function parseDescription(html) {
  const start = html.indexOf('data-js="media_long_description_container"');
  if (start < 0) return [];
  const end = html.indexOf('</div>', start);
  const box = html.slice(start, end > start ? end : start + 200000);
  const paras = [...box.matchAll(/<p\b[^>]*class="[^"]*media-description[^"]*"[^>]*>([\s\S]*?)<\/p>/g)].map(m => m[1]);
  const runs = [];
  const text = s => unescapeHtml(s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
  const push = r => { const last = runs[runs.length - 1]; if (!r.url && last && !last.url) last.text += r.text; else if (r.text) runs.push(r); };
  paras.forEach((p, i) => {
    if (i) push({ text: '\n\n' });
    let at = 0;
    for (const m of p.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      push({ text: text(p.slice(at, m.index)) });
      const url = unescapeHtml(m[1]);
      const label = text(m[2]) || url;
      push(/^https?:\/\//i.test(url) ? { text: label, url: url.slice(0, 2000) } : { text: label });
      at = m.index + m[0].length;
    }
    push({ text: text(p.slice(at)) });
  });
  // Bounded like YouTube's: a description is a few KB at most.
  let left = 10000;
  return runs.filter(r => (left -= r.text.length) > 0);
}

// One request for a video's page, kept an hour (opening the same video again asks nothing),
// at most 50 kept. Several opens at once share the same request.
const pages = new Map();
export const description = v => descriptionAt(v?.url);
async function descriptionAt(url) {
  if (!/^https:\/\/rumble\.com\/v[a-z0-9]{3,12}-[^?#\s]{0,300}\.html$/.test(url || '')) return [];
  const hit = pages.get(url);
  if (hit && Date.now() - hit.at < 3600e3) return hit.runs;
  const p = getPage(url).then(parseDescription).catch(() => null);
  pages.set(url, { at: Date.now(), runs: p });
  const runs = await p;
  if (runs === null) { pages.delete(url); return []; }
  pages.set(url, { at: Date.now(), runs });
  while (pages.size > 50) pages.delete(pages.keys().next().value);
  return runs;
}

// A single video's details when it isn't in the feed any more (an old one opened from History or
// Saved): Rumble's oEmbed answer, which needs the video's full address.
export async function videoInfo(id, old = {}) {
  return { id, source: 'rumble', ...await oembedInfo(old.url), views: '', published: 0 };
}
async function oembedInfo(url) {
  if (!/^https:\/\/rumble\.com\/v[a-z0-9]{3,12}-[^?#\s]{0,300}\.html$/.test(url || '')) throw err(404, 'This Rumble video could not be found.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(`${BASE}/api/Media/oembed.json?url=${encodeURIComponent(url)}`, { headers: { ...HEADERS, accept: 'application/json' }, signal: ctrl.signal });
    if (!r.ok) throw err(404, 'Rumble says this video does not exist any more.');
    const o = await r.json();
    const embed = (/rumble\.com\/embed\/(v[a-z0-9]{3,12})\//.exec(o.html || '') || [])[1];
    if (!embed) throw err(502, 'Rumble did not say how to play this video.');
    const chan = parseChannelAddress(o.author_url || '');
    return {
      embed, url, title: String(o.title || '').slice(0, 300), channelName: String(o.author_name || '').slice(0, 120),
      channelId: chan ? channelId(chan.kind, chan.slug) : '', thumb: cleanImage(o.thumbnail_url),
      lengthSeconds: Math.round(Number(o.duration) || 0),
    };
  } catch (e) {
    if (e.status) throw e;
    throw err(502, 'Rumble did not answer. Try again in a few minutes.');
  } finally { clearTimeout(timer); }
}

// Adding a channel by its address (the Channels page's box).
export async function add(input) {
  const a = parseChannelAddress(input);
  if (!a) throw err(400, 'That is not a Rumble channel address. It looks like rumble.com/c/Name or rumble.com/user/Name.');
  const c = await channel(channelId(a.kind, a.slug));
  if (!c.videos.length) throw err(404, 'That Rumble page has no videos this app can read. Check the address; if the channel is new, try again once it has posted.');
  return c;
}
export const player = v => `${BASE}/embed/${encodeURIComponent(v.embed)}/`;

// A link pasted into the top bar (owner, Dec 1, 2026): a channel opens its page in the app, a video
// its watch page. Returns null for anything that is not a Rumble link. A channel costs one page
// request (it gives the channel's own spelling, so a later Subscribe never makes a second copy);
// a video one oEmbed request.
const VIDEO_LINK = /^(?:https?:\/\/)?(?:www\.)?rumble\.com\/(v[a-z0-9]{3,12})-[^?#\s]{0,300}\.html(?:[?#].*)?$/i;
export async function open(input) {
  const a = parseChannelAddress(input);
  if (a && /rumble\.com/i.test(String(input))) return { kind: 'channel', id: (await channel(channelId(a.kind, a.slug))).id };
  const m = VIDEO_LINK.exec(String(input ?? '').trim());
  if (!m) return null;
  const url = `${BASE}/${String(input).trim().replace(/^(?:https?:\/\/)?(?:www\.)?rumble\.com\//i, '').split(/[?#]/)[0]}`;
  const info = await oembedInfo(url);
  return { kind: 'video', video: { id: `rumble:${m[1].toLowerCase()}`, source: 'rumble', ...info, avatar: '', duration: lengthText(info.lengthSeconds), views: '', published: 0, age: '', live: false, upcoming: false, short: false, members: false } };
}

// A channel's page inside the app (owner, Nov 30, 2026): its details and one page of videos
// (Rumble shows about 24 per page; page 2 and on are older).
export async function channelPage(id, page = 1) {
  const m = RUMBLE_CHANNEL.exec(id || '');
  if (!m) throw err(400, 'That is not a Rumble channel.');
  const slug = id.split(':')[2];
  const html = await getPage(`${BASE}/${m[1]}/${encodeURIComponent(slug)}${page > 1 ? `?page=${page}` : ''}`);
  const c = parseChannelPage(html, m[1], slug);
  return { ...c, id, description: [], followers: c.followers == null ? '' : `${viewsText(c.followers)} followers`,
    url: channelUrl(id), more: html.includes(`?page=${page + 1}`) };
}
