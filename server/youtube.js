// Everything that talks to YouTube. Reads public page data the way FreeTube's
// "Local API" does (youtubei.js). Never downloads or proxies video streams:
// the browser plays videos through YouTube's own embedded player.
import { Innertube, Parser } from 'youtubei.js';
import { collectVideos, collectChannels, collectPlaylists, text, secondsToDuration } from './normalize.js';
import * as store from './store.js';

let client = null;
let clientPromise = null;

export async function yt() {
  if (client) return client;
  if (!clientPromise) {
    clientPromise = (async () => {
      const saved = store.load('visitor', {});
      const opts = { retrieve_player: false, lang: 'en', location: (store.load('settings', {}).region || 'US') };
      if (saved.visitorData) opts.visitor_data = saved.visitorData;
      const c = await Innertube.create(opts);
      const vd = c.session.context.client.visitorData;
      if (vd && vd !== saved.visitorData) store.save('visitor', { visitorData: vd, createdAt: saved.createdAt || Date.now() });
      client = c;
      return c;
    })().finally(() => { clientPromise = null; });
  }
  return clientPromise;
}

// Region changed in Settings: the next request starts a new client with the new
// region (same visitor identity). Cached suggestions were for the old region.
export function resetClient() {
  client = null;
  suggestCache.clear();
}

// "Start fresh": throw away YouTube's visitor identity for this app.
export async function resetVisitor() {
  client = null;
  store.save('visitor', { createdAt: Date.now() });
  await yt();
}

// --- request gate: at most 3 at once, a short gap between starts ---
let active = 0;
let lastStart = 0;
const waiting = [];
async function gate(fn) {
  await new Promise(resolve => { waiting.push(resolve); pump(); });
  try { return await fn(); } finally { active--; pump(); }
}
function pump() {
  if (!waiting.length || active >= 3) return;
  const wait = Math.max(0, lastStart + 250 - Date.now());
  if (wait) { setTimeout(pump, wait); return; }
  active++; lastStart = Date.now();
  waiting.shift()();
  pump();
}

// --- short-lived handles for "load more" (comments, replies, search) ---
const handles = new Map();
function keep(obj) {
  const id = Math.random().toString(36).slice(2, 12);
  handles.set(id, { obj, at: Date.now() });
  if (handles.size > 300) handles.delete(handles.keys().next().value);
  return id;
}
function take(id) {
  const h = handles.get(id);
  if (!h) throw Object.assign(new Error('That list has expired. Reload the page to see it again.'), { status: 410 });
  return h.obj;
}

// --- links inside descriptions and comments ---
function runsOf(t) {
  if (!t) return [];
  const runs = Array.isArray(t.runs) ? t.runs : [{ text: text(t) }];
  return runs.map(r => {
    const out = { text: r.text || '' };
    const ep = r.endpoint;
    const p = ep?.payload || {};
    if (p.url) {
      let url = p.url;
      try {
        const u = new URL(url, 'https://www.youtube.com');
        if (u.pathname === '/redirect' && u.searchParams.get('q')) url = u.searchParams.get('q');
        else url = u.href;
      } catch { /* keep as is */ }
      out.url = url;
    } else if (p.videoId) {
      out.url = `/watch?v=${p.videoId}${p.startTimeSeconds ? `&t=${p.startTimeSeconds}` : ''}`;
    } else if (typeof p.browseId === 'string' && p.browseId.startsWith('UC')) {
      out.url = `/channel/${p.browseId}`;
    } else if (typeof p.browseId === 'string' && p.browseId === 'FEhashtag' && r.text) {
      out.url = `/search?q=${encodeURIComponent(r.text)}`;
    }
    return out;
  });
}

// --- channel videos (feed refresh) ---
const VIDEOS_TAB = 'EgZ2aWRlb3PyBgQKAjoA';

// YouTube's "next batch" bookmark inside a channel's Videos list, as plain text, so the VM can save
// it with the channel's stored list and continue from there later (0.7.0; tested Nov 28, 2026: a
// saved token used in a fresh request returns the next batch and the token after it).
export function nextToken(node, depth = 0) {
  // Only the "continuation item" at the end of the video list counts (Nov 28: other tokens, such
  // as the description panel's or the sort chips', look alike but lead elsewhere).
  if (!node || typeof node !== 'object' || depth > 16) return '';
  if (node.type === 'ContinuationItem') {
    const t = node.endpoint?.payload?.token;
    return typeof t === 'string' && t.length > 40 ? t : '';
  }
  for (const k of Object.keys(node)) {
    if (k === 'header' || k === 'metadata' || k === 'subscribe_button') continue;
    const r = nextToken(node[k], depth + 1);
    if (r) return r;
  }
  return '';
}

