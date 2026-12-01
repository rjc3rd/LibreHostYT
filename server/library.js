// Your own lists: subscriptions, blocked channels, watch history,
// saved videos. All stored on the VM, never on YouTube.
import * as store from './store.js';
import { isChannel, isVideo, isOther, siteOf, SITE_IMAGE, SITE_VIDEO_URL, EMBED_CODE } from './ids.js';

// YouTube and Rumble ids (ids.js).
const ID = { test: isChannel };
const VID = { test: isVideo };

const clean = (s, n = 300) => String(s ?? '').slice(0, n);
// Channel pictures: only Google image hosts, stored at 176 px like FreeTube.
// Pictures from the other sites: only their own image servers (ids.js).
const cleanUrl = u => (/^https:\/\/[\w.-]+\.(ggpht|googleusercontent|ytimg)\.com\//.test(u || '') ? String(u).slice(0, 600).replace(/=s\d+-/, '=s176-')
  : SITE_IMAGE.test(u || '') ? String(u).slice(0, 800) : '');
// A video's full address on its own site (a Rumble one only opens with its title part).
const cleanSiteUrl = u => (SITE_VIDEO_URL.test(u || '') ? String(u) : '');
// What another site's entry in History or Saved needs to show its card and play again later.
const rumbleExtra = (id, v, prev = {}) => (isOther(id)
  ? { source: siteOf(id), thumb: cleanUrl(v.thumb) || prev.thumb || '', url: cleanSiteUrl(v.url) || prev.url || '', embed: EMBED_CODE.test(v.embed || '') ? v.embed : (prev.embed || '') }
  : {});

// ---- subscriptions ----
export function subscriptions() { return store.load('subscriptions', []); }

// groups: the new channel's groups (the group being viewed), only ones that exist.
export function subscribe({ id, name, avatar, groups: inGroups }) {
  if (!ID.test(id)) throw Object.assign(new Error('That is not a valid channel ID.'), { status: 400 });
  const prev = subscriptions().find(s => s.id === id);
  const list = subscriptions().filter(s => s.id !== id);
  const g = validGroups(inGroups ?? prev?.groups);
  list.push({ id, name: clean(name, 120) || id, avatar: cleanUrl(avatar), addedAt: prev?.addedAt || Date.now(), ...(g.length ? { groups: g } : {}) });
  list.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  store.save('subscriptions', list);
  return list;
}

export function unsubscribe(id) {
  const list = subscriptions().filter(s => s.id !== id);
  store.save('subscriptions', list);
  return list;
}

// Several at once (Channels page, 0.7.0): one save for the whole batch.
export function unsubscribeMany(ids) {
  const drop = new Set(ids);
  const list = subscriptions().filter(s => !drop.has(s.id));
  store.save('subscriptions', list);
  return list;
}
// Undo of the above: the same channels back, with their groups, in one save.
export function subscribeMany(chans) {
  const have = new Set(subscriptions().map(s => s.id));
  const list = [...subscriptions()];
  for (const c of chans) {
    if (!ID.test(c?.id || '') || have.has(c.id)) continue;
    const g = validGroups(c.groups);
    list.push({ id: c.id, name: clean(c.name, 120) || c.id, avatar: cleanUrl(c.avatar), addedAt: c.addedAt || Date.now(), ...(g.length ? { groups: g } : {}) });
    have.add(c.id);
  }
  list.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  store.save('subscriptions', list);
  return list;
}

export function updateChannelInfo(id, { name, avatar }) {
  const list = subscriptions();
  const s = list.find(x => x.id === id);
  if (!s) return;
  let changed = false;
  if (name && name !== s.name) { s.name = clean(name, 120); changed = true; }
  if (avatar && cleanUrl(avatar) && cleanUrl(avatar) !== s.avatar) { s.avatar = cleanUrl(avatar); changed = true; }
  if (changed) store.saveSoon('subscriptions', list);
}

// ---- groups (owner, Nov 26): sort channels by subject; a channel can be in several ----
// The group list is its own file; each subscription lists the ids of its groups. A
// channel with no groups is "Unassigned" (not a group). Turning groups off in Settings
// only hides them: nothing here is deleted.
const GID = /^g[a-z0-9]{2,16}$/;
const MAX_GROUPS = 100;
const err400 = m => Object.assign(new Error(m), { status: 400 });

export function groups() { return store.load('groups', []); }

function validGroups(list) {
  if (!Array.isArray(list)) return [];
  const have = new Set(groups().map(g => g.id));
  return [...new Set(list.filter(x => typeof x === 'string' && have.has(x)))];
}

