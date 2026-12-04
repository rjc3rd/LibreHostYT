// HTTP server: static pages from public/ and a small JSON API under /api/.
// Listens on 127.0.0.1 only; nginx in front adds HTTPS. No login, so it serves
// only visitors from private networks (netguard.js) and nginx limits it further.
import http from 'node:http';
import { X509Certificate, createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';
import * as youtube from './youtube.js';
import * as library from './library.js';
import * as settings from './settings.js';
import * as backup from './backup.js';
import * as feed from './feed.js';
import * as channels from './channels.js';
import * as images from './images.js';
import * as starter from './starter.js';
import * as importer from './importer.js';
import * as netguard from './netguard.js';
import * as updates from './updates.js';
import * as ytdlp from './ytdlp.js';
import { SITES, reader, siteOn, byAddress } from './sites.js';
import { isChannel, isVideo, isOther, siteOf } from './ids.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const HLS_JS = path.join(ROOT, 'node_modules', 'hls.js', 'dist', 'hls.min.js');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
// Fingerprint of this install's code (page files, server files, package.json). An open page
// compares it with the one it started with and offers a reload when it changed; a restart
// with the same code keeps the same fingerprint. The version number alone can't tell.
const BUILD = (() => {
  const hash = createHash('sha256');
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else if (e.isFile()) hash.update(path.relative(ROOT, f)).update(fs.readFileSync(f));
    }
  };
  try { walk(PUBLIC); walk(path.join(ROOT, 'server')); hash.update(fs.readFileSync(path.join(ROOT, 'package.json'))); } catch { /* still a fingerprint */ }
  return hash.digest('hex').slice(0, 16);
})();
// The install's local certificate authority (public part only) and the names the site
// certificate covers, written by the installer (installer/librehost-yt-cert.sh).
// Without them (e.g. a laptop test run) the app shows no HTTPS bar.
const CA_FILE = process.env.LIBREHOST_YT_CA || '/etc/librehost-yt/ca.crt';
const CERT_NAMES = process.env.LIBREHOST_YT_CERT_NAMES || '/etc/librehost-yt/cert-names.txt';
// A second HTTPS port with a certificate of its own: it loads only in a browser that added
// the local authority (a click-through covers just the main certificate). See install.sh.
const CHECK_PORT = Number(process.env.LIBREHOST_YT_CHECK_PORT || 8443);

// The names on the certificate (they include any --name), read at most once a minute: the
// name check runs on every request.
let namesCache = { at: 0, list: [] };
function knownNames() {
  if (Date.now() - namesCache.at > 60000) {
    let list = [];
    try { list = fs.readFileSync(CERT_NAMES, 'utf8').split('\n').map(x => x.trim().toLowerCase()).filter(Boolean).slice(0, 50); } catch { /* none */ }
    namesCache = { at: Date.now(), list };
  }
  return namesCache.list;
}

function httpsInfo() {
  try {
    const ca = new X509Certificate(fs.readFileSync(CA_FILE));
    let names = [];
    try { names = fs.readFileSync(CERT_NAMES, 'utf8').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 50); } catch { /* shown without them */ }
    // The name as browsers show it (Node writes a comma in it as "\,").
    const caName = ((/CN=([^\n]+)/.exec(ca.subject) || [])[1] || 'LibreHost YT Local Certificate Authority').replace(/\\(.)/g, '$1');
    // The site certificate renews itself 30 days before it ends (installer/librehost-yt-cert.sh).
    let renewsAt = 0, caRenewedAt = '';
    try { renewsAt = Date.parse(new X509Certificate(fs.readFileSync(path.join(path.dirname(CA_FILE), 'site.crt'))).validTo) - 30 * 86400000; } catch { /* shown without it */ }
    try { caRenewedAt = fs.readFileSync(path.join(path.dirname(CA_FILE), 'ca-renewed.txt'), 'utf8').trim().slice(0, 10); } catch { /* never renewed */ }
    return { available: true, names, fingerprint: ca.fingerprint256, caName, checkPort: CHECK_PORT, renewsAt: renewsAt || 0, caRenewedAt: /^\d{4}-\d{2}-\d{2}$/.test(caRenewedAt) ? caRenewedAt : '' };
  } catch { return { available: false, names: [] }; }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2' };