// The batch after a saved bookmark: { videos, token } (token '' at the end of the channel).
export async function channelVideosAfter(token) {
  const c = await yt();
  return gate(async () => {
    const res = await c.actions.execute('/browse', { continuation: token, parse: true });
    const node = res.on_response_received_actions ?? res;
    return { videos: collectVideos(node, 60), token: nextToken(node) };
  });
}

export async function channelVideos(channelId) {
  const c = await yt();
  return gate(async () => {
    try {
      const res = await c.actions.execute('/browse', { browseId: channelId, params: VIDEOS_TAB, parse: true });
      const vids = collectVideos(res.contents ?? res, 60);
      if (vids.length) { vids.nextToken = nextToken(res.contents ?? res); return vids; }
    } catch (err) {
      if (/404|not found|does not exist/i.test(err.message)) throw err;
    }
    const ch = await c.getChannel(channelId);
    const tab = await ch.getVideos();
    const vids = collectVideos(tab.videos ?? tab, 60);
    vids.nextToken = nextToken(tab);
    return vids;
  });
}

// Public RSS feed: used only when the normal way fails for a channel.
export async function channelVideosRss(channelId) {
  return gate(async () => {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`);
    if (!r.ok) throw new Error(`RSS ${r.status}`);
    const xml = await r.text();
    const out = [];
    for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const e = m[1];
      const get = re => (re.exec(e) || [])[1] || '';
      const id = get(/<yt:videoId>([\w-]{11})<\/yt:videoId>/);
      if (!id) continue;
      const title = get(/<title>([\s\S]*?)<\/title>/).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      const published = Date.parse(get(/<published>([^<]+)<\/published>/)) || 0;
      const views = get(/<media:statistics views="(\d+)"/);
      out.push({ id, title, channelId, channelName: get(/<name>([\s\S]*?)<\/name>/), avatar: '',
        thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, duration: '', lengthSeconds: 0,
        views: views ? `${Number(views).toLocaleString('en-US')} views` : '', age: '', published,
        live: false, upcoming: false, short: /\/shorts\//.test(e) });
    }
    return out;
  });
}

// --- channel page ---
function findText(node, re, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 14) return '';
  if (Array.isArray(node)) { for (const v of node) { const r = findText(v, re, depth + 1); if (r) return r; } return ''; }
  if (typeof node.text === 'string' && re.test(node.text)) return node.text;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'parent') continue;
    const r = findText(v, re, depth + 1);
    if (r) return r;
  }
  return '';
}

// A channel address by name: youtube.com/@name, /c/name or /user/name → its UC… ID, or null
// when YouTube has no such channel. Names rarely change, so answers are kept (at most 500).
const channelNames = new Map();
export async function resolveChannel(kind, name) {
  const key = `${kind}/${name.toLowerCase()}`;
  if (channelNames.has(key)) return channelNames.get(key);
  const url = `https://www.youtube.com/${kind === '@' ? `@${encodeURIComponent(name)}` : `${kind}/${encodeURIComponent(name)}`}`;
  let id = null;
  try {
    const e = await (await yt()).resolveURL(url);
    const b = e?.payload?.browseId;
    if (typeof b === 'string' && /^UC[\w-]{22}$/.test(b)) id = b;
  } catch (err) {
    // YouTube answers "not found" with an error; anything else (no network) must not be kept.
    if (!/404|not found|NOT_FOUND/i.test(String(err?.message))) throw err;
  }
  if (channelNames.size >= 500) channelNames.delete(channelNames.keys().next().value);
  channelNames.set(key, id);
  return id;
}

export async function channelPage(channelId) {
  const c = await yt();
  return gate(async () => {
    const ch = await c.getChannel(channelId);
    let tab = null;
    try { tab = await ch.getVideos(); } catch { /* channel without a Videos tab */ }
    const md = ch.metadata || {};
    const avatar = (md.avatar || md.thumbnail || [])[0]?.url || '';
    const banner = findImage(ch.header, /banner|yt3\.googleusercontent\.com\/.*=w\d{3,}/);
    return {
      id: md.external_id || channelId,
      name: md.title || '',
      avatar: (avatar.startsWith('//') ? `https:${avatar}` : avatar).replace(/=s\d+-/, '=s176-'),
      banner,
      description: md.description || '',
      subscribers: findText(ch.header, /subscribers?$/i),
      handle: findText(ch.header, /^@/),
      videos: tab ? collectVideos(tab.videos ?? tab, 60) : [],
      more: tab?.has_continuation ? keep(tab) : null,
      nextToken: tab?.has_continuation ? nextToken(tab) : '',
      // YouTube's own sort buttons for the Videos tab (Latest, Popular, Oldest), when it offers them.
      sorts: tab ? sortNames(tab) : [],
      sortFrom: tab ? keep(tab) : null,
      // Which of YouTube's other tabs this channel has (featured channels live on Home).
      tabs: { shorts: !!ch.has_shorts, live: !!ch.has_live_streams, channels: !!ch.has_home,
        playlists: !!ch.has_playlists, podcasts: !!ch.has_podcasts, posts: !!ch.has_community },
      chFrom: keep(ch),
    };
  });
}

// One of a channel's other tabs. `from` is the channel kept by channelPage (fetched
// again if it expired). Videos come with a `more` handle for /channel-more.
export async function channelTab(channelId, tab, from) {
  let ch = from ? handles.get(from)?.obj : null;
  const c = ch ? null : await yt();
  return gate(async () => {
    if (!ch) ch = await c.getChannel(channelId);
    if (tab === 'channels') return { channels: collectChannels((await ch.getHome()).current_tab?.content) };
    if (tab === 'posts') {
      const page = await ch.getCommunity();
      return { posts: (page.posts || []).filter(x => x?.type === 'BackstagePost' || x?.type === 'Post' || x?.type === 'SharedPost').map(postRecord), more: page.has_continuation ? keep(page) : null };
    }
    if (tab === 'playlists' || tab === 'podcasts') {
      const page = tab === 'playlists' ? await ch.getPlaylists() : await ch.getPodcasts();
      return { playlists: collectPlaylists(page.current_tab?.content ?? page), more: page.has_continuation ? keep(page) : null };
    }
    const page = tab === 'shorts' ? await ch.getShorts() : tab === 'live' ? await ch.getLiveStreams() : null;
    if (!page) throw Object.assign(new Error('That channel tab does not exist.'), { status: 400 });
    return { videos: collectVideos(page.videos ?? page, 60), more: page.has_continuation ? keep(page) : null };
  });
}

// Channel posts, read-only: text, pictures, an attached video, poll choices.
function postRecord(p) {
  const imgs = [];
  const seenImg = new Set();
  const walkImg = (n, d = 0) => {
    if (!n || typeof n !== 'object' || d > 8) return;
    if (Array.isArray(n)) { n.forEach(x => walkImg(x, d + 1)); return; }
    if (n.type === 'BackstageImage' && Array.isArray(n.image)) {
      const best = [...n.image].sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.url || '';
      const url = best.startsWith('//') ? `https:${best}` : best;
      if (url && !seenImg.has(url)) { seenImg.add(url); imgs.push(url); }
      return;
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'parent' && k !== 'endpoint') walkImg(v, d + 1);
  };
  walkImg(p.attachment);
  const pic = p.author?.thumbnails?.[0]?.url || '';
  const poll = p.attachment?.type === 'Poll' ? (p.attachment.choices || []).map(ch => text(ch.text || ch)).filter(Boolean) : [];
  return {
    id: p.id || '', authorId: p.author?.id || '', author: p.author?.name || '',
    avatar: pic.startsWith('//') ? `https:${pic}` : pic,
    age: text(p.published), votes: text(p.vote_count),
    content: runsOf(p.content).filter(r => r.text && !(r.text === 'N/A' && !r.url)), images: imgs.slice(0, 10), poll,
    videos: p.attachment ? collectVideos(p.attachment, 2) : [],
  };
}

const SORTS = { latest: 'Latest', popular: 'Popular', oldest: 'Oldest' };
function sortNames(tab) {
  try { return Object.keys(SORTS).filter(k => (tab.filters || []).includes(SORTS[k])); } catch { return []; }
}

// One page of a channel's videos in YouTube's own order. `from` is the Videos tab kept by
// channelPage; if it has expired the tab is fetched again. YouTube decides the page size.
export async function channelSorted(channelId, sort, from) {
  if (!SORTS[sort]) throw Object.assign(new Error('That sort order does not exist.'), { status: 400 });
  let tab = from ? handles.get(from)?.obj : null;
  const c = tab ? null : await yt();
  return gate(async () => {
    if (!tab) tab = await (await c.getChannel(channelId)).getVideos();
    const list = sort === 'latest' && from && handles.has(from) ? tab : await tab.applyFilter(SORTS[sort]);
    return { videos: collectVideos(list.videos ?? list, 60), more: list.has_continuation ? keep(list) : null };
  });
}

function findImage(node, re, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 14) return '';
  if (Array.isArray(node)) { for (const v of node) { const r = findImage(v, re, depth + 1); if (r) return r; } return ''; }
  if (typeof node.url === 'string' && (node.width || 0) >= 1000 && /yt3\./.test(node.url)) return node.url;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'parent') continue;
    const r = findImage(v, re, depth + 1);
    if (r) return r;
  }
  return '';
}

