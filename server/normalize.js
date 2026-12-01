// Turns the different shapes YouTube sends (LockupView, Video, CompactVideo,
// GridVideo, ShortsLockupView, ...) into one plain video record:
// { id, title, channelId, channelName, avatar, thumb, lengthSeconds, duration,
//   views, age, published, live, upcoming, short, members }

const VIDEO_TYPES = new Set(['LockupView', 'Video', 'CompactVideo', 'GridVideo', 'PlaylistVideo',
  'ReelItem', 'ShortsLockupView', 'PlaylistPanelVideo', 'WatchCardCompactVideo']);

export function text(t) {
  if (t == null) return '';
  if (typeof t === 'string') return t;
  if (typeof t === 'number') return String(t);
  if (typeof t.text === 'string') return t.text;
  if (typeof t.toString === 'function' && t.toString !== Object.prototype.toString) {
    const s = t.toString();
    return s === '[object Object]' ? '' : s;
  }
  return '';
}

export function durationToSeconds(s) {
  if (!s || !/^\d+(:\d{1,2}){1,2}$/.test(s)) return 0;
  return s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
}

export function secondsToDuration(n) {
  n = Math.round(Number(n) || 0);
  if (n <= 0) return '';
  const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = n % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? `${h}:` : '') + `${mm}:${String(s).padStart(2, '0')}`;
}

const UNITS = [
  [/^(years?|yrs?|y)$/, 365 * 86400],
  [/^(months?|mo|mos)$/, 30 * 86400],
  [/^(weeks?|wks?|w)$/, 7 * 86400],
  [/^(days?|d)$/, 86400],
  [/^(hours?|hrs?|h)$/, 3600],
  [/^(minutes?|mins?|m)$/, 60],
  [/^(seconds?|secs?|s)$/, 1],
];

// "3 hours ago", "1mo ago", "Streamed 2 days ago" -> estimated epoch ms.
export function ageToTimestamp(age, now = Date.now()) {
  const m = /(\d+)\s*([a-z]+)\s+ago/i.exec(age || '');
  if (!m) return 0;
  const unit = m[2].toLowerCase();
  for (const [re, sec] of UNITS) if (re.test(unit)) return now - Number(m[1]) * sec * 1000;
  return 0;
}

function findBrowseId(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 12) return '';
  if (Array.isArray(node)) {
    for (const v of node) { const r = findBrowseId(v, depth + 1); if (r) return r; }
    return '';
  }
  for (const key of ['browseId', 'browse_id']) {
    if (typeof node[key] === 'string' && node[key].startsWith('UC')) return node[key];
  }
  for (const [k, v] of Object.entries(node)) {
    if (k === 'parent') continue;
    const r = findBrowseId(v, depth + 1);
    if (r) return r;
  }
  return '';
}

function bestThumb(images, id) {
  const list = Array.isArray(images) ? images.filter(i => i?.url) : [];
  const pick = list.find(i => (i.width || 0) >= 320 && (i.width || 0) <= 720) || list[0];
  if (pick?.url) return pick.url.startsWith('//') ? `https:${pick.url}` : pick.url;
  return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : '';
}

function avatarUrl(images) {
  const list = Array.isArray(images) ? images.filter(i => i?.url) : [];
  const url = (list.find(i => (i.width || 0) >= 48) || list[0])?.url || '';
  return url.startsWith('//') ? `https:${url}` : url;
}

const AGE_RE = /\bago$|^Streamed|^Premiered|^Scheduled|^Premieres/i;
// "Members only" / "Members first": only paying channel members can play these.
const MEMBERS_RE = /^Members (only|first)/i;
const VIEW_RE = /views?$|watching$|^[\d.,]+\s*[KMB]?$|^No views$/i;