// connect-src also names this host's check port, so the page can see whether this browser
// added the local authority.
const csp = host => [
  "default-src 'self'",
  "img-src 'self' data: https://i.ytimg.com https://*.ggpht.com https://*.googleusercontent.com",
  "script-src 'self' https://www.youtube.com https://s.ytimg.com",
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://rumble.com https://odysee.com https://www.bitchute.com",
  "style-src 'self'",
  // The fallback player (yt-dlp) plays through a blob: address the browser makes itself.
  "media-src 'self' blob:",
  `connect-src 'self'${host ? ` https://${host}:${CHECK_PORT}` : ''}`,
  "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

// A host name or IP fit to put in a header (no port, nothing odd).
const safeHost = h => { const x = String(h || '').replace(/:\d+$/, '').toLowerCase(); return /^(\[[0-9a-f:.]+\]|[a-z0-9.-]{1,253})$/.test(x) ? x : ''; };

const ID = /^UC[\w-]{22}$/;
const VID = /^[\w-]{11}$/;

function httpError(status, message) { return Object.assign(new Error(message), { status }); }

// ---- shared filters for YouTube-provided lists (Home, Up Next, search) ----
function filterList(items, { keepWatched = true, keepLive = false, keepUpcoming = false } = {}) {
  const s = settings.get();
  const blocked = new Set(library.blocked().map(b => b.id));
  const words = s.blockedWords.map(w => w.toLowerCase());
  const hist = library.history();
  return items.filter(v => {
    if (v.channelId && blocked.has(v.channelId)) return false;
    if (!s.showLive && v.live && !keepLive) return false;
    if (!s.showUpcoming && v.upcoming && !keepUpcoming) return false;
    if (!s.showMembersOnly && v.members) return false;
    if (!s.showShorts && v.short) return false;
    if (words.length && words.some(w => (v.title || '').toLowerCase().includes(w))) return false;
    if (!keepWatched && hist[v.id] && s.watched === 'hide') return false;
    return true;
  }).map(v => { const h = hist[v.id]; return h ? { ...v, watched: true, progress: h.progress } : v; });
}

// Lists opened on purpose (channel pages, their tabs, playlists): little else is filtered out.
// Members-only videos follow their switch, since they can't be played, and blocked words hide
// videos here too, because a blocked word means everywhere (owner, Dec 3, 2026).
function markWatched(items) {
  const s = settings.get();
  const hist = library.history();
  const words = s.blockedWords.map(w => w.toLowerCase());
  return items.filter(v => (s.showMembersOnly || !v.members) && !(words.length && words.some(w => (v.title || '').toLowerCase().includes(w))))
    .map(v => (hist[v.id] ? { ...v, watched: true, progress: hist[v.id].progress } : v));
}

// ---- Home: YouTube's own picks, or a mix of Up Next lists as a fallback ----
let homeCache = { at: 0, items: [], source: '' };
// Each other site's picks for Home: { at, items } per site.
const sitePicks = new Map();
// Other sites' channel pages: '<id>|<page>' -> { at, page }, at most 100.
const siteChannels = new Map();
// Videos opened from a link pasted into the top bar (owner, Dec 1, 2026), so their watch page finds
// them without asking the site again; the 50 most recent are kept.
const pastedVideos = new Map();
const pickedVideo = id => sitePicks.get(siteOf(id))?.items.find(x => x.id === id);

// Home's and Explore's Refresh buttons ask the VM, and the VM asks YouTube at most once every 5
// minutes; clicks in between quietly get what it already has (owner, Nov 28, 2026: no message,
// the page reloads the same way either way).
const FORCE_MIN_MS = 5 * 60 * 1000;
// Explore pages change slowly; one fetch per topic and region every 15 minutes at most.
const exploreCache = new Map();
async function explore(topic, force) {
  const key = `${topic}:${settings.get().region}`;
  const hit = exploreCache.get(key);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && (age < FORCE_MIN_MS || (!force && age < 15 * 60 * 1000))) return hit;
  const r = { at: Date.now(), sections: await youtube.explore(topic) };
  exploreCache.set(key, r);
  return r;
}

function rememberRelated(id, items) {
  const rel = store.load('related', {});
  rel[id] = { at: Date.now(), items: items.slice(0, 20) };
  const keys = Object.keys(rel).sort((a, b) => rel[b].at - rel[a].at);
  for (const k of keys.slice(40)) delete rel[k];
  store.saveSoon('related', rel, 60000);
}

function homeFallback() {
  const visitor = store.load('visitor', {});
  const since = visitor.createdAt || 0;
  const rel = store.load('related', {});
  const recent = Object.entries(rel).filter(([, r]) => r.at >= since).sort((a, b) => b[1].at - a[1].at).slice(0, 8);
  const lists = recent.map(([, r]) => r.items);
  const out = []; const seen = new Set(recent.map(([id]) => id));
  for (let i = 0; i < 20; i++) {
    for (const l of lists) { const v = l[i]; if (v && !seen.has(v.id)) { seen.add(v.id); out.push(v); } }
  }
  return out;
}

async function home(force) {
  const age = Date.now() - homeCache.at;
  if (homeCache.at && age < FORCE_MIN_MS) return homeCache;   // also when Home is empty
  if (!force && homeCache.items.length && age < 10 * 60 * 1000) return homeCache;
  let items = [], source = 'youtube';
  try { items = await youtube.homeFeed(); } catch (err) { console.error(`home: ${err.message}`); }
  if (!items.length) { items = homeFallback(); source = items.length ? 'mix' : 'empty'; }
  homeCache = { at: Date.now(), items, source };
  return homeCache;
}

// ---- API ----