export async function channelMore(handle) {
  const tab = take(handle);
  return gate(async () => {
    const next = await tab.getContinuation();
    const posts = (next.posts || []).filter(x => x?.type === 'BackstagePost' || x?.type === 'Post' || x?.type === 'SharedPost').map(postRecord);
    return { videos: posts.length ? [] : collectVideos(next.videos ?? next, 60), playlists: collectPlaylists(next.contents ?? next), posts, more: next.has_continuation ? keep(next) : null };
  });
}

// --- playlists (and podcasts, which YouTube treats as playlists) ---
export async function playlist(listId) {
  const c = await yt();
  return gate(async () => {
    const pl = await c.getPlaylist(listId);
    const i = pl.info || {};
    return { id: listId, title: text(i.title), count: text(i.total_items), views: text(i.views),
      channelId: i.author?.id || '', channelName: i.author?.name || '', description: text(i.description),
      videos: collectVideos(pl.videos ?? pl, 200), more: pl.has_continuation ? keep(pl) : null };
  });
}

export async function playlistMore(handle) {
  const pl = take(handle);
  return gate(async () => {
    const next = await pl.getContinuation();
    return { videos: collectVideos(next.videos ?? next, 200), more: next.has_continuation ? keep(next) : null };
  });
}

// --- watch page ---
export async function watch(videoId) {
  const c = await yt();
  return gate(async () => {
    const info = await c.getInfo(videoId);
    const b = info.basic_info || {};
    const owner = info.secondary_info?.owner;
    const avatar = owner?.author?.thumbnails?.[0]?.url || '';
    const record = {
      id: videoId,
      title: b.title || text(info.primary_info?.title),
      channelId: b.channel_id || owner?.author?.id || '',
      channelName: b.author || owner?.author?.name || '',
      avatar: avatar.startsWith('//') ? `https:${avatar}` : avatar,
      subscribers: text(owner?.subscriber_count),
      views: Number.isFinite(Number(b.view_count)) && b.view_count != null ? `${Number(b.view_count).toLocaleString('en-US')} views` : text(info.primary_info?.view_count?.view_count),
      published: text(info.primary_info?.published),
      age: text(info.primary_info?.relative_date),
      lengthSeconds: Number(b.duration) || 0,
      duration: secondsToDuration(b.duration),
      likes: b.like_count != null ? Number(b.like_count) : null,
      live: !!b.is_live, upcoming: !!b.is_upcoming,
      embeddable: b.embeddable !== false,
      // Only paying channel members can play it right now ("Members first" opens up later).
      membersOnly: info.playability_status?.status !== 'OK' && (info.playability_status?.error_screen?.offer_id === 'sponsors_only_video' || /members-only/i.test(info.playability_status?.reason || '')),
      description: runsOf(info.secondary_info?.description),
      related: collectVideos(info.watch_next_feed, 40),
    };
    if (record.views === 'N/A') record.views = '';
    // Let YouTube's visitor identity "see" this view so Home can learn.
    info.addToWatchHistory?.().catch(() => {});
    return record;
  });
}