function finish(v) {
  v.lengthSeconds = v.lengthSeconds || durationToSeconds(v.duration);
  if (!v.duration && v.lengthSeconds) v.duration = secondsToDuration(v.lengthSeconds);
  if (/^(Scheduled|Premieres)/i.test(v.age)) v.upcoming = true;
  v.published = ageToTimestamp(v.age);
  if (!v.thumb) v.thumb = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;
  v.live = !!v.live; v.upcoming = !!v.upcoming; v.short = !!v.short; v.members = !!v.members;
  return v;
}

function parseLockup(x) {
  if (x.content_type && x.content_type !== 'VIDEO') return null;
  const id = x.content_id;
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  const md = x.metadata || {};
  const badges = [];
  for (const o of x.content_image?.overlays || []) {
    for (const b of o?.badges || []) badges.push({ text: text(b.text), style: b.badge_style || '' });
  }
  for (const r of md.metadata?.metadata_rows || []) {
    for (const b of r?.badges || []) badges.push({ text: text(b.text), style: b.style || b.badge_style || '' });
  }
  const mdRows = md.metadata?.metadata_rows || [];
  const rows = mdRows.map(r => (r.metadata_parts || []).map(p => text(p.text)).filter(Boolean));
  const parts = rows.flat();
  // Search results (Nov 30, 2026) put the channel name beside a small avatar ("avatar
  // stack") instead of as plain text; read it from there first. The fallback is the first
  // row's first text, unless that is really a view count or an age.
  const stackName = mdRows.flatMap(r => r.metadata_parts || []).map(p => text(p.avatar_stack?.text)).find(Boolean) || '';
  const firstText = rows.length >= 2 ? (rows[0][0] || '') : '';
  const v = {
    id, title: text(md.title),
    channelId: findBrowseId(md.image) || findBrowseId(md.metadata) || '',
    channelName: stackName || (VIEW_RE.test(firstText) || AGE_RE.test(firstText) ? '' : firstText),
    avatar: avatarUrl(md.image?.avatar?.image),
    thumb: bestThumb(x.content_image?.image, id),
    duration: (badges.find(b => /^\d+(:\d{1,2}){1,2}$/.test(b.text)) || {}).text || '',
    views: parts.find(p => VIEW_RE.test(p) && !AGE_RE.test(p)) || '',
    age: parts.find(p => AGE_RE.test(p)) || '',
    live: badges.some(b => /LIVE/i.test(b.text) || /LIVE/.test(b.style)),
    upcoming: badges.some(b => /UPCOMING|PREMIERE/i.test(b.text) || /UPCOMING/.test(b.style)),
    members: badges.some(b => MEMBERS_RE.test(b.text) || /MEMBERS/.test(b.style)),
  };
  return finish(v);
}

function parseClassic(x) {
  const id = x.video_id || x.id;
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  const badges = (x.badges || []).map(b => text(b.label || b.text));
  const members = badges.some(b => MEMBERS_RE.test(b)) || (x.badges || []).some(b => /MEMBERS/.test(b.style || ''));
  const v = {
    id, title: text(x.title),
    channelId: x.author?.id && x.author.id !== 'N/A' ? x.author.id : '',
    channelName: x.author?.name && x.author.name !== 'N/A' ? x.author.name : '',
    avatar: avatarUrl(x.author?.thumbnails),
    thumb: bestThumb(x.thumbnails, id),
    duration: x.duration?.text || text(x.length_text) || '',
    lengthSeconds: Number(x.duration?.seconds) || 0,
    views: text(x.short_view_count) || text(x.view_count),
    age: text(x.published),
    live: !!x.is_live || badges.some(b => /LIVE/i.test(b)),
    upcoming: !!(x.is_upcoming || x.upcoming),
    members,
  };
  if (v.duration === 'N/A') v.duration = '';
  return finish(v);
}

function parseShort(x) {
  const id = x.on_tap?.payload?.videoId || x.video_id || x.id || (x.entity_id || '').replace(/^shorts-shelf-item-/, '');
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  return finish({
    id, title: text(x.overlay_metadata?.primary_text) || text(x.title),
    channelId: '', channelName: '', avatar: '',
    thumb: bestThumb(x.thumbnail || x.thumbnails, id),
    duration: '', views: text(x.overlay_metadata?.secondary_text) || text(x.views), age: '',
    short: true,
  });
}

