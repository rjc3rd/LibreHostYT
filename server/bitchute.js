// BitChute channels (owner, Nov 30, 2026), read through BitChute's public API (the one its own
// website uses, no account): a channel's newest videos, its picks for Home, a video's details.
// Videos play in BitChute's embedded player. If BitChute changes, only the BitChute part stops.
import { BITCHUTE_CHANNEL, BITCHUTE_VIDEO, cleanSiteImage } from './ids.js';
import { err, getJson, seconds, viewsText, textRuns, smallCache } from './sitekit.js';

const API = 'https://api.bitchute.com/api/beta';
const SITE = 'BitChute';
export const LABEL = SITE;
const post = (path, body) => getJson(SITE, `${API}/${path}`, body);
const ID = /^[A-Za-z0-9]{6,20}$/;
const SLUG = /^[A-Za-z0-9_-]{1,80}$/;

// "https://www.bitchute.com/channel/jjack/", "old.bitchute.com/channel/EsSVjLui2aGL" → "jjack"
export function parseChannelAddress(input) {
  const m = /^(?:https?:\/\/)?(?:www\.|old\.)?bitchute\.com\/channel\/([A-Za-z0-9_-]{1,80})\/?(?:[?#].*)?$/i.exec(String(input ?? '').trim());
  return m ? { slug: m[1] } : null;
}
export function channelUrl(id) { return BITCHUTE_CHANNEL.test(id || '') ? `https://www.bitchute.com/channel/${id.split(':')[2]}/` : ''; }

function toVideo(o, chId, chName, chPic) {
  if (!ID.test(o?.video_id || '')) return null;
  const ch = o.channel || {};
  const channelId = chId || (ID.test(ch.channel_id || '') ? `bitchute:c:${ch.channel_id}` : '');
  const secs = seconds(o.duration);
  return {
    id: `bitchute:${o.video_id}`, source: 'bitchute', embed: o.video_id, url: `https://www.bitchute.com/video/${o.video_id}/`,
    title: String(o.video_name || '').slice(0, 300),
    channelId, channelName: String(chName || ch.channel_name || '').slice(0, 120), avatar: cleanSiteImage(chPic || ch.thumbnail_url),
    thumb: cleanSiteImage(o.thumbnail_url), duration: secs ? String(o.duration) : '', lengthSeconds: secs,
    views: Number.isFinite(o.view_count) ? viewsText(o.view_count) : '',
    published: Date.parse(o.date_published || '') || 0, age: '',
    live: false, upcoming: false, short: false, members: false,
  };
}

async function videosOf(id, name, pic, offset = 0) {
  const r = await post('channel/videos', { channel_id: id.split(':')[2], offset, limit: 30 });
  return (r?.videos || []).map(o => toVideo(o, id, name, pic)).filter(Boolean);
}
async function details(slugOrId) {
  if (!SLUG.test(slugOrId || '')) throw err(400, 'That is not a BitChute channel address. It looks like bitchute.com/channel/Name.');
  let c;
  try { c = await post('channel', { channel_id: slugOrId }); }
  catch (e) { throw e.status === 404 ? err(404, 'BitChute has no channel at that address.') : e; }
  if (!ID.test(c?.channel_id || '')) throw err(404, 'BitChute has no channel at that address.');
  return { id: `bitchute:c:${c.channel_id}`, name: String(c.channel_name || slugOrId).slice(0, 120), avatar: cleanSiteImage(c.thumbnail_url),
    about: String(c.description || ''), subscribers: Number.isFinite(c.subscriber_count) ? c.subscriber_count : null };
}

// Adding a channel by its address: BitChute turns its short name into the channel's own id.
export async function add(input) {
  const a = parseChannelAddress(input);
  if (!a) throw err(400, 'That is not a BitChute channel address. It looks like bitchute.com/channel/Name.');
  const { about: _a, subscribers: _s, ...c } = await details(a.slug);
  return { ...c, videos: await videosOf(c.id, c.name, c.avatar) };
}
export async function channel(id) {
  if (!BITCHUTE_CHANNEL.test(id || '')) throw err(400, 'That is not a BitChute channel.');
  const { about: _a, subscribers: _s, ...c } = await details(id.split(':')[2]);
  return { ...c, videos: await videosOf(id, c.name, c.avatar) };
}
// A channel's page inside the app (owner, Nov 30, 2026): its details and 30 videos per page.
export async function channelPage(id, page = 1) {
  if (!BITCHUTE_CHANNEL.test(id || '')) throw err(400, 'That is not a BitChute channel.');
  const c = await details(id.split(':')[2]);
  const videos = await videosOf(id, c.name, c.avatar, (page - 1) * 30);
  return { id, name: c.name, avatar: c.avatar, banner: '', description: textRuns(c.about),
    followers: c.subscribers == null ? '' : `${viewsText(c.subscribers)} subscribers`, url: channelUrl(id), videos, more: videos.length === 30 };
}

// Home: BitChute's trending videos of the week (its "normal" ones; the same for everyone).
export async function picks() {
  const r = await post('videos', { selection: 'trending-week', offset: 0, limit: 24, advertisable: true });
  return (r?.videos || []).filter(o => !o.sensitivity_id || o.sensitivity_id === 'normal').map(o => toVideo(o)).filter(Boolean);
}

// One video's details and description (one API request, kept an hour).
const cache = smallCache();
const video = vid => cache(vid, () => post('video', { video_id: vid }));
export async function description(v) {
  if (!BITCHUTE_VIDEO.test(v?.id || '')) return [];
  try { return textRuns((await video(v.id.slice(9)))?.description || ''); } catch { return []; }
}
export async function videoInfo(id, old = {}) {
  if (!BITCHUTE_VIDEO.test(id || '')) throw err(404, 'This BitChute video could not be found.');
  const o = await video(id.slice(9));
  const v = toVideo(o || {}, old.channelId || '', old.channelName || o?.channel?.channel_name || '');
  if (!v) throw err(404, 'BitChute says this video does not exist any more.');
  return v;
}
export const player = v => `https://www.bitchute.com/embed/${v.embed}/`;

// A link pasted into the top bar (owner, Dec 1, 2026): a channel opens its page in the app, a video
// its watch page; one request either way. Returns null for anything that is not a BitChute link.
const VIDEO_LINK = /^(?:https?:\/\/)?(?:www\.|old\.)?bitchute\.com\/(?:video|embed)\/([A-Za-z0-9]{6,20})\/?(?:[?#].*)?$/i;
export async function open(input) {
  const a = parseChannelAddress(input);
  if (a) return { kind: 'channel', id: (await details(a.slug)).id };
  const m = VIDEO_LINK.exec(String(input ?? '').trim());
  if (!m) return null;
  const o = await video(m[1]);
  const v = toVideo(o || {});
  if (!v) throw err(404, 'BitChute says this video does not exist any more.');
  return { kind: 'video', video: v };
}