// "More videos" on a channel page, from the channel's stored list first (0.7.0): only once the
// stored videos run out does the VM ask YouTube, using the bookmark it saved with the list, and
// it keeps the new batch. If YouTube no longer accepts that bookmark, the VM starts again from
// the channel's newest batch and pages past what it already has, gently (a pause between
// requests, at most 40), and keeps the new bookmark. That happens only on a click, and rarely.
async function olderVideos(h) {
  const m = /^stored:(UC[\w-]{22}):(\d{1,5})$/.exec(h);
  if (!m) throw httpError(400, 'That list has expired. Reload the page to see it again.');
  const [, id] = m, have = Number(m[2]);
  let rec = channels.get(id);
  const next = n => (n < (rec?.videos.length || 0) || (rec && !rec.end && rec.token) ? `stored:${id}:${n}` : null);
  if (rec && have < rec.videos.length) {
    const videos = rec.videos.slice(have, have + 30);
    return { videos, playlists: [], posts: [], more: next(have + videos.length) };
  }
  if (!rec || rec.end) return { videos: [], playlists: [], posts: [], more: null };
  let batch = null;
  if (rec.token) {
    try { batch = await youtube.channelVideosAfter(rec.token); }
    catch (err) { console.error(`channel ${id}: saved bookmark refused (${err.message}); paging again`); channels.dropToken(id); }
  }
  if (!batch) {
    // Page past the stored videos from the newest batch, one request at a time.
    const known = new Set(rec.videos.map(v => v.id));
    let page = await youtube.channelVideos(id);
    let token = page.nextToken;
    for (let i = 0; i < 40 && token; i++) {
      await new Promise(r => setTimeout(r, 1500));
      const b = await youtube.channelVideosAfter(token);
      if (b.videos.some(v => !known.has(v.id))) { batch = b; break; }
      token = b.token;
      if (!token) batch = { videos: [], token: '' };
    }
    if (!batch) batch = { videos: [], token: '' };
  }
  let added = channels.addOlder(id, batch.videos.map(v => ({ ...v, channelId: id })), batch.token);
  // A batch of videos the VM already had: carry on to the next one (at most 3), so a click
  // always shows something new when the channel has more.
  for (let i = 0; i < 3 && !added.length && batch.token; i++) {
    batch = await youtube.channelVideosAfter(batch.token);
    added = channels.addOlder(id, batch.videos.map(v => ({ ...v, channelId: id })), batch.token);
  }
  rec = channels.get(id);
  return { videos: added, playlists: [], posts: [], more: next(have + added.length) };
}

