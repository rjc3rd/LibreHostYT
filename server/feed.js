// Subscriptions feed. Channels are checked one at a time, spread out over
// the refresh period, so YouTube sees a slow trickle and never a burst. This always runs: it is
// how the app works (owner, Nov 28, 2026: the switch to turn it off was removed in 0.6.0).
// Settings → "Check all channels now" checks every channel sooner, one at a time, once a day.
// The browser page never asks YouTube for the feed; it only shows what the VM has.
import * as store from './store.js';
import * as youtube from './youtube.js';
import * as library from './library.js';
import * as settings from './settings.js';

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

export async function checkChannel(id) {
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
    const unit = v.age ? unitOf(v.age) : (via === 'rss' ? 0 : Infinity);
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

// How often to check one channel, from how often it uploads:
//   busy   (posted in the last 2 days, usually more than once a day): period / 3
//   normal: period (about once an hour)
//   quiet  (nothing new in 30 days): period x 6
export function channelPace(ch, periodMs) {
  const times = (ch?.videos || []).filter(v => !v.upcoming && v.published).map(v => v.published).sort((a, b) => b - a).slice(0, 6);
  if (!times.length) return { kind: 'normal', every: periodMs };
  const latestAge = Date.now() - times[0];
  const gaps = times.slice(1).map((t, i) => times[i] - t).sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : Infinity;
  if (latestAge < 2 * 86400000 && median < 86400000) return { kind: 'busy', every: Math.max(15 * 60000, periodMs / 3) };
  if (latestAge > 30 * 86400000) return { kind: 'quiet', every: periodMs * 6 };
  return { kind: 'normal', every: periodMs };
}

function due() {
  const data = feedData();
  const period = CHECK_PERIOD_MS;
  const now = Date.now();
  return library.subscriptions()
    .map(x => {
      const ch = data.channels[x.id];
      const at = ch?.checkedAt || 0;
      // Channels that keep failing are retried less often.
      const every = channelPace(ch, period).every * Math.min(8, 2 ** Math.min(ch?.fails || 0, 3));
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
}

// Stored videos of a channel that's no longer subscribed are dropped (they used to stay
// forever and only made the file bigger).
export function forget(id) {
  const data = feedData();
  if (!data.channels[id]) return;
  delete data.channels[id];
  store.saveSoon('feed', data, FEED_SAVE_MS);
}
function pruneUnsubscribed() {
  const data = feedData();
  const subs = new Set(library.subscriptions().map(s => s.id));
  const gone = Object.keys(data.channels).filter(id => !subs.has(id));
  if (!gone.length) return;
  for (const id of gone) delete data.channels[id];
  store.save('feed', data);
}

// Settings → "Check all channels now": every channel, one at a time with a pause between them,
// at most once a day (owner, Nov 28, 2026: rare on purpose, so the app never looks like a bot).
// When it last ran is kept in the feed file, so restarting the app doesn't reset the day.
function manualAt() { return Math.max(state.manualAt, feedData().manualAt || 0); }
export function refreshAll() {
  const now = Date.now();
  if (state.running) return status();
  if (now - manualAt() < MANUAL_COOLDOWN_MS) return { ...status(), refused: true };
  const ids = library.subscriptions().map(s => s.id);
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
  const subs = library.subscriptions();
  const checked = subs.map(s => data.channels[s.id]?.checkedAt || 0);
  const failing = subs.filter(s => data.channels[s.id]?.error).map(s => ({ id: s.id, name: s.name, error: data.channels[s.id].error }));
  const period = CHECK_PERIOD_MS;
  const pace = { busy: 0, normal: 0, quiet: 0 };
  for (const s of subs) pace[channelPace(data.channels[s.id], period).kind]++;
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
