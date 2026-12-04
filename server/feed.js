// Subscriptions feed. Channels are checked one at a time, spread out over
// the refresh period, so YouTube sees a slow trickle and never a burst. This always runs: it is
// how the app works (owner, Nov 28, 2026: the switch to turn it off was removed in 0.6.0).
// Settings → "Force check all channels now" checks every channel sooner, one at a time, once a day.
// The browser page never asks YouTube for the feed; it only shows what the VM has.
import * as store from './store.js';
import * as youtube from './youtube.js';
import * as library from './library.js';
import * as settings from './settings.js';
import * as channels from './channels.js';
import { reader, siteOn } from './sites.js';
import { isOther, siteOf } from './ids.js';

const MANUAL_COOLDOWN_MS = 24 * 60 * 60 * 1000;   // "Check all channels now": once a day
const MANUAL_PAUSE_MS = 3000;                      // between channels during that full check
// About how long one channel takes during the full check (fetch + pause), for the estimate.
export const MANUAL_PER_CHANNEL_MS = 4500;
// The feed lives in memory and goes to disk at most every 5 minutes (and when the app
// stops): writing the whole file after every channel check came to ~12 GB a day with 217
// channels, too much for a Raspberry Pi's SD card (bug hunt, Nov 26). A crash loses at most
// 5 minutes of checks, which the next checks fetch again.
const FEED_SAVE_MS = 5 * 60 * 1000;
const KEEP_PER_CHANNEL = 30;
// Each normal channel is checked about once an hour (fixed since Nov 27, 2026: the owner found a
// choice of interval more confusing than useful; an hour is gentle on YouTube and fresh enough).
const CHECK_PERIOD_MS = 60 * 60 * 1000;

// newAt: when a check last found a video id it had never seen. The Subscriptions page asks for
// the status once a minute and fetches the whole feed only when this moved (owner, Nov 27).
const state = { running: false, done: 0, total: 0, manualAt: 0, lastCheckAt: 0, newAt: 0, timer: null };

function feedData() { return store.load('feed', { channels: {} }); }

// Age text precision: "3 hours ago" beats "1mo ago". Keep the best estimate.
function unitOf(age) {
  const m = /\d+\s*([a-z]+)\s+ago/i.exec(age || '');
  if (!m) return Infinity;
  const u = m[1].toLowerCase();
  if (/^(s|secs?|seconds?)$/.test(u)) return 1;
  if (/^(m|mins?|minutes?)$/.test(u)) return 60;
  if (/^(h|hrs?|hours?)$/.test(u)) return 3600;
  if (/^(d|days?)$/.test(u)) return 86400;
  if (/^(w|wks?|weeks?)$/.test(u)) return 604800;
  if (/^(mo|mos|months?)$/.test(u)) return 2592000;
  return 31536000;
}

// Rumble, Odysee and BitChute channels are read only while their site is switched on in Settings
// (owner, Nov 30, 2026).
const checkable = id => siteOn(siteOf(id));

export async function checkChannel(id) {
  if (isOther(id)) return checkOther(id);
  let vids, via = 'page';
  try {
    vids = await youtube.channelVideos(id);
    if (!vids.length) throw new Error('no videos found');
  } catch (err) {
    try { vids = await youtube.channelVideosRss(id); via = 'rss'; }
    catch {
      const data = feedData();
      const prev = data.channels[id] || { videos: [] };
      data.channels[id] = { ...prev, checkedAt: Date.now(), error: err.message.slice(0, 200), fails: (prev.fails || 0) + 1 };
      store.saveSoon('feed', data, FEED_SAVE_MS);
      return;
    }
  }
  merge(id, vids, via);
  await fillPicture(library.subscriptions().find(s => s.id === id));
}

