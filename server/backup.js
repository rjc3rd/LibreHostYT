// Copies of your data: export (all or one piece), restore (merge or
// replace), and a safety copy before anything is wiped. Other apps' formats
// beyond NewPipe's subscriptions list are handled by the importer (see docs/NEXT.md).
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as settings from './settings.js';
import * as library from './library.js';
import { isChannel, isVideo, isOther, siteOf, SITE_IMAGE, SITE_VIDEO_URL, EMBED_CODE } from './ids.js';

// YouTube and Rumble ids (ids.js).
const ID = { test: isChannel };
const VID = { test: isVideo };
const clean = (s, n = 300) => String(s ?? '').slice(0, n);
const cleanImg = u => (/^https:\/\/[\w.-]+\.(ggpht|googleusercontent|ytimg)\.com\//.test(u || '') || SITE_IMAGE.test(u || '') ? String(u).slice(0, 800) : '');
// Another site's video in History or Saved keeps what it needs to show and play again.
const rumbleBits = (id, e) => (isOther(id) ? { source: siteOf(id), thumb: cleanImg(e.thumb),
  url: SITE_VIDEO_URL.test(e.url || '') ? e.url : '', embed: EMBED_CODE.test(e.embed || '') ? e.embed : '' } : {});
const PARTS = ['subscriptions', 'groups', 'blocked', 'history', 'saved', 'settings', 'searches'];
const GID = /^g[a-z0-9]{2,16}$/;

// ---- export ----
export function exportAll(version) {
  return { app: 'librehost-yt', version, exportedAt: new Date().toISOString(),
    settings: settings.get(), groups: library.groups(), subscriptions: library.subscriptions(), blocked: library.blocked(),
    history: library.history(), saved: library.saved(), searches: library.searches() };
}

export function exportPart(part, version) {
  const base = { app: 'librehost-yt', version, exportedAt: new Date().toISOString() };
  if (part === 'subscriptions-newpipe') {
    // NewPipe's subscriptions format; FreeTube and NewPipe both import it.
    return { app_version: '0.27.0', app_version_int: 997,
      subscriptions: library.subscriptions().map(s => ({ service_id: 0, url: `https://www.youtube.com/channel/${s.id}`, name: s.name })) };
  }
  if (part === 'subscriptions') return { ...base, groups: library.groups(), subscriptions: library.subscriptions(), blocked: library.blocked() };
  if (part === 'history') return { ...base, history: library.history() };
  if (part === 'settings') return { ...base, settings: settings.get() };
  throw Object.assign(new Error('That part of a copy does not exist.'), { status: 400 });
}

// ---- safety copies (kept in the data folder, newest 5) ----
export function safetyCopy(reason, version) {
  const dir = path.join(store.DATA_DIR, 'copies');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const name = `before-${reason}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  fs.writeFileSync(path.join(dir, name), JSON.stringify(exportAll(version)), { mode: 0o600 });
  const old = fs.readdirSync(dir).filter(f => f.startsWith('before-')).sort().reverse().slice(5);
  for (const f of old) fs.rmSync(path.join(dir, f), { force: true });
  return name;
}

// ---- reading a file someone uploads ----
// Accepts this app's own copy (whole or one piece) and NewPipe's subscriptions export.
function read(data) {
  if (!data || typeof data !== 'object') throw Object.assign(new Error('That file is not a copy this app can read.'), { status: 400 });
  const out = {};
  if (data.app === 'librehost-yt') {
    if (Array.isArray(data.groups)) {
      const seen = new Set();
      out.groups = data.groups.filter(g => GID.test(g?.id) && !seen.has(g.id) && seen.add(g.id))
        .map(g => ({ id: g.id, name: String(g.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 50) || 'Group' })).slice(0, 100);
    }
    const gids = new Set((out.groups || []).map(g => g.id));
    if (Array.isArray(data.subscriptions)) out.subscriptions = data.subscriptions.filter(s => ID.test(s?.id)).map(s => {
      const g = Array.isArray(s.groups) ? [...new Set(s.groups.filter(x => gids.has(x)))] : [];
      return { id: s.id, name: clean(s.name, 120) || s.id, avatar: cleanImg(s.avatar), addedAt: Number(s.addedAt) || Date.now(), ...(g.length ? { groups: g } : {}) };
    });
    if (Array.isArray(data.blocked)) out.blocked = data.blocked.filter(b => ID.test(b?.id)).map(b => ({ id: b.id, name: clean(b.name, 120) || b.id, avatar: cleanImg(b.avatar), at: Number(b.at) || Date.now() }));
    if (data.history && typeof data.history === 'object') {
      out.history = {};
      for (const [id, e] of Object.entries(data.history)) {
        if (!VID.test(id) || !e || typeof e !== 'object') continue;
        out.history[id] = { id, title: clean(e.title), channelId: ID.test(e.channelId) ? e.channelId : '', channelName: clean(e.channelName, 120),
          lengthSeconds: Math.max(0, Number(e.lengthSeconds) || 0), progress: Math.max(0, Number(e.progress) || 0),
          watchedAt: Number(e.watchedAt) || 0, firstWatchedAt: Number(e.firstWatchedAt) || Number(e.watchedAt) || 0, ...rumbleBits(id, e) };
      }
    }
    if (Array.isArray(data.saved)) out.saved = data.saved.filter(v => VID.test(v?.id)).map(v => ({ id: v.id, title: clean(v.title), channelId: ID.test(v.channelId) ? v.channelId : '',
      channelName: clean(v.channelName, 120), duration: clean(v.duration, 12), lengthSeconds: Number(v.lengthSeconds) || 0, thumb: cleanImg(v.thumb), at: Number(v.at) || Date.now(), ...rumbleBits(v.id, v) }));
    if (data.settings && typeof data.settings === 'object') out.settings = data.settings;
    if (Array.isArray(data.searches)) out.searches = data.searches.filter(s => s && typeof s.q === 'string').map(s => ({ q: clean(s.q, 200), at: Number(s.at) || 0 })).slice(0, 50);
  } else if (Array.isArray(data.subscriptions) && data.subscriptions.some(s => s && 'service_id' in s)) {
    out.subscriptions = data.subscriptions
      .filter(s => s.service_id === 0)
      .map(s => ({ id: (/\/channel\/(UC[\w-]{22})/.exec(s.url || '') || [])[1], name: clean(s.name, 120) }))
      .filter(s => s.id).map(s => ({ ...s, name: s.name || s.id, avatar: '', addedAt: Date.now() }));
  } else throw Object.assign(new Error('That file is not a copy this app can read.'), { status: 400 });
  if (!PARTS.some(p => p in out)) throw Object.assign(new Error('Nothing to restore in that file.'), { status: 400 });
  return out;
}

// What a file holds, for the confirm step.
export function preview(data) {
  const r = read(data);
  return {
    subscriptions: r.subscriptions?.length ?? null, groups: r.groups?.length ?? null, blocked: r.blocked?.length ?? null,
    history: r.history ? Object.keys(r.history).length : null, saved: r.saved?.length ?? null,
    settings: r.settings ? true : null, searches: r.searches?.length ?? null,
  };
}

// mode 'merge': add what's missing (history keeps the newer entry of the two);
// mode 'replace': the file's pieces replace the current ones. Settings in the file
// are applied either way. A safety copy is saved first.
export function restore(data, mode, version) {
  const r = read(data);
  const copy = safetyCopy(mode === 'replace' ? 'replace' : 'merge', version);
  const byId = (cur, add) => { const seen = new Set(cur.map(x => x.id)); return [...cur, ...add.filter(x => !seen.has(x.id))]; };
  // Groups first, so the subscriptions' group lists point at groups that exist. Merging
  // adds the file's groups that are missing; a name already in use gets "(2)" after it.
  if (r.groups && mode === 'replace') store.save('groups', r.groups);
  else if (r.groups) {
    const cur = library.groups();
    const names = new Set(cur.map(g => g.name.toLowerCase()));
    const add = r.groups.filter(g => !cur.some(c => c.id === g.id)).map(g => {
      let n = g.name, i = 2;
      while (names.has(n.toLowerCase())) n = `${g.name.slice(0, 45)} (${i++})`;
      names.add(n.toLowerCase());
      return { ...g, name: n };
    });
    store.save('groups', [...cur, ...add].slice(0, 100));
  }
  if (r.subscriptions) {
    const list = mode === 'replace' ? r.subscriptions : byId(library.subscriptions(), r.subscriptions);
    list.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    store.save('subscriptions', list);
  }
  if (r.blocked) store.save('blocked', mode === 'replace' ? r.blocked : byId(library.blocked(), r.blocked));
  if (r.history) {
    if (mode === 'replace') store.save('history', r.history);
    else {
      const h = { ...library.history() };
      for (const [id, e] of Object.entries(r.history)) if (!h[id] || (e.watchedAt || 0) > (h[id].watchedAt || 0)) h[id] = e;
      store.save('history', h);
    }
  }
  if (r.saved) store.save('saved', (mode === 'replace' ? r.saved : byId(library.saved(), r.saved)).slice(0, 2000));
  if (r.searches) store.save('searches', mode === 'replace' ? r.searches : [...library.searches(), ...r.searches.filter(s => !library.searches().some(x => x.q === s.q))].slice(0, 50));
  if (r.settings) settings.update(r.settings);
  return { ok: true, copy, restored: preview(data) };
}

// ---- remove all subscriptions (safety copy first; undo puts them back) ----
let lastRemoved = null;
export function removeAllSubscriptions(version) {
  const copy = safetyCopy('remove-subscriptions', version);
  lastRemoved = library.subscriptions();
  store.save('subscriptions', []);
  return { removed: lastRemoved.length, copy };
}
export function undoRemoveAll() {
  if (!lastRemoved) throw Object.assign(new Error('There is nothing left to undo. A copy of your subscriptions is in the data folder.'), { status: 410 });
  const list = [...library.subscriptions().filter(s => !lastRemoved.some(x => x.id === s.id)), ...lastRemoved]
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  store.save('subscriptions', list);
  lastRemoved = null;
  return { subscriptions: list };
}