// Names: up to 50 characters (no counter shown; typing stops there), no doubles.
function groupName(name, except) {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 50);
  if (!n) throw err400('Enter a name for the group.');
  if (groups().some(g => g.id !== except && g.name.toLowerCase() === n.toLowerCase())) throw err400(`You already have a group called “${n}”.`);
  return n;
}

export function addGroup(name) {
  const list = groups();
  if (list.length >= MAX_GROUPS) throw err400(`That’s the most groups the app keeps (${MAX_GROUPS}).`);
  const n = groupName(name);
  let id;
  do id = `g${Math.random().toString(36).slice(2, 10)}`; while (list.some(g => g.id === id));
  const group = { id, name: n };
  store.save('groups', [...list, group]);
  return group;
}

export function renameGroup(id, name) {
  const list = groups();
  const g = list.find(x => x.id === id);
  if (!g) throw err400('That group no longer exists.');
  g.name = groupName(name, id);
  store.save('groups', list);
  return list;
}

// Channels lose only this label; channels whose only group it was become Unassigned.
// Returns what Undo needs to put it back.
export function deleteGroup(id) {
  const list = groups();
  const index = list.findIndex(g => g.id === id);
  if (index < 0) throw err400('That group no longer exists.');
  const [group] = list.splice(index, 1);
  const subs = subscriptions();
  const members = [];
  for (const s of subs) {
    if (!s.groups?.includes(id)) continue;
    members.push(s.id);
    s.groups = s.groups.filter(x => x !== id);
    if (!s.groups.length) delete s.groups;
  }
  store.save('groups', list);
  store.save('subscriptions', subs);
  return { group, index, members };
}

export function undeleteGroup({ group, index, members }) {
  if (!GID.test(group?.id || '')) throw err400('Nothing to put back.');
  const list = groups().filter(g => g.id !== group.id);
  // A new group took the name in the meantime: it comes back as "Name (2)" (bug hunt, Nov 26).
  const base = String(group.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 45) || 'Group';
  let name = base, i = 2;
  while (list.some(g => g.name.toLowerCase() === name.toLowerCase())) name = `${base} (${i++})`;
  name = groupName(name, group.id);
  list.splice(Math.max(0, Math.min(list.length, Number(index) || 0)), 0, { id: group.id, name });
  store.save('groups', list);
  const ids = new Set(Array.isArray(members) ? members : []);
  const subs = subscriptions();
  for (const s of subs) if (ids.has(s.id)) s.groups = [...new Set([...(s.groups || []), group.id])];
  store.save('subscriptions', subs);
}

// The order of the group list (owner, Nov 26): the row on Subscriptions shows the groups in
// this order. Unknown ids are ignored; groups missing from the list keep their old order at the end.
export function orderGroups(ids) {
  const list = groups();
  const want = Array.isArray(ids) ? [...new Set(ids.filter(x => typeof x === 'string'))] : [];
  const byId = new Map(list.map(g => [g.id, g]));
  const next = [...want.filter(id => byId.has(id)).map(id => byId.get(id)), ...list.filter(g => !want.includes(g.id))];
  store.save('groups', next);
  return next;
}

// mode 'set': exactly these groups ([] = Unassigned); 'add' / 'remove': these groups.
export function assignGroups(channels, mode, gids) {
  const want = validGroups(gids);
  if (!['set', 'add', 'remove'].includes(mode)) throw err400('Unknown change');
  const ids = new Set((Array.isArray(channels) ? channels : []).filter(x => ID.test(x)));
  const subs = subscriptions();
  for (const s of subs) {
    if (!ids.has(s.id)) continue;
    const cur = s.groups || [];
    const next = mode === 'set' ? want : mode === 'add' ? [...new Set([...cur, ...want])] : cur.filter(x => !want.includes(x));
    if (next.length) s.groups = next; else delete s.groups;
  }
  store.save('subscriptions', subs);
  return subs;
}

// ---- blocked channels ----
export function blocked() { return store.load('blocked', []); }

export function block({ id, name, avatar }) {
  if (!ID.test(id)) throw Object.assign(new Error('That is not a valid channel ID.'), { status: 400 });
  const list = blocked().filter(b => b.id !== id);
  list.push({ id, name: clean(name, 120) || id, avatar: cleanUrl(avatar), at: Date.now() });
  store.save('blocked', list);
  return list;
}

export function unblock(id) {
  const list = blocked().filter(b => b.id !== id);
  store.save('blocked', list);
  return list;
}