// A Rumble, Odysee or BitChute channel: its newest videos, and its name and picture when they changed.
async function checkOther(id) {
  let c;
  try { c = await reader(id).channel(id); if (!c.videos.length) throw new Error('no videos found'); }
  catch (err) {
    const data = feedData();
    const prev = data.channels[id] || { videos: [] };
    data.channels[id] = { ...prev, checkedAt: Date.now(), error: err.message.slice(0, 200), fails: (prev.fails || 0) + 1 };
    store.saveSoon('feed', data, FEED_SAVE_MS);
    return;
  }
  merge(id, c.videos, 'site');
  library.updateChannelInfo(id, { name: c.name, avatar: c.avatar });
}
// One video from the feed by its id (the other sites' watch page needs no request for these).
export function findVideo(id) {
  for (const ch of Object.values(feedData().channels)) { const v = ch.videos?.find(x => x.id === id); if (v) return v; }
  return null;
}
// Up Next for a Rumble, Odysee or BitChute video (owner, Nov 30, 2026): those sites' own lists
// refuse the VM or don't exist, so it is made from what the VM already keeps: the channel's other
// recent videos, newest first, then the newest few of your other channels on the same site.
export function siteUpNext(id, channelId) {
  const data = feedData();
  const subs = library.subscriptions().filter(s => siteOf(s.id) === siteOf(id));
  const info = Object.fromEntries(subs.map(s => [s.id, s]));
  const newest = (a, b) => b.published - a.published;
  const usable = v => v.id !== id && !v.upcoming && v.embed;
  const own = (data.channels[channelId]?.videos || []).filter(usable).sort(newest);
  const others = subs.filter(s => s.id !== channelId)
    .flatMap(s => (data.channels[s.id]?.videos || []).filter(usable).sort(newest).slice(0, 5)).sort(newest);
  return [...own, ...others].map(v => ({ ...v, channelName: info[v.channelId]?.name || v.channelName, avatar: info[v.channelId]?.avatar || '' }));
}
// Adding a channel from another site brings its videos in the same step (no second request).
export function fromSite(id, vids) { if (vids?.length) merge(id, vids, 'site'); }

// Opening a subscribed channel's page fetches the same Videos tab the background check reads, so
// those videos go into the feed and count as that channel's check (owner, Nov 28, 2026: a new
// video shows in Subscriptions the moment you look at the channel, with no extra request).
export function fromChannelPage(id, vids) {
  if (!vids?.length || !library.subscriptions().some(s => s.id === id)) return false;
  merge(id, vids, 'page');
  return true;
}

function merge(id, vids, via) {
  const data = feedData();
  const sub = library.subscriptions().find(s => s.id === id);
  const prev = data.channels[id] || { videos: [] };
  const old = new Map((prev.videos || []).map(v => [v.id, v]));
  const now = Date.now();
  const merged = vids.slice(0, KEEP_PER_CHANNEL).map(v => {
    const o = old.get(v.id);
    const out = { ...o, ...v, channelId: id, channelName: v.channelName || sub?.name || o?.channelName || '' };
    // Keep the most precise publish estimate we've ever had.
    // RSS and the other sites give the exact upload time.
    const unit = v.age ? unitOf(v.age) : (via === 'rss' || via === 'site' ? 0 : Infinity);
    if (o && o.published && (o.unit ?? Infinity) <= unit) { out.published = o.published; out.unit = o.unit; }
    else { out.unit = unit; out.published = v.published || o?.published || now; }
    if (!v.duration && o?.duration) { out.duration = o.duration; out.lengthSeconds = o.lengthSeconds; }
    if (!v.views && o?.views) out.views = o.views;
    out.firstSeen = o?.firstSeen || now;
    return out;
  });
  if (merged.some(v => !old.has(v.id))) state.newAt = now;
  data.channels[id] = { checkedAt: now, via, error: '', fails: 0, videos: merged };
  store.saveSoon('feed', data, FEED_SAVE_MS);
  // The same batch tops up the channel's stored list (0.7.0); no extra request.
  if (!isOther(id)) try { channels.topUp(id, vids, { name: sub?.name || '', token: vids.nextToken || '' }); } catch (err) { console.error(`channels: ${id}: ${err.message}`); }
}

// Channels with no picture (imports from NewPipe, Google Takeout or OPML carry none) get it
// from their channel page during their normal check: one extra request per such channel,
// tried at most once a day if YouTube doesn't give one (owner, Nov 26).
const pictureTried = new Map();
async function fillPicture(sub) {
  if (!sub || sub.avatar) return;
  if (Date.now() - (pictureTried.get(sub.id) || 0) < 86400000) return;
  pictureTried.set(sub.id, Date.now());
  try {
    const c = await youtube.channelPage(sub.id);
    if (c.avatar) library.updateChannelInfo(sub.id, { name: sub.name, avatar: c.avatar });
  } catch { /* the next day's check tries again */ }
}