// The VM's own time zone, which its nightly jobs follow (updates ~3 a.m., restarts 4 a.m.). Read
// fresh from /etc/localtime each time, so a change with timedatectl shows without a restart; the
// app shows every time in this zone, never the browser's (owner, Nov 28: privacy).
function machineZone() {
  let z = '';
  try { z = (fs.readlinkSync(process.env.LIBREHOST_YT_LOCALTIME || '/etc/localtime').split('zoneinfo/')[1] || '').replace(/^posix\//, ''); } catch { /* no link */ }
  if (!z) try { z = fs.readFileSync('/etc/timezone', 'utf8').trim(); } catch { /* none */ }
  if (z === 'Etc/UTC' || z === 'Etc/Universal' || z === 'Universal' || z === 'Zulu') z = 'UTC';
  try { new Intl.DateTimeFormat('en-US', { timeZone: z || 'x' }); return z; } catch { return 'UTC'; }
}

async function api(req, url, body) {
  const p = url.pathname.replace(/^\/api/, '');
  const q = url.searchParams;
  const m = req.method;
  let match;

  if (m === 'GET' && p === '/build') return { version: VERSION, build: BUILD }; // tiny: open pages ask now and then
  if (m === 'GET' && p === '/state') {
    return { version: VERSION, build: BUILD, timeZone: machineZone(), settings: settings.get(), fresh: settings.isFresh(), subscriptions: library.subscriptions(), groups: library.groups(),
      blocked: library.blocked(), feed: feed.status(), savedIds: library.saved().map(s => s.id), quick: library.quick(),
      starter: starter.stillSubscribed().length, https: httpsInfo(), damaged: store.damaged, updates: updates.info() };
  }
  if (m === 'GET' && p === '/updates') return updates.info();
  if (m === 'POST' && p === '/updates/check') return updates.ask('check');
  if (m === 'POST' && p === '/updates/install') return updates.ask('install', String(body.version || ''));
  if (m === 'GET' && p === '/resolve-channel') {
    // "@name", "c/name" or "user/name", as in youtube.com addresses.
    const r = /^(@|c\/|user\/)([\p{L}\p{N}._\-·]{1,100})$/u.exec(q.get('path') || '');
    if (!r) throw httpError(400, 'That is not a YouTube channel address.');
    const id = await youtube.resolveChannel(r[1] === '@' ? '@' : r[1].slice(0, -1), r[2]);
    if (!id) throw httpError(404, `YouTube has no channel at youtube.com/${r[1]}${r[2]}.`);
    return { id };
  }
  if (m === 'GET' && p === '/feed') return { items: feed.build(), status: feed.status() };
  if (m === 'POST' && p === '/feed/refresh') return feed.refreshAll();
  if (m === 'GET' && p === '/feed/status') return feed.status();

  if (m === 'GET' && p === '/home') {
    const h = await home(q.get('force') === '1');
    return { items: filterList(h.items, { keepWatched: false }), source: h.source, at: h.at };
  }
  if (m === 'GET' && (match = /^\/explore\/(news|sports|live|music)$/.exec(p))) {
    // Explore's Live tab exists to show live streams, so the live and upcoming switches
    // don't empty it (the other tabs follow them); blocked channels, words, Shorts and
    // members-only always apply.
    const live = match[1] === 'live';
    const r = await explore(match[1], q.get('force') === '1');
    const sections = r.sections.map(x => ({ ...x, videos: filterList(x.videos, { keepLive: live, keepUpcoming: live }) }))
      .filter(x => x.videos.length || x.playlists.length);
    return { sections, at: r.at };
  }
  // The other sites' picks for Home (owner, Nov 30, 2026): asked at most every 15 minutes, and
  // Refresh asks again only after 5 (like YouTube's Home); a failure shows as an empty part.
  if (m === 'GET' && (match = /^\/site\/picks\/(rumble|odysee|bitchute)$/.exec(p))) {
    const site = match[1];
    if (!siteOn(site)) return { items: [], at: 0 };
    const hit = sitePicks.get(site) || { at: 0, items: [] };
    const age = Date.now() - hit.at;
    if (!hit.at || age > 15 * 60 * 1000 || (q.get('force') === '1' && age > FORCE_MIN_MS)) sitePicks.set(site, { at: Date.now(), items: await SITES[site].picks() });
    const got = sitePicks.get(site);
    const subs = new Map(library.subscriptions().map(s => [s.id, s]));
    return { items: filterList(got.items, { keepWatched: false }).map(v => ({ ...v, avatar: subs.get(v.channelId)?.avatar || v.avatar || '' })), at: got.at };
  }
  if (m === 'POST' && p === '/home/reset') {
    await youtube.resetVisitor();
    homeCache = { at: 0, items: [], source: '' };
    return { ok: true };
  }

  if (m === 'GET' && (match = /^\/watch\/([\w-]{11})$/.exec(p))) {
    const w = await youtube.watch(match[1]);
    rememberRelated(w.id, w.related);
    if (w.channelId) library.updateChannelInfo(w.channelId, { name: w.channelName, avatar: w.avatar });
    const h = library.history()[w.id];
    return { ...w, related: filterList(w.related), progress: h?.progress || 0, watched: !!h };
  }
  if (m === 'GET' && (match = /^\/comments\/([\w-]{11})$/.exec(p))) return youtube.comments(match[1], q.get('sort') === 'new' ? 'new' : 'top');
  if (m === 'GET' && p === '/comments-more') return youtube.commentsMore(q.get('h') || '');
  if (m === 'GET' && p === '/replies') return youtube.replies(q.get('h') || '');

  if (m === 'GET' && p === '/search') {
    const term = (q.get('q') || '').trim().slice(0, 200);
    if (!term) return { items: [], more: null };
    if (settings.get().rememberSearches) library.rememberSearch(term);
    const r = await youtube.search(term);
    return { items: filterList(r.items), more: r.more };
  }
  if (m === 'GET' && p === '/suggest') {
    const term = (q.get('q') || '').trim().slice(0, 100);
    if (!term || !settings.get().searchSuggestions) return { items: [] };
    try { return { items: await youtube.suggest(term) }; } catch { return { items: [] }; } // optional: fail quietly
  }
  if (m === 'GET' && p === '/searches') return { items: settings.get().rememberSearches ? library.searches().slice(0, 10) : [] };
  if (m === 'POST' && p === '/searches/remove') return { items: library.forgetSearch(String(body.q || '')).slice(0, 10) };
  if (m === 'POST' && p === '/searches/clear') return { items: library.clearSearches() };
  if (m === 'GET' && p === '/search-more') { const r = await youtube.searchMore(q.get('h') || ''); return { items: filterList(r.items), more: r.more }; }

  if (m === 'GET' && (match = /^\/channel\/(UC[\w-]{22})$/.exec(p))) {
    // The channel's stored list (0.7.0): opened again within 15 minutes, the page needs no request
    // at all; otherwise one request gets the newest batch and the channel's details, and the newest
    // videos join the stored list (and the feed, for a subscribed channel).
    const id = match[1];
    let rec = channels.get(id);
    let c;
    if (channels.infoFresh(rec)) c = { ...rec.info, videos: [], more: null };
    else {
      c = await youtube.channelPage(id);
      library.updateChannelInfo(c.id, { name: c.name, avatar: c.avatar });
      c.videos.nextToken = c.nextToken;
      try { if (!feed.fromChannelPage(c.id, c.videos)) channels.topUp(c.id, c.videos, { name: c.name, token: c.nextToken }); } catch (err) { console.error(`channel page store: ${err.message}`); }
      const { videos: _v, more: _m, nextToken: _t, ...info } = c;
      channels.setInfo(c.id, info);
      rec = channels.get(c.id);
    }
    channels.touch(c.id || id);
    const list = rec?.videos?.length ? rec.videos : c.videos;
    const shown = list.slice(0, 30);
    const more = list.length > 30 || (rec && !rec.end && rec.token) ? `stored:${c.id || id}:${shown.length}` : (rec?.end ? null : c.more);
    return { ...c, more, videos: markWatched(shown.map(v => ({ ...v, channelId: c.id, channelName: c.name }))) };
  }
  if (m === 'GET' && p === '/playlist') {
    const list = q.get('list') || '';
    if (!/^[\w-]{10,64}$/.test(list)) throw httpError(400, 'That is not a valid playlist ID.');
    // Opened on purpose, like a channel page: watched ones are marked (see markWatched).
    const r = await youtube.playlist(list);
    return { ...r, videos: markWatched(r.videos.map(v => ({ ...v, channelId: v.channelId || r.channelId, channelName: v.channelName || r.channelName }))) };
  }
  if (m === 'GET' && p === '/playlist-more') { const r = await youtube.playlistMore(q.get('h') || ''); return { ...r, videos: markWatched(r.videos) }; }
  if (m === 'GET' && p === '/channel-tab') {
    const id = q.get('id') || '';
    if (!ID.test(id)) throw httpError(400, 'That is not a valid channel ID.');
    const r = await youtube.channelTab(id, q.get('tab') || '', q.get('from') || '');
    if (r.playlists || r.posts) return r;
    if (r.channels) {
      const blocked = new Set(library.blocked().map(b => b.id));
      return { channels: r.channels.filter(x => !blocked.has(x.id)) };
    }
    return { ...r, videos: markWatched(r.videos) };
  }
  if (m === 'GET' && p === '/channel-sorted') {
    const id = q.get('id') || '';
    if (!ID.test(id)) throw httpError(400, 'That is not a valid channel ID.');
    const rec = q.get('sort') === 'latest' ? channels.get(id) : null;
    const r = rec?.videos?.length
      ? { videos: rec.videos.slice(0, 30), more: rec.videos.length > 30 || (!rec.end && rec.token) ? `stored:${id}:${Math.min(30, rec.videos.length)}` : null }
      : await youtube.channelSorted(id, q.get('sort') || '', q.get('from') || '');
    return { ...r, videos: markWatched(r.videos) };
  }
  if (m === 'GET' && p === '/channel-more') {
    const h = q.get('h') || '';
    const r = h.startsWith('stored:') ? await olderVideos(h) : await youtube.channelMore(h);
    return { ...r, videos: markWatched(r.videos) };
  }

  // Busyness levels (0.7.0): what the Channels page shows, and pinning a level by hand.
  if (m === 'GET' && p === '/levels') {
    return { levels: feed.LEVELS.map(({ key, name, every }) => ({ key, name, every })),
      items: Object.fromEntries(library.subscriptions().map(s => [s.id, feed.levelOf(s.id)])) };
  }
  if (m === 'POST' && p === '/levels/pin') {
    // One channel ({ id }) or several ({ ids }, from the Channels page's selection).
    const ids = Array.isArray(body.ids) ? body.ids.slice(0, 5000) : [body.id];
    if (!ids.length || !ids.every(x => isChannel(x || ''))) throw httpError(400, 'That is not a valid channel ID.');
    if (body.level && !feed.LEVELS.some(l => l.key === body.level)) throw httpError(400, 'That level does not exist.');
    const out = feed.pinLevels(ids, body.level || '');
    return Array.isArray(body.ids) ? { items: out } : out[body.id];
  }
  // Several at once from the Channels page; their videos are kept 30 days like any unsubscribe,
  // so Undo (subscribe-many) brings everything back without asking YouTube.
  if (m === 'POST' && p === '/unsubscribe-many') {
    const ids = Array.isArray(body.ids) ? body.ids.filter(x => isChannel(x || '')).slice(0, 5000) : [];
    const had = new Map(library.subscriptions().map(x => [x.id, x.groups || []]));
    const list = library.unsubscribeMany(ids);
    for (const id of ids) feed.forget(id, had.get(id));
    return { subscriptions: list };
  }
  if (m === 'POST' && p === '/subscribe-many') {
    const chans = Array.isArray(body.channels) ? body.channels.slice(0, 5000) : [];
    return { subscriptions: library.subscribeMany(chans) };
  }
  if (m === 'POST' && p === '/subscribe') {
    if (!isChannel(body.id)) throw httpError(400, 'That is not a valid channel ID.');
    // A brand-new channel arrives in no group (owner, Nov 26); one unsubscribed in the last 30
    // days gets its groups back with its videos (owner, Nov 28).
    const back = body.groups?.length ? body.groups : feed.goneGroups(body.id);
    const list = library.subscribe({ ...body, groups: back });
    feed.checkChannel(body.id).catch(() => {});
    return { subscriptions: list };
  }
  // Rumble, Odysee and BitChute (owner, Nov 30, 2026): add a channel by its address. The site is
  // known from the address; the VM reads the channel once, which checks that it exists and brings
  // its newest videos into the feed in the same step.
  if (m === 'POST' && p === '/sites/add') {
    const site = byAddress(body.address);
    if (!site) throw httpError(400, 'That is not a channel address from Rumble, Odysee or BitChute. Copy it from the channel’s page; it looks like rumble.com/c/Name, odysee.com/@Name or bitchute.com/channel/Name.');
    const label = SITES[site].LABEL;
    if (!siteOn(site)) throw httpError(400, `${label} is switched off. Turn it on in Settings → Search and sites first.`);
    const c = await SITES[site].add(body.address);
    const known = library.subscriptions().find(s => s.id.toLowerCase() === c.id.toLowerCase());
    if (known) { feed.fromSite(known.id, c.videos); return { subscriptions: library.subscriptions(), channel: { id: known.id, name: known.name }, already: true }; }
    const list = library.subscribe({ id: c.id, name: c.name, avatar: c.avatar, groups: feed.goneGroups(c.id) });
    feed.fromSite(c.id, c.videos);
    return { subscriptions: list, channel: { id: c.id, name: c.name, site: label } };
  }
  // A Rumble, Odysee or BitChute link pasted into the top bar (owner, Dec 1, 2026): the page to open
  // for it, a channel's page in the app or a video's watch page. Nothing is subscribed.
  if (m === 'GET' && p === '/site/open') {
    const link = String(q.get('url') || '').trim().slice(0, 1000);
    for (const [key, mod] of Object.entries(SITES)) {
      if (!new RegExp(`^(https?://)?([a-z]+\\.)?${key}\\.com/`, 'i').test(link)) continue;
      if (!siteOn(key)) throw httpError(400, `${mod.LABEL} is switched off in Settings → Search and sites, so its links don’t open here.`);
      const r = await mod.open(link);
      if (!r) throw httpError(400, `That ${mod.LABEL} link isn’t a channel or a video, so the app can’t open it.`);
      if (r.kind === 'channel') {
        const known = library.subscriptions().find(x => x.id.toLowerCase() === r.id.toLowerCase());
        return { path: `/site-channel?id=${encodeURIComponent(known?.id || r.id)}` };
      }
      pastedVideos.delete(r.video.id); pastedVideos.set(r.video.id, r.video);
      while (pastedVideos.size > 50) pastedVideos.delete(pastedVideos.keys().next().value);
      return { path: `/watch?v=${encodeURIComponent(r.video.id)}` };
    }
    throw httpError(400, 'That link isn’t from YouTube, Rumble, Odysee or BitChute, so the app can’t open it.');
  }
  // Another site's channel page inside the app (owner, Nov 30, 2026): its details and one page of
  // videos, kept 15 minutes. Opening a followed channel's first page also brings its newest videos
  // into the feed, with no extra request.
  if (m === 'GET' && p === '/site/channel') {
    const id = q.get('id') || '';
    if (!isChannel(id) || !isOther(id)) throw httpError(400, 'That is not a valid channel ID.');
    const mod = reader(id);
    if (!siteOn(siteOf(id))) throw httpError(400, `${mod.LABEL} is switched off. Turn it on in Settings → Search and sites to open its channels here.`);
    const page = Math.min(500, Math.max(1, parseInt(q.get('page'), 10) || 1));
    const key = `${id}|${page}`;
    let c = siteChannels.get(key);
    if (!c || Date.now() - c.at > 15 * 60 * 1000) {
      c = { at: Date.now(), page: await mod.channelPage(id, page) };
      siteChannels.set(key, c);
      while (siteChannels.size > 100) siteChannels.delete(siteChannels.keys().next().value);
      if (page === 1 && library.subscriptions().some(s => s.id === id)) {
        try { feed.fromSite(id, c.page.videos); library.updateChannelInfo(id, { name: c.page.name, avatar: c.page.avatar }); } catch (err) { console.error(`site channel: ${err.message}`); }
      }
    }
    return { ...c.page, site: siteOf(id), siteLabel: mod.LABEL, page,
      videos: markWatched(c.page.videos.map(v => ({ ...v, channelId: id, channelName: c.page.name }))) };
  }
  // A video from another site for the watch page: from the feed or Home's picks (no request), else
  // from History or Saved with one request to the site. The description costs one request (kept an
  // hour); if the site doesn't answer, only the description is missing.
  if (m === 'GET' && p === '/site/watch') {
    const id = q.get('id') || '';
    if (!isVideo(id) || !isOther(id)) throw httpError(400, 'That is not a valid video ID.');
    const mod = reader(id);
    let v = feed.findVideo(id) || pickedVideo(id) || pastedVideos.get(id) || library.quick().find(x => x.id === id && x.embed) || [...siteChannels.values()].map(c => c.page.videos.find(x => x.id === id)).find(Boolean);
    const h = library.history()[id];
    const s = library.saved().find(x => x.id === id);
    if (!v?.embed) {
      const old = h || s;
      if (!old) throw httpError(404, `This ${mod.LABEL} video is no longer in your feed, and the app has nothing saved about it. Open it on ${mod.LABEL} instead.`);
      const info = await mod.videoInfo(id, old);
      v = { ...info, id, channelName: info.channelName || old.channelName, channelId: info.channelId || old.channelId || '' };
    }
    const sub = library.subscriptions().find(x => x.id === v.channelId);
    const description = settings.get().showDescription ? await mod.description(v) : [];
    const related = settings.get().showUpNext ? filterList(feed.siteUpNext(id, v.channelId)).slice(0, 20) : [];
    return { ...v, site: siteOf(id), siteLabel: mod.LABEL, player: mod.player(v), channelName: sub?.name || v.channelName, avatar: sub?.avatar || v.avatar || '',
      channelUrl: mod.channelUrl(v.channelId), progress: h?.progress || 0, watched: !!h, description, related };
  }
  if (m === 'POST' && p === '/unsubscribe') {
    const had = library.subscriptions().find(x => x.id === body.id)?.groups || [];
    const list = library.unsubscribe(body.id);
    feed.forget(body.id, had);
    return { subscriptions: list };
  }

  // Groups
  if (m === 'POST' && p === '/groups/add') { const group = library.addGroup(body.name); return { group, groups: library.groups() }; }
  if (m === 'POST' && p === '/groups/rename') return { groups: library.renameGroup(String(body.id || ''), body.name) };
  if (m === 'POST' && p === '/groups/delete') {
    const removed = library.deleteGroup(String(body.id || ''));
    settings.forgetGroup(removed.group.id);
    return { removed, groups: library.groups(), subscriptions: library.subscriptions(), settings: settings.get() };
  }
  if (m === 'POST' && p === '/groups/undelete') { library.undeleteGroup(body); return { groups: library.groups(), subscriptions: library.subscriptions() }; }
  // body.order: 'unassigned' and group ids in the new order (Unassigned's place is a setting).
  if (m === 'POST' && p === '/groups/order') {
    const order = Array.isArray(body.order) ? body.order.filter(x => typeof x === 'string') : [];
    const list = library.orderGroups(order.filter(x => x !== 'unassigned'));
    const at = order.indexOf('unassigned');
    const st = at < 0 ? settings.get() : settings.update({ groupsUnassignedAt: at >= list.length ? -1 : at });
    return { groups: list, settings: st };
  }
  if (m === 'POST' && p === '/groups/assign') return { subscriptions: library.assignGroups(body.channels, String(body.mode || ''), body.groups) };
  if (m === 'POST' && p === '/block') {
    // Blocking a followed channel (owner, Dec 3, 2026) means being done with it: it is unsubscribed
    // too, and its groups are not remembered, so following it again later starts it unassigned.
    // Its stored videos stay for the usual 30 days. The groups go back to the page for Undo.
    const sub = body.unsubscribe ? library.subscriptions().find(x => x.id === body.id) : null;
    if (sub) { library.unsubscribe(sub.id); feed.forget(sub.id, []); }
    return { blocked: library.block(body), subscriptions: library.subscriptions(), groups: sub?.groups || [] };
  }
  if (m === 'POST' && p === '/unblock') return { blocked: library.unblock(body.id) };

  if (m === 'POST' && p === '/progress') {
    if (!isVideo(body.id)) throw httpError(400, 'That is not a valid video ID.');
    return { entry: library.recordProgress(body, settings.get().rememberHistory) };
  }
  if (m === 'POST' && p === '/watched') { library.setWatched(body.id, !!body.watched, body); return { ok: true }; }
  if (m === 'GET' && p === '/history') {
    const list = Object.values(library.history()).sort((a, b) => b.watchedAt - a.watchedAt);
    return { items: list.map(h => ({ ...h, thumb: isOther(h.id) ? h.thumb || '' : `https://i.ytimg.com/vi/${h.id}/mqdefault.jpg` })) };
  }
  if (m === 'POST' && p === '/history/forget') { library.forget(body.id); return { ok: true }; }
  if (m === 'POST' && p === '/history/forget-many') return { removed: library.forgetMany(body.ids) };
  if (m === 'POST' && p === '/history/clear') { library.clearHistory(); return { ok: true }; }

  if (m === 'GET' && p === '/saved') return { items: library.saved() };
  if (m === 'POST' && p === '/saved/toggle') return library.toggleSaved(body);
  if (m === 'POST' && p === '/quick/add') return { quick: library.quickAdd(body) };
  if (m === 'POST' && p === '/quick/remove') return { quick: library.quickRemove(String(body.id || '')) };
  if (m === 'POST' && p === '/quick/clear') return { quick: library.quickClear() };

  if (m === 'POST' && p === '/settings') {
    const before = settings.get().region;
    const next = settings.update(body);
    if (body && 'rememberSearches' in body && !next.rememberSearches) library.clearSearches();
    if (next.region !== before) youtube.resetClient();
    return { settings: next };
  }

  if (m === 'GET' && p === '/export') {
    const part = q.get('part') || 'all';
    return part === 'all' ? backup.exportAll(VERSION) : backup.exportPart(part, VERSION);
  }
  // Import from other apps (FreeTube, NewPipe, Google Takeout): the file comes as base64.
  if (m === 'POST' && (p === '/restore/import/preview' || p === '/restore/import')) {
    const buf = Buffer.from(String(body.data || ''), 'base64');
    let r;
    // Any file it can't make sense of gets a plain answer, never the YouTube message.
    try { r = importer.parse(String(body.name || ''), buf); }
    catch (err) { throw err.status ? err : httpError(400, 'This app cannot read that file. It reads exports from FreeTube, NewPipe and Google Takeout.'); }
    if (p === '/restore/import/preview') return { ...importer.preview(r), starter: starter.stillSubscribed().length };
    const copy = backup.safetyCopy('import', VERSION);
    const before = importer.preview(r);
    if (body.removeStarter && r.subscriptions.length) starter.removeAll();
    importer.apply(r);
    return { ok: true, copy, imported: before, subscriptions: library.subscriptions() };
  }
  if (m === 'POST' && p === '/restore/preview') return backup.preview(body.data);
  if (m === 'POST' && p === '/restore') return backup.restore(body.data, body.mode === 'replace' ? 'replace' : 'merge', VERSION);
  if (m === 'POST' && p === '/subscriptions/remove-all') return backup.removeAllSubscriptions(VERSION);
  if (m === 'POST' && p === '/subscriptions/undo-remove-all') return backup.undoRemoveAll();
  // Fallback player: is yt-dlp here, and can it find this video? (Finding it first gives a plain
  // message when it can't, and the playlist is then ready when the player asks for it.)
  if (m === 'GET' && p.startsWith('/stream/')) {
    const id = p.slice(8);
    if (!VID.test(id)) throw httpError(400, 'That is not a YouTube video ID.');
    const r = await ytdlp.lookup(id);
    return { ok: true, duration: r.duration, live: r.live, src: `/stream/${id}/master.m3u8` };
  }
  throw httpError(404, 'The app does not know that request.');
}

// ---- static files ----
function sendFile(res, file, cache) {
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache });
  fs.createReadStream(file).pipe(res);
}

