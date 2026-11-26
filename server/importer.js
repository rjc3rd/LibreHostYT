// Import from other apps, uploaded in Settings → Data → Import. Reads:
//   FreeTube: subscriptions export (.db lines or .json), profiles.db, history.db,
//             settings.db (hidden channels, hidden title words, display settings)
//   NewPipe:  subscriptions export (.json), or a zip holding one
//   Google Takeout: subscriptions.csv, watch-history.json
//   Any app's OPML / YouTube JSON subscriptions list
// Everything is added to what's already there; nothing is overwritten except
// settings the file carries. This app's own copies go through Restore instead.
import zlib from 'node:zlib';
import * as store from './store.js';
import * as settings from './settings.js';
import * as library from './library.js';

const ID = /^UC[\w-]{22}$/;
const VID = /^[\w-]{11}$/;
const clean = (s, n = 300) => String(s ?? '').slice(0, n);
const okImg = u => (/^https:\/\/[\w.-]+\.(ggpht|googleusercontent|ytimg)\.com\//.test(u || '') ? String(u).slice(0, 600) : '');
const fail = msg => Object.assign(new Error(msg), { status: 400 });
const channelFromUrl = u => (/\/channel\/(UC[\w-]{22})/.exec(u || '') || /channel_id=(UC[\w-]{22})/.exec(u || '') || [])[1] || '';

// ---- tiny zip reader (stored and deflated entries; enough for NewPipe's zip) ----
export function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw fail('That zip file looks damaged.');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = [];
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    files.push({ name, method, size, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return {
    names: files.map(f => f.name),
    read(name) {
      const f = files.find(x => x.name === name);
      if (!f || f.size > 50e6) return null;
      const start = f.local + 30 + buf.readUInt16LE(f.local + 26) + buf.readUInt16LE(f.local + 28);
      const raw = buf.subarray(start, start + f.size);
      if (f.method === 0) return Buffer.from(raw);
      if (f.method === 8) return zlib.inflateRawSync(raw, { maxOutputLength: 50e6 });
      return null;
    },
  };
}

// FreeTube's .db files are one JSON object per line.
function jsonLines(t) {
  return t.split('\n').map(l => l.trim()).filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(x => x && typeof x === 'object');
}

function sub(id, name, avatar) { return ID.test(id) ? { id, name: clean(name, 120) || id, avatar: okImg(avatar) } : null; }

// FreeTube settings.db rows -> this app's settings and blocked channels.
function freetubeSettings(rows) {
  const parse = v => (typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return v; } })() : v);
  const blocked = (parse(rows.channelsHidden) || []).filter(h => h && ID.test(h.name))
    .map(h => ({ id: h.name, name: clean(h.preferredName || h.name, 120), avatar: okImg(h.icon || h.thumbnail) }));
  const patch = {};
  const flag = (key, setting, invert) => { if (key in rows) patch[setting] = invert ? !rows[key] : !!rows[key]; };
  if ('hideWatchedSubs' in rows) patch.watched = rows.hideWatchedSubs ? 'hide' : 'dim';
  flag('hideLiveStreams', 'showLive', true);
  flag('hideUpcomingPremieres', 'showUpcoming', true);
  flag('hideVideoViews', 'showViews', true);
  flag('hideChannelSubscriptions', 'showSubscribers', true);
  flag('hideSharingActions', 'showShareActions', true);
  flag('hideComments', 'showComments', true);
  flag('hideVideoDescription', 'showDescription', true);
  flag('hideRecommendedVideos', 'showUpNext', true);
  flag('hideVideoLikesAndDislikes', 'showLikes', true);
  flag('showDistractionFreeTitles', 'calmTitles');
  flag('defaultTheatreMode', 'theater');
  flag('rememberHistory', 'rememberHistory');
  flag('fetchSubscriptionsAutomatically', 'autoRefresh');
  flag('hideLabelsSideBar', 'railLabels', true);
  flag('enableSearchSuggestions', 'searchSuggestions');
  if (rows.baseTheme) patch.theme = rows.baseTheme === 'light' ? 'light' : rows.baseTheme === 'system' ? 'system' : 'dark';
  if (rows.listType) patch.viewType = rows.listType === 'list' ? 'list' : 'grid';
  if (typeof rows.region === 'string' && /^[A-Z]{2}$/.test(rows.region)) patch.region = rows.region;
  const titles = parse(rows.forbiddenTitles);
  if (Array.isArray(titles)) patch.blockedWords = titles.map(String);
  return { blocked, settings: Object.keys(patch).length ? patch : null };
}