// ---- history (videoId -> entry) ----
export function history() { return store.load('history', {}); }

export function recordProgress(v, rememberHistory = true) {
  if (!rememberHistory || !VID.test(v.id)) return null;
  const h = history();
  const prev = h[v.id] || {};
  const duration = Math.max(0, Number(v.lengthSeconds) || prev.lengthSeconds || 0);
  const t = Math.max(0, Math.min(Number(v.t) || 0, duration || Infinity));
  h[v.id] = {
    id: v.id,
    title: clean(v.title || prev.title, 300),
    channelId: ID.test(v.channelId) ? v.channelId : (prev.channelId || ''),
    channelName: clean(v.channelName || prev.channelName, 120),
    lengthSeconds: duration,
    progress: v.finished ? duration : t,
    watchedAt: Date.now(),
    firstWatchedAt: prev.firstWatchedAt || prev.watchedAt || Date.now(),
    ...rumbleExtra(v.id, v, prev),
  };
  store.saveSoon('history', h, 30000); // at most every 30 s while a video plays (bug hunt, Nov 26)
  return h[v.id];
}

export function forget(id) {
  const h = history();
  delete h[id];
  store.save('history', h);
}

export function clearHistory() { store.save('history', {}); }

export function setWatched(id, watched, info = {}) {
  if (!VID.test(id)) return;
  if (!watched) return forget(id);
  recordProgress({ ...info, id, finished: true }, true);
}

// ---- saved for later ----
export function saved() { return store.load('saved', []); }

// The quick playlist (owner, Dec 1, 2026): videos ticked on any page, in the order they were ticked,
// played one after another. Kept like Saved, so it survives a reload and other tabs see it.
const QUICK_MAX = 200;
const quickItem = v => ({
  id: v.id, title: clean(v.title, 300), channelId: ID.test(v.channelId) ? v.channelId : '',
  channelName: clean(v.channelName, 120), duration: clean(v.duration, 12),
  lengthSeconds: Number(v.lengthSeconds) || 0, thumb: cleanUrl(v.thumb), ...rumbleExtra(v.id, v),
});
export function quick() { return store.load('quick', []); }
export function quickAdd(v) {
  if (!VID.test(v?.id)) throw Object.assign(new Error('That is not a valid video ID.'), { status: 400 });
  const list = quick();
  if (list.some(x => x.id === v.id)) return list;
  if (list.length >= QUICK_MAX) throw Object.assign(new Error(`The quick playlist holds up to ${QUICK_MAX} videos.`), { status: 400 });
  const next = [...list, quickItem(v)];
  store.save('quick', next);
  return next;
}
export function quickRemove(id) {
  const next = quick().filter(x => x.id !== id);
  store.save('quick', next);
  return next;
}
export function quickClear() { store.save('quick', []); return []; }

export function toggleSaved(v) {
  if (!VID.test(v.id)) throw Object.assign(new Error('That is not a valid video ID.'), { status: 400 });
  let list = saved();
  const had = list.some(x => x.id === v.id);
  list = list.filter(x => x.id !== v.id);
  if (!had) list.unshift({
    id: v.id, title: clean(v.title, 300), channelId: ID.test(v.channelId) ? v.channelId : '',
    channelName: clean(v.channelName, 120), duration: clean(v.duration, 12),
    lengthSeconds: Number(v.lengthSeconds) || 0, thumb: cleanUrl(v.thumb), at: Date.now(),
    ...rumbleExtra(v.id, v),
  });
  store.save('saved', list.slice(0, 2000));
  return { saved: !had };
}

// ---- recent searches (only kept while "Remember searches" is on) ----
export function searches() { return store.load('searches', []); }

export function rememberSearch(term) {
  const t = clean(term, 200).trim();
  if (!t) return searches();
  const list = [{ q: t, at: Date.now() }, ...searches().filter(s => s.q.toLowerCase() !== t.toLowerCase())].slice(0, 50);
  store.save('searches', list);
  return list;
}

// Several videos at once (History's "Remove these N", owner, Dec 1, 2026).
export function forgetMany(ids) {
  if (!Array.isArray(ids)) return 0;
  const h = history();
  let n = 0;
  for (const id of ids.slice(0, 20000)) if (typeof id === 'string' && id in h) { delete h[id]; n++; }
  if (n) store.save('history', h);
  return n;
}
export function forgetSearch(term) {
  const list = searches().filter(s => s.q !== term);
  store.save('searches', list);
  return list;
}

export function clearSearches() { store.save('searches', []); return []; }