function serveStatic(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { throw httpError(400, 'That address is not valid.'); }
  if (rel.includes('\0')) return false;
  const file = path.normalize(path.join(PUBLIC, rel));
  if (file.startsWith(PUBLIC + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    sendFile(res, file, 'no-cache');
    return true;
  }
  // App routes all load the same page; the browser script draws the view.
  if (/^\/(|home|explore|watch|playlist|channel\/UC[\w-]{22}|site-channel|channels|history|saved|search|settings|certificate)$/.test(url.pathname)
    || /^\/(@|%40|c\/|user\/)[^/]{1,300}(\/[a-z]{1,20})?\/?$/.test(url.pathname)) {
    sendFile(res, path.join(PUBLIC, 'index.html'), 'no-cache');
    return true;
  }
  return false;
}

// Too large: the rest is read and thrown away, then a clear answer goes back (before, the
// connection was cut and the browser could only say "Failed to fetch").
function readBody(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) chunks = null; else chunks?.push(c); });
    req.on('end', () => {
      if (!chunks) return reject(httpError(413, `That is too large for the app (the limit is about ${Math.floor(limit / 1e6)} MB).`));
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(httpError(400, 'The request was not valid JSON.')); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  // Health check for the installer and deploy script: answers anyone, tells nothing private.
  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ ok: true, app: 'librehost-yt', version: VERSION, localOnly: !netguard.publicAddress() }));
    return;
  }
  const gate = netguard.allowed(req);
  const hostName = req.headers['x-forwarded-host'] || req.headers.host;
  if (gate.ok && !netguard.hostAllowed(hostName, knownNames())) Object.assign(gate, { ok: false, why: 'name' });
  if (!gate.ok) {
    res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : netguard.refusalPage(gate.why, hostName));
    return;
  }
  res.setHeader('Content-Security-Policy', csp(safeHost(req.headers['x-forwarded-host'] || req.headers.host)));
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  try {
    if (url.pathname.startsWith('/api/')) {
      let body = {};
      if (req.method === 'POST') {
        // Only this app's own pages may change things.
        const origin = req.headers.origin;
        const host = req.headers['x-forwarded-host'] || req.headers.host;
        let originHost = '';
        try { originHost = origin ? new URL(origin).host : ''; } catch { /* "null" or junk: refused below */ }
        if (origin && originHost !== host) throw httpError(403, 'Changes can only come from this app’s own pages.');
        if (!/^application\/json/.test(req.headers['content-type'] || '')) throw httpError(415, 'The app only accepts JSON here.');
        // A restored copy can be several MB (history); everything else is small.
        body = await readBody(req, url.pathname.startsWith('/api/restore') ? 40e6 : 1e6);
      } else if (req.method !== 'GET') throw httpError(405, 'That kind of request is not allowed here.');
      const out = await api(req, url, body);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(out));
      return;
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/img/')) { await images.serve(req, res, url); return; }
    // Fallback player: the video's playlist and pieces, passed through memory (server/ytdlp.js).
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/stream/')) {
      await ytdlp.serve(req, res, url);
      return;
    }
    // hls.js, the player library the fallback player uses (loaded only when it is needed).
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/assets/vendor/hls.min.js') { sendFile(res, HLS_JS, 'max-age=86400'); return; }
    // The local certificate authority, public part only, for "Want Not secure gone?".
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/certificate.crt') {
      if (!httpsInfo().available) throw httpError(404, 'This install has no certificate authority of its own.');
      res.writeHead(200, { 'Content-Type': 'application/x-x509-ca-cert', 'Content-Disposition': 'attachment; filename="librehost-yt-local-ca.crt"', 'Cache-Control': 'no-cache' });
      fs.createReadStream(CA_FILE).pipe(res);
      return;
    }
    // The small picture in the pill of a copy that is updated by hand (see updates.js).
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/managed-icon.svg') {
      if (!updates.info().managed?.icon) throw httpError(404, 'There is nothing at that address.');
      sendFile(res, updates.MANAGED_ICON, 'max-age=3600');
      return;
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/favicon.ico') { sendFile(res, path.join(PUBLIC, 'assets', 'icon.svg'), 'max-age=86400'); return; }
    if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(req, res, url)) return;
    throw httpError(404, 'There is nothing at that address.');
  } catch (err) {
    const status = err.status || 502;
    // A relayed piece's address holds YouTube's signed link (and this machine's address): the log
    // gets only the video ID and the message.
    const where = url.pathname.startsWith('/stream/') ? url.pathname.split('/').slice(0, 3).join('/') : url.pathname;
    if (status >= 500) console.error(`${req.method} ${where}: ${where === url.pathname ? (err.stack || err.message) : err.message}`);
    if (!res.headersSent) res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: status >= 500 && !err.status ? 'YouTube did not answer as expected. Try again in a moment.' : err.message }));
  }
});

netguard.start();
const firstRun = starter.addIfFresh();
// Read every data file now, so a damaged one is known (and reported) from the first page,
// not only once something happens to need it. Same empty values the modules use.
for (const [name, empty] of [['subscriptions', []], ['groups', []], ['blocked', []], ['saved', []], ['searches', []],
  ['history', {}], ['settings', {}], ['feed', { channels: {} }], ['related', {}], ['visitor', {}]]) store.load(name, empty);
server.listen(PORT, HOST, () => {
  console.log(`librehost-yt ${VERSION} on http://${HOST}:${PORT} (data: ${store.DATA_DIR})`);
  if (firstRun) { console.log(`first run: added the ${starter.STARTER.length} starter channels`); starter.checkNow().finally(() => feed.start()); }
  else feed.start();
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { store.flushAll(); process.exit(0); });