function freetubeHistory(rows) {
  const out = {};
  for (const h of rows) {
    if (!VID.test(h.videoId)) continue;
    const len = Math.max(0, Number(h.lengthSeconds) || 0);
    const at = Number(h.timeWatched) || Date.now();
    out[h.videoId] = { id: h.videoId, title: clean(h.title), channelId: ID.test(h.authorId) ? h.authorId : '', channelName: clean(h.author, 120),
      lengthSeconds: len, progress: Math.min(Math.max(0, Number(h.watchProgress) || 0), len || Infinity), watchedAt: at, firstWatchedAt: at };
  }
  return out;
}

function csvRows(t) {
  const rows = [];
  for (const line of t.replace(/^﻿/, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { cells.push(cur); cur = ''; } else cur += c;
    }
    cells.push(cur); rows.push(cells.map(x => x.trim()));
  }
  return rows;
}

// What kind of file this is, and what's in it. Returns
// { source, subscriptions, blocked, history, settings }.
export function parse(name, buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) throw fail('That file is empty.');
  const lower = String(name || '').toLowerCase();
  if (buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50) {
    let z;
    try { z = unzip(buf); } catch (err) { throw err.status ? err : fail('That zip file looks damaged.'); }
    const json = z.names.find(n => /\.json$/i.test(n));
    if (json) return parse(json, z.read(json) || Buffer.alloc(0));
    if (z.names.some(n => /newpipe\.db$/i.test(n)))
      throw fail('This is NewPipe’s full backup, which this app cannot read. In NewPipe, open Subscriptions → ⋮ → Export to → File, then choose that file here.');
    throw fail('That zip file has nothing inside that this app can read.');
  }
  if (buf.subarray(0, 16).toString('latin1').startsWith('SQLite format 3'))
    throw fail('That is a database file, which this app cannot read. Export your subscriptions from the other app as a file, then choose that file here.');
  const t = buf.toString('utf8').replace(/^﻿/, '');
  const out = { source: '', subscriptions: [], blocked: [], history: {}, settings: null };

  // OPML (FreeTube, NewPipe, many RSS readers)
  if (/<opml[\s>]/i.test(t.slice(0, 2000))) {
    out.source = 'OPML subscriptions list';
    for (const m of t.matchAll(/<outline\b[^>]*>/gi)) {
      const tag = m[0];
      const id = channelFromUrl((/xmlUrl="([^"]+)"/i.exec(tag) || [])[1]?.replace(/&amp;/g, '&'));
      const title = ((/title="([^"]*)"/i.exec(tag) || /text="([^"]*)"/i.exec(tag) || [])[1] || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      const s = sub(id, title); if (s) out.subscriptions.push(s);
    }
    return finish(out);
  }

  let data = null;
  try { data = JSON.parse(t); } catch { /* not one JSON document */ }

  if (data && typeof data === 'object') {
    if (data.app === 'librehost-yt') throw fail('This is a LibreHost YT copy. Use “Restore from a copy” instead.');
    // NewPipe subscriptions export
    if (Array.isArray(data.subscriptions) && data.subscriptions.some(s => s && 'service_id' in s)) {
      out.source = 'NewPipe subscriptions';
      for (const s of data.subscriptions) if (s?.service_id === 0) { const x = sub(channelFromUrl(s.url), s.name); if (x) out.subscriptions.push(x); }
      return finish(out);
    }
    // FreeTube subscriptions export as one JSON profile (or a list of profiles)
    const profiles = Array.isArray(data) ? data : [data];
    if (profiles.some(p => p && Array.isArray(p.subscriptions))) return finish(freetubeProfiles(profiles, out));
    if (Array.isArray(data)) {
      // Google Takeout watch-history.json
      if (data.some(e => e && typeof e.titleUrl === 'string' && /watch\?v=/.test(e.titleUrl))) {
        out.source = 'Google Takeout watch history';
        for (const e of data) {
          const id = (/[?&]v=([\w-]{11})/.exec(e?.titleUrl || '') || [])[1];
          if (!id || out.history[id]) continue; // newest first in Takeout: keep the first
          const at = Date.parse(e.time) || Date.now();
          const ch = e.subtitles?.[0] || {};
          out.history[id] = { id, title: clean(String(e.title || '').replace(/^Watched\s+/, '')), channelId: channelFromUrl(ch.url), channelName: clean(ch.name, 120),
            lengthSeconds: 0, progress: 0, watchedAt: at, firstWatchedAt: at };
        }
        return finish(out);
      }
      // YouTube's old subscriptions JSON (FreeTube's "YouTube (.json)" export)
      if (data.some(e => e?.snippet?.resourceId?.channelId)) {
        out.source = 'YouTube subscriptions list';
        for (const e of data) { const x = sub(e.snippet.resourceId.channelId, e.snippet.title, e.snippet.thumbnails?.default?.url); if (x) out.subscriptions.push(x); }
        return finish(out);
      }
    }
  }

  // FreeTube .db files: one JSON object per line
  const rows = jsonLines(t);
  if (rows.length) {
    if (rows.some(r => Array.isArray(r.subscriptions))) return finish(freetubeProfiles(rows, out));
    if (rows.some(r => VID.test(r.videoId) && ('timeWatched' in r || 'watchProgress' in r))) {
      out.source = 'FreeTube history';
      out.history = freetubeHistory(rows);
      return finish(out);
    }
    if (rows.some(r => typeof r._id === 'string' && 'value' in r)) {
      out.source = 'FreeTube settings';
      const ft = freetubeSettings(Object.fromEntries(rows.filter(r => typeof r._id === 'string').map(r => [r._id, r.value])));
      out.blocked = ft.blocked; out.settings = ft.settings;
      return finish(out);
    }
  }

  // Google Takeout subscriptions.csv (Channel Id, Channel Url, Channel Title), or any CSV with channel IDs/links
  if (/\.csv$/.test(lower) || /^[^\n]*,/.test(t)) {
    for (const cells of csvRows(t)) {
      const id = cells.find(c => ID.test(c)) || cells.map(channelFromUrl).find(Boolean) || '';
      if (!id) continue;
      const title = cells.filter(c => c && !ID.test(c) && !/^https?:/.test(c)).pop() || '';
      const x = sub(id, title); if (x) out.subscriptions.push(x);
    }
    if (out.subscriptions.length) { out.source = 'CSV subscriptions list'; return finish(out); }
  }
  throw fail('This app cannot read that file. It reads exports from FreeTube, NewPipe and Google Takeout.');
}

