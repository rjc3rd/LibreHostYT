// One stored video list per channel (0.7.0, owner's design, Nov 28, 2026).
//
// The VM keeps every channel video it has been given, so it never asks YouTube for the same videos
// twice. The background check tops up a channel's list at the newest end (the same request it
// makes anyway); "More videos" on a channel's page adds older batches and remembers YouTube's
// bookmark for the next one, so a channel loaded to its end costs no requests when browsed again.
// Subscriptions is a separate view: it shows each subscribed channel's newest few (feed.js).
//
// Kept: as long as the channel is subscribed. Otherwise (never subscribed, or unsubscribed) for
// 30 days after the last visit or unsubscribe, then dropped quietly; at most 200 such channels,
// the least recently used go first. Pictures are not stored here (images.js has its own cache).
//
// Each channel is its own small file in <data>/channels/, written only when something changed
// (new videos, a new bookmark, the channel's details), never on a timer: SD cards wear out.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './store.js';

const DIR = path.join(DATA_DIR, 'channels');
const KEEP_MS = 30 * 86400000;
const MAX_UNSUBSCRIBED = 200;
const MAX_VIDEOS = 3000;            // per channel; a few channels have more, and that is plenty
const INFO_FRESH_MS = 15 * 60000;   // a channel page opened again within this needs no request
const ID = /^UC[\w-]{22}$/;

const cache = new Map();            // id -> record (small; a stored video is about 0.5 KB)

const file = id => path.join(DIR, `${id}.json`);

export function get(id) {
  if (!ID.test(id)) return null;
  if (cache.has(id)) return cache.get(id);
  let rec = null;
  try { rec = JSON.parse(fs.readFileSync(file(id), 'utf8')); } catch { /* none yet, or unreadable: start again */ }
  if (rec && !Array.isArray(rec.videos)) rec = null;
  cache.set(id, rec);
  return rec;
}

function save(rec) {
  cache.set(rec.id, rec);
  try {
    fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
    const tmp = `${file(rec.id)}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(rec), { mode: 0o600 });
    fs.renameSync(tmp, file(rec.id));
  } catch (err) { console.error(`channels: could not save ${rec.id}: ${err.message}`); }
}

const blank = id => ({ id, name: '', videos: [], token: '', end: false, info: null, infoAt: 0, usedAt: Date.now() });

// The newest batch (background check, or a channel page): new videos go to the front, known ones
// get their fresh details (views, title, length). The bookmark is only taken from this batch when
// the list was empty, because it belongs to the end of the stored list, not to the newest batch.
export function topUp(id, vids, { name = '', token = '' } = {}) {
  if (!ID.test(id) || !vids?.length) return false;
  const rec = get(id) || blank(id);
  const known = new Map(rec.videos.map((v, i) => [v.id, i]));
  const fresh = [];
  let changed = !get(id);
  for (const v of vids) {
    if (!v?.id) continue;
    if (known.has(v.id)) {
      const i = known.get(v.id), o = rec.videos[i];
      // Only real changes count (a view count alone doesn't cause a write).
      if (o.title !== v.title || (v.duration && o.duration !== v.duration)) changed = true;
      rec.videos[i] = { ...o, ...v, published: o.published || v.published };
    } else fresh.push(v);
  }
  if (fresh.length) { rec.videos = [...fresh, ...rec.videos].slice(0, MAX_VIDEOS); changed = true; }
  if (!rec.token && !rec.end && rec.videos.length === fresh.length && token) { rec.token = token; changed = true; }
  if (name && rec.name !== name) { rec.name = name; changed = true; }
  if (changed) save(rec);
  return changed;
}

// An older batch from "More videos": added at the end, with the bookmark for the batch after it.
export function addOlder(id, vids, token) {
  const rec = get(id) || blank(id);
  const have = new Set(rec.videos.map(v => v.id));
  const add = (vids || []).filter(v => v?.id && !have.has(v.id));
  rec.videos = [...rec.videos, ...add].slice(0, MAX_VIDEOS);
  rec.token = token || '';
  rec.end = !token || rec.videos.length >= MAX_VIDEOS;
  rec.usedAt = Date.now();
  save(rec);
  return add;
}

// A bookmark YouTube no longer accepts: forget it (the next "More videos" uses this visit's own
// pages instead, see main.js).
export function dropToken(id) {
  const rec = get(id);
  if (rec?.token) { rec.token = ''; save(rec); }
}

// The channel's details for its page (name, picture, banner, description, tabs), so a page opened
// again soon after needs no request at all.
export function setInfo(id, info) {
  const rec = get(id) || blank(id);
  rec.info = info; rec.infoAt = Date.now(); rec.usedAt = Date.now();
  if (info?.name) rec.name = info.name;
  save(rec);
}
export const infoFresh = rec => !!rec?.info && Date.now() - (rec.infoAt || 0) < INFO_FRESH_MS;

// Marks a visit or an unsubscribe, which restarts the 30 days. A visit is saved at most once an
// hour per channel (it isn't worth a write every time).
export function touch(id, now = false) {
  const rec = get(id);
  if (!rec) return;
  const was = rec.usedAt || 0;
  rec.usedAt = Date.now();
  // An unsubscribe is saved at once: otherwise a long-followed channel's old date could let the
  // next sweep drop it right after a restart.
  if (now || rec.usedAt - was > 3600e3) save(rec); else cache.set(id, rec);
}

// Quietly lets go of channels that aren't subscribed and weren't used for 30 days, and keeps at
// most 200 unsubscribed ones. Runs at start and every 6 hours.
export function sweep(subscribed) {
  let names = [];
  try { names = fs.readdirSync(DIR).filter(f => /^UC[\w-]{22}\.json$/.test(f)); } catch { return 0; }
  const now = Date.now();
  const loose = [];
  let removed = 0;
  for (const f of names) {
    const id = f.slice(0, -5);
    if (subscribed.has(id)) continue;
    let used = 0;
    try { used = get(id)?.usedAt || fs.statSync(path.join(DIR, f)).mtimeMs; } catch { /* gone */ }
    if (now - used > KEEP_MS) { remove(id); removed++; } else loose.push({ id, used });
  }
  loose.sort((a, b) => b.used - a.used).slice(MAX_UNSUBSCRIBED).forEach(x => { remove(x.id); removed++; });
  return removed;
}
function remove(id) {
  cache.delete(id);
  try { fs.rmSync(file(id), { force: true }); } catch { /* already gone */ }
}

export function stats() {
  let files = 0, bytes = 0;
  try { for (const f of fs.readdirSync(DIR)) { files++; bytes += fs.statSync(path.join(DIR, f)).size; } } catch { /* none yet */ }
  return { files, bytes };
}