// --- comments ---
function commentRecord(thread) {
  const cm = thread.comment || thread;
  const pic = cm.author?.thumbnails?.[0]?.url || '';
  return {
    id: cm.comment_id,
    author: cm.author?.name || '',
    authorId: cm.author?.id || '',
    avatar: pic.startsWith('//') ? `https:${pic}` : pic,
    owner: !!cm.author_is_channel_owner,
    pinned: !!cm.is_pinned,
    hearted: !!cm.is_hearted,
    age: cm.published_time || '',
    likes: cm.like_count || '',
    replyCount: Number(String(cm.reply_count || '0').replace(/\D/g, '')) || 0,
    content: runsOf(cm.content),
    replies: thread.comment && thread.has_replies ? keep(thread) : null,
  };
}

export async function comments(videoId, sort = 'top') {
  const c = await yt();
  return gate(async () => {
    const list = await c.getComments(videoId, sort === 'new' ? 'NEWEST_FIRST' : 'TOP_COMMENTS');
    return {
      count: text(list.header?.comments_count),
      items: (list.contents || []).map(commentRecord),
      more: list.has_continuation ? keep(list) : null,
    };
  });
}

export async function commentsMore(handle) {
  const list = take(handle);
  return gate(async () => {
    const next = await list.getContinuation();
    return { items: (next.contents || []).map(commentRecord), more: next.has_continuation ? keep(next) : null };
  });
}