function freetubeProfiles(profiles, out) {
  out.source = 'FreeTube subscriptions';
  // "All Channels" holds every subscription; other profiles are subsets.
  const all = profiles.find(p => p?._id === 'allChannels' || p?.name === 'All Channels');
  for (const p of all ? [all] : profiles) for (const s of p?.subscriptions || []) { const x = sub(s.id, s.name, s.thumbnail); if (x) out.subscriptions.push(x); }
  return out;
}

function finish(out) {
  const seen = new Set();
  out.subscriptions = out.subscriptions.filter(s => !seen.has(s.id) && seen.add(s.id));
  if (!out.subscriptions.length && !out.blocked.length && !Object.keys(out.history).length && !out.settings)
    throw fail('That file has nothing to import.');
  return out;
}

// For the confirm step: what's in the file and how much is new.
export function preview(r) {
  const subs = new Set(library.subscriptions().map(s => s.id));
  const blocked = new Set(library.blocked().map(b => b.id));
  const hist = library.history();
  return {
    source: r.source,
    subscriptions: r.subscriptions.length, newSubscriptions: r.subscriptions.filter(s => !subs.has(s.id)).length,
    blocked: r.blocked.length, newBlocked: r.blocked.filter(b => !blocked.has(b.id)).length,
    history: Object.keys(r.history).length, newHistory: Object.keys(r.history).filter(id => !hist[id]).length,
    settings: r.settings ? Object.keys(r.settings).length : 0,
  };
}

// Add the file's lists to what's already there.
export function apply(r) {
  const now = Date.now();
  if (r.subscriptions.length) {
    const have = new Set(library.subscriptions().map(s => s.id));
    const list = [...library.subscriptions(), ...r.subscriptions.filter(s => !have.has(s.id)).map((s, i) => ({ ...s, addedAt: now + i }))];
    list.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    store.save('subscriptions', list);
  }
  if (r.blocked.length) {
    const have = new Set(library.blocked().map(b => b.id));
    store.save('blocked', [...library.blocked(), ...r.blocked.filter(b => !have.has(b.id)).map(b => ({ ...b, at: now }))]);
  }
  if (Object.keys(r.history).length) {
    const h = { ...library.history() };
    for (const [id, e] of Object.entries(r.history)) {
      const cur = h[id];
      if (!cur) h[id] = e;
      else h[id] = { ...cur, progress: Math.max(cur.progress || 0, e.progress || 0), lengthSeconds: cur.lengthSeconds || e.lengthSeconds,
        firstWatchedAt: Math.min(cur.firstWatchedAt || Infinity, e.firstWatchedAt || Infinity) || cur.firstWatchedAt, watchedAt: Math.max(cur.watchedAt || 0, e.watchedAt || 0) };
    }
    store.save('history', h);
  }
  if (r.settings) settings.update(r.settings);
}