// How busy a channel is decides how often it is checked (0.7.0, owner approved Nov 28, 2026).
// Worked out at every check from the gaps between its newest uploads, so it follows a channel that
// speeds up or slows down. A level can be pinned on the Channels page; pinned levels stay.
export const LEVELS = [
  { key: 'verybusy', name: 'Very busy', every: 20 * 60000 },
  { key: 'busy', name: 'Busy', every: 60 * 60000 },
  { key: 'regular', name: 'Regular', every: 3 * 3600000 },
  { key: 'slow', name: 'Slow', every: 12 * 3600000 },
  { key: 'quiet', name: 'Quiet', every: 24 * 3600000 },
];
const LEVEL = Object.fromEntries(LEVELS.map(l => [l.key, l]));
const DAY = 86400000;
export function autoLevel(ch) {
  const times = (ch?.videos || []).filter(v => !v.upcoming && v.published).map(v => v.published).sort((a, b) => b - a).slice(0, 6);
  if (!times.length) return 'quiet';
  const last = Date.now() - times[0];
  if (last > 90 * DAY) return 'quiet';                    // nothing in 3 months
  if (times.length < 2) return 'regular';
  const gaps = times.slice(1).map((t, i) => times[i] - t).sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)];
  if (median < DAY && last < 2 * DAY) return 'verybusy';  // several a day, and posting now
  if (median < 2.5 * DAY) return 'busy';                  // most days
  if (median < 10 * DAY) return 'regular';                // about weekly
  if (median < 45 * DAY) return 'slow';                   // about monthly
  return 'quiet';
}
const pins = () => store.load('levels', {});
// { key, name, every, pinned, auto }: auto is what the app would choose without a pin.
export function levelOf(id, ch = feedData().channels[id]) {
  const auto = ch?.videos ? autoLevel(ch) : '';
  const pin = LEVEL[pins()[id]] ? pins()[id] : '';
  const key = pin || auto || 'regular';
  return { key, name: LEVEL[key].name, every: LEVEL[key].every, pinned: !!pin, auto, checked: !!ch?.checkedAt };
}
export function pinLevels(ids, key) {
  const p = { ...pins() };
  for (const id of ids) { if (LEVEL[key]) p[id] = key; else delete p[id]; }
  store.save('levels', p);
  return Object.fromEntries(ids.map(id => [id, levelOf(id)]));
}
export const pinLevel = (id, key) => pinLevels([id], key)[id];

function due() {
  const data = feedData();
  const now = Date.now();
  return library.subscriptions()
    .filter(x => checkable(x.id))
    .map(x => {
      const ch = data.channels[x.id];
      const at = ch?.checkedAt || 0;
      // Channels that keep failing are retried less often.
      const every = levelOf(x.id, ch).every * Math.min(8, 2 ** Math.min(ch?.fails || 0, 3));
      return { id: x.id, overdue: now - at - every };
    })
    .filter(x => x.overdue >= 0)
    .sort((a, b) => b.overdue - a.overdue);
}

// Background trickle: the most overdue channel, then a pause (8 s), so
// YouTube sees a slow steady stream. Idle check every 30 s when nothing is due.
async function tick() {
  state.timer = null;
  let delay = 30000;
  if (!state.running) {
    const list = due();
    if (list.length) {
      state.lastCheckAt = Date.now();
      try { await checkChannel(list[0].id); } catch (err) { console.error(`feed: ${list[0].id}: ${err.message}`); }
      delay = 8000;
    }
  }
  state.timer = setTimeout(tick, delay);
}

export function start() {
  pruneUnsubscribed();
  if (!state.timer) state.timer = setTimeout(tick, 5000);
  sweepChannels();
  setInterval(sweepChannels, 6 * 3600000).unref?.();
}
function sweepChannels() {
  try {
    const n = channels.sweep(new Set(library.subscriptions().map(s => s.id)));
    if (n) console.log(`channels: let go of ${n} stored channel list${n === 1 ? '' : 's'} (not subscribed, unused for 30 days)`);
  } catch (err) { console.error(`channels: sweep: ${err.message}`); }
  pruneUnsubscribed();
}