export async function replies(handle) {
  const thread = take(handle);
  return gate(async () => {
    const t = thread.replies ? await thread.getContinuation() : await thread.getReplies();
    return { items: (t.replies || []).map(r => commentRecord(r)), more: t.has_continuation ? keep(t) : null };
  });
}

// --- search ---
export async function search(q) {
  const c = await yt();
  return gate(async () => {
    const s = await c.search(q, { type: 'all' });
    return { items: collectVideos(s.results, 60), more: s.has_continuation ? keep(s) : null };
  });
}

// YouTube's suggested searches for what's typed so far (strings only). Small cache so
// retyping the same letters doesn't ask again.
const suggestCache = new Map();
export async function suggest(q) {
  const key = q.toLowerCase();
  const hit = suggestCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.list;
  const c = await yt();
  const list = await gate(async () => (await c.getSearchSuggestions(q)).filter(s => typeof s === 'string').slice(0, 10));
  suggestCache.set(key, { list, at: Date.now() });
  if (suggestCache.size > 200) suggestCache.delete(suggestCache.keys().next().value);
  return list;
}

export async function searchMore(handle) {
  const s = take(handle);
  return gate(async () => {
    const next = await s.getContinuation();
    return { items: collectVideos(next.results, 60), more: next.has_continuation ? keep(next) : null };
  });
}

// --- YouTube's own home page for this app's visitor identity ---
export async function homeFeed() {
  const c = await yt();
  return gate(async () => {
    // youtubei.js can choke on the empty-home "start watching" message, so
    // read the page directly and collect whatever videos it has.
    const res = await c.actions.execute('/browse', { browseId: 'FEwhat_to_watch', parse: true });
    return collectVideos(res.contents ?? res, 80);
  });
}

// --- Explore: YouTube's topic pages (what replaced its Trending page in 2025) ---
// The same for every logged-out visitor in a region. Read section by section (each
// shelf parsed on its own: youtubei.js skips the Music page's sections otherwise).
export const EXPLORE = {
  news: 'UCYfdidRxbB8Qhf0Nx7ioOYw',
  sports: 'UCEgdi0XIXXZ-qJOFPf4JSKw',
  live: 'UC4R8DWoMoI7CAwX8_LjQHig',
  music: 'UC-9-kyTW8ZkZNDHQJ6FgpwQ',
};
export async function explore(topic) {
  const id = EXPLORE[topic];
  if (!id) throw Object.assign(new Error('That Explore topic does not exist.'), { status: 400 });
  const c = await yt();
  return gate(async () => {
    const res = await c.actions.execute('/browse', { browseId: id });
    const shelves = [];
    const walk = (o, d) => {
      if (!o || typeof o !== 'object' || d > 40) return;
      if (Array.isArray(o)) { for (const x of o) walk(x, d + 1); return; }
      const s = o.richShelfRenderer || o.shelfRenderer;
      if (s) { shelves.push(s); return; }
      for (const k in o) walk(o[k], d + 1);
    };
    walk(res.data, 0);
    const sections = [];
    for (const s of shelves) {
      let parsed;
      try { parsed = Parser.parseArray(s.contents || (s.content ? [s.content] : [])); } catch { continue; } // one odd shelf loses only itself
      const videos = collectVideos(parsed, 30), playlists = collectPlaylists(parsed, 30);
      // Raw page data: titles are {runs: [...]} or {simpleText}, not parsed text.
      const title = (s.title?.runs || []).map(r => r.text).join('') || s.title?.simpleText || '';
      if (videos.length || playlists.length) sections.push({ title, videos, playlists });
    }
    return sections;
  });
}