export function parseItem(x) {
  if (!x || typeof x !== 'object') return null;
  try {
    if (x.type === 'LockupView') return parseLockup(x);
    if (x.type === 'ShortsLockupView' || x.type === 'ReelItem') return parseShort(x);
    if (VIDEO_TYPES.has(x.type)) return parseClassic(x);
  } catch (err) {
    console.error(`normalize: ${x.type}: ${err.message}`);
  }
  return null;
}

// Walk any parsed response and collect every video in it, in order.
export function collectVideos(root, limit = 500) {
  const out = [];
  const seen = new Set();
  const visited = new WeakSet();
  const walk = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 40 || out.length >= limit) return;
    if (visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) { for (const v of node) walk(v, depth + 1); return; }
    if (VIDEO_TYPES.has(node.type)) {
      const v = parseItem(node);
      if (v && !seen.has(v.id)) { seen.add(v.id); out.push(v); }
      if (v || node.type !== 'LockupView') return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'parent' || k === 'memo' || k === 'page' || k === 'actions') continue;
      walk(v, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}

// Softens ALL-CAPS words and runs of !!!/??? (FreeTube's "titles without
// excessive capitalisation"). Used by the browser too.
export function calmTitle(t) {
  return String(t || '')
    .replace(/([!?])\1+/g, '$1')
    .replace(/\b([A-Z][A-Z'’]{3,})\b/g, w => w[0] + w.slice(1).toLowerCase());
}

// Channel tiles (featured channels on a channel's Home tab): id, name, picture, subscribers.
export function collectChannels(root, limit = 100) {
  const out = [];
  const seen = new Set();
  const visited = new WeakSet();
  const walk = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 30 || out.length >= limit || visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) { for (const v of node) walk(v, depth + 1); return; }
    if (node.type === 'GridChannel' || node.type === 'Channel') {
      const id = node.author?.id || node.id;
      if (/^UC[\w-]{22}$/.test(id || '') && !seen.has(id)) {
        seen.add(id);
        const pic = node.author?.thumbnails?.[0]?.url || '';
        out.push({ id, name: node.author?.name || '', avatar: (pic.startsWith('//') ? `https:${pic}` : pic).replace(/=s\d+-/, '=s176-'),
          subscribers: text(node.subscribers || node.subscriber_count), videos: text(node.video_count) });
      }
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'parent' || k === 'memo' || k === 'page' || k === 'actions') continue;
      walk(v, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}

// Playlists and podcasts (YouTube's LockupView with a PLAYLIST/PODCAST content type).
export function collectPlaylists(root, limit = 200) {
  const out = [];
  const seen = new Set();
  const visited = new WeakSet();
  const walk = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 40 || out.length >= limit || visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) { for (const v of node) walk(v, depth + 1); return; }
    if (node.type === 'LockupView' && /PLAYLIST|PODCAST|STATION/.test(node.content_type || '') && /^[\w-]{10,64}$/.test(node.content_id || '')) {
      if (!seen.has(node.content_id)) {
        seen.add(node.content_id);
        const img = node.content_image?.primary_thumbnail?.image || node.content_image?.image || [];
        const pic = [...img].sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.url || '';
        const badge = (node.content_image?.primary_thumbnail?.overlays || node.content_image?.overlays || [])
          .flatMap(o => o?.badges || []).map(b => text(b.text)).find(Boolean) || '';
        out.push({ id: node.content_id, title: text(node.metadata?.title), thumb: pic.startsWith('//') ? `https:${pic}` : pic,
          count: badge, podcast: node.content_type === 'PODCAST' || /episode/i.test(badge) });
      }
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'parent' || k === 'memo' || k === 'page' || k === 'actions') continue;
      walk(v, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}