// Unsubscribing keeps a channel's videos for 30 days, so subscribing again (an accidental click)
// brings everything back; then they go quietly (owner, Nov 28, 2026). Before 0.7.0 they were
// dropped at once.
const GONE_KEEP_MS = 30 * DAY;
export function forget(id, groups = []) {
  const data = feedData();
  const ch = data.channels[id] || (data.channels[id] = { videos: [], checkedAt: 0 });
  if (!ch.goneAt) ch.goneAt = Date.now();
  // Its groups come back too when it is followed again within the 30 days (owner, Nov 28).
  if (groups?.length) ch.goneGroups = groups;
  else delete ch.goneGroups;
  store.saveSoon('feed', data, FEED_SAVE_MS);
  channels.touch(id, true);
}
// The groups of a channel unsubscribed in the last 30 days, for subscribing again.
export function goneGroups(id) {
  const ch = feedData().channels[id];
  return ch?.goneAt && Date.now() - ch.goneAt < GONE_KEEP_MS ? ch.goneGroups || [] : [];
}
function pruneUnsubscribed() {
  const data = feedData();
  const subs = new Set(library.subscriptions().map(s => s.id));
  const now = Date.now();
  let changed = false;
  for (const [id, ch] of Object.entries(data.channels)) {
    if (subs.has(id)) { if (ch.goneAt) { delete ch.goneAt; changed = true; } continue; }
    if (!ch.goneAt) { ch.goneAt = now; changed = true; }
    else if (now - ch.goneAt > GONE_KEEP_MS) { delete data.channels[id]; changed = true; }
  }
  if (changed) store.save('feed', data);
}

// Settings → "Force check all channels now": every channel, one at a time with a pause between them,
// at most once a day (owner, Nov 28, 2026: rare on purpose, so the app never looks like a bot).
// When it last ran is kept in the feed file, so restarting the app doesn't reset the day.
function manualAt() { return Math.max(state.manualAt, feedData().manualAt || 0); }
export function refreshAll() {
  const now = Date.now();
  if (state.running) return status();
  if (now - manualAt() < MANUAL_COOLDOWN_MS) return { ...status(), refused: true };
  const ids = library.subscriptions().map(s => s.id).filter(checkable);
  state.running = true; state.done = 0; state.total = ids.length; state.manualAt = now;
  const data = feedData(); data.manualAt = now; store.saveSoon('feed', data, FEED_SAVE_MS);
  (async () => {
    for (const id of ids) {
      if (!library.subscriptions().some(s => s.id === id)) { state.done++; continue; }
      try { await checkChannel(id); } catch (err) { console.error(`feed: ${id}: ${err.message}`); }
      state.done++;
      await new Promise(r => setTimeout(r, MANUAL_PAUSE_MS));
    }
  })().finally(() => { state.running = false; store.flushAll(); });
  return status();
}

export function status() {
  const data = feedData();
  const subs = library.subscriptions().filter(s => checkable(s.id));
  const checked = subs.map(s => data.channels[s.id]?.checkedAt || 0);
  const failing = subs.filter(s => data.channels[s.id]?.error).map(s => ({ id: s.id, name: s.name, error: data.channels[s.id].error }));
  const pace = Object.fromEntries(LEVELS.map(l => [l.key, 0]));
  for (const s of subs) pace[levelOf(s.id, data.channels[s.id]).key]++;
  return {
    running: state.running, done: state.done, total: state.total, pace,
    lastUpdated: checked.length ? Math.max(...checked) : 0,
    oldestCheck: checked.length ? Math.min(...checked) : 0,
    nextManualAt: manualAt() ? manualAt() + MANUAL_COOLDOWN_MS : 0,
    manualPerChannelMs: MANUAL_PER_CHANNEL_MS,
    newAt: state.newAt,
    failing,
  };
}

// The merged feed, filtered by your settings. Blocked channels are not
// filtered here: a subscription always shows in Subscriptions; blocking only
// keeps a channel out of Home, Up Next and search.
export function build() {
  const s = settings.get();
  const data = feedData();
  const words = s.blockedWords.map(w => w.toLowerCase());
  const hist = library.history();
  const minTime = s.maxAgeDays ? Date.now() - s.maxAgeDays * 86400000 : 0;
  const out = [];
  for (const sub of library.subscriptions()) {
    if (!checkable(sub.id)) continue;
    const vids = (data.channels[sub.id]?.videos || [])
      .filter(v => (s.showLive || !v.live) && (s.showUpcoming || !v.upcoming) && (s.showMembersOnly || !v.members) && (s.showShorts || !v.short))
      .sort((a, b) => b.published - a.published)
      .slice(0, s.perChannel);
    for (const v of vids) {
      if (minTime && v.published < minTime) continue;
      if (words.length && words.some(w => v.title.toLowerCase().includes(w))) continue;
      const h = hist[v.id];
      if (h && s.watched === 'hide') continue;
      out.push({ ...v, channelName: sub.name || v.channelName, avatar: sub.avatar,
        progress: h ? h.progress : 0, watched: !!h });
    }
  }
  out.sort((a, b) => b.published - a.published);
  return out;
}
