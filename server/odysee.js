// Odysee channels (owner, Nov 30, 2026), read through Odysee's public API (the one its own website
// uses, no account): a channel's newest videos, its picks for Home, a video's details. Videos play
// in Odysee's embedded player. If Odysee changes, only the Odysee part stops working.
import { ODYSEE_CHANNEL, ODYSEE_VIDEO, cleanSiteImage } from './ids.js';
import { err, getJson, lengthText, textRuns, smallCache } from './sitekit.js';

const API = 'https://api.na-backend.odysee.com/api/v1/proxy';
const SITE = 'Odysee';
export const LABEL = SITE;
const call = async (method, params) => {
  const j = await getJson(SITE, `${API}?m=${method}`, { jsonrpc: '2.0', method, params });
  if (j.error) throw err(502, `${SITE} could not answer that request.`);
  return j.result;
};

// Names may hold most characters except these (LBRY's rules).
const NAME = /^[^\s=&#:$@%?;/\\"<>{}|^~[\]`]{1,255}$/;
// Mature content stays out of Home's picks, as Odysee's own front page does.
const MATURE = ['porn', 'porno', 'nsfw', 'mature', 'xxx', 'sex', 'creampie', 'blowjob', 'handjob', 'vagina', 'boobs', 'big boobs', 'big dick', 'pussy', 'cumshot', 'anal', 'hard fucking', 'ass', 'fuck', 'hentai'];

// "https://odysee.com/@Blackpilled:b", "odysee.com/@Cahlen", "lbry://@Cahlen#0" → "@Name" or "@Name:b"
export function parseChannelAddress(input) {
  let s = String(input ?? '').trim();
  if (!/^(https?:\/\/)?(www\.)?odysee\.com\/@|^lbry:\/\/@/i.test(s)) return null;
  s = s.replace(/^(https?:\/\/)?(www\.)?odysee\.com\//i, '').replace(/^lbry:\/\//i, '').split(/[/?]/)[0];
  try { s = decodeURIComponent(s); } catch { return null; }
  const m = /^@([^\s=&#:$@%?;/\\"<>{}|^~[\]`]{1,100})(?:[:#]([0-9a-f]{1,40}))?$/i.exec(s);
  return m ? { url: `lbry://@${m[1]}${m[2] ? `#${m[2].toLowerCase()}` : ''}` } : null;
}
const parts = id => { const m = ODYSEE_CHANNEL.exec(id || ''); if (!m) return null; const [, rest] = id.split('odysee:'); const i = rest.lastIndexOf(':'); return { name: rest.slice(0, i), claim: rest.slice(i + 1) }; };
export function channelUrl(id) { const p = parts(id); return p ? `https://odysee.com/@${encodeURIComponent(p.name.slice(1))}:${p.claim}` : ''; }

// Thumbnails can live anywhere; Odysee's own image service fetches and shrinks them, so the VM
// only ever asks Odysee's servers (and the browser only the VM).
const thumb = (u, size = '640:360') => {
  if (!/^https?:\/\/[^\s]{4,600}$/.test(u || '')) return '';
  // Old pictures at spee.ch: Odysee itself sends those to its player server.
  u = String(u).replace(/^https?:\/\/spee\.ch\//i, 'https://player.odycdn.com/speech/');
  // Always through Odysee's image service at the size it is shown: its own thumbnails are often
  // 1920 pixels wide (about five times the bytes), and other hosts (thumbnails.lbry.com sends no
  // image type, for one) come back as a proper image this way.
  if (/^https:\/\/thumbnails\.odycdn\.com\/optimize\//i.test(u)) return cleanSiteImage(u);
  return `https://thumbnails.odycdn.com/optimize/s:${size}/quality:85/plain/${u}`;
};

// A channel's id from Odysee's answer (its name starts with "@").
const ODYSEE_ID = it => ODYSEE_CHANNEL.test(`odysee:${it.name}:${it.claim_id}`) ? `odysee:${it.name}:${it.claim_id}` : '';

export function toVideo(it, chId) {
  if (!/^[0-9a-f]{40}$/.test(it?.claim_id || '') || !NAME.test(it.name || '')) return null;
  const v = it.value || {};
  const secs = Math.round(Number(v.video?.duration) || 0);
  const released = (Number(v.release_time) || Number(it.timestamp) || 0) * 1000;
  const ch = it.signing_channel;
  return {
    id: `odysee:${it.claim_id}`, source: 'odysee', embed: `${it.name}:${it.claim_id}`,
    url: `https://odysee.com/${encodeURIComponent(it.name)}:${it.claim_id}`,
    title: String(v.title || it.name).slice(0, 300),
    channelId: chId || (ch ? ODYSEE_ID(ch) : ''),
    channelName: String(ch?.value?.title || ch?.name || '').slice(0, 120),
    avatar: thumb(ch?.value?.thumbnail?.url, '176:176'), thumb: thumb(v.thumbnail?.url),
    duration: lengthText(secs), lengthSeconds: secs, views: '',
    published: released, age: '', live: false, upcoming: released > Date.now() + 60000, short: false,
    // A video with a price can't play without paying on Odysee: treated like members-only.
    members: Number(v.fee?.amount) > 0,
  };
}

async function videosOf(chId, claim, page = 1, withMore = false) {
  const r = await call('claim_search', { channel_ids: [claim], order_by: ['release_time'], page_size: 30, page, claim_type: ['stream'], stream_types: ['video'], has_source: true });
  const videos = (r?.items || []).map(it => toVideo(it, chId)).filter(Boolean);
  return withMore ? { videos, more: page < (Number(r?.total_pages) || 0) } : videos;
}

// Adding a channel by its address: Odysee resolves it to the channel's own id.
export async function add(input) {
  const a = parseChannelAddress(input);
  if (!a) throw err(400, 'That is not an Odysee channel address. It looks like odysee.com/@Name.');
  const r = await call('resolve', { urls: [a.url] });
  const c = r?.[a.url];
  if (!c || c.error || c.value_type !== 'channel') throw err(404, 'Odysee has no channel at that address.');
  const id = ODYSEE_ID(c);
  if (!id) throw err(502, 'Odysee sent a channel this app could not read.');
  return { id, name: String(c.value?.title || c.name).slice(0, 120), avatar: thumb(c.value?.thumbnail?.url, '176:176'), videos: await videosOf(id, c.claim_id) };
}

// The background check: newest videos, and the channel's name and picture when they changed.
export async function channel(id) {
  const p = parts(id);
  if (!p) throw err(400, 'That is not an Odysee channel.');
  const r = await call('claim_search', { claim_ids: [p.claim], page_size: 1 });
  const c = r?.items?.[0];
  return { id, name: String(c?.value?.title || p.name).slice(0, 120), avatar: thumb(c?.value?.thumbnail?.url, '176:176'), videos: await videosOf(id, p.claim) };
}

// Home: Odysee's trending videos of the week (English, one per channel, no mature tags). The same
// for everyone, not personal.
export async function picks() {
  const r = await call('claim_search', { order_by: ['trending_group', 'trending_mixed'], page_size: 24, claim_type: ['stream'], stream_types: ['video'], has_source: true,
    fee_amount: '<=0', any_languages: ['en'], not_tags: MATURE, release_time: `>${Math.floor(Date.now() / 1000 - 7 * 86400)}`, limit_claims_per_channel: 1 });
  return (r?.items || []).map(it => toVideo(it)).filter(Boolean);
}

// One video's details and description (one API request, kept an hour).
const cache = smallCache();
const details = claim => cache(claim, async () => (await call('claim_search', { claim_ids: [claim], page_size: 1 }))?.items?.[0] || null);
export async function description(v) {
  const claim = (ODYSEE_VIDEO.exec(v?.id || '') || [])[0]?.slice(7);
  if (!claim) return [];
  try { return textRuns((await details(claim))?.value?.description || ''); } catch { return []; }
}
export async function videoInfo(id) {
  const claim = ODYSEE_VIDEO.test(id || '') ? id.slice(7) : '';
  const it = claim && await details(claim);
  const v = it && toVideo(it);
  if (!v) throw err(404, 'Odysee says this video does not exist any more.');
  return v;
}
export const player = v => `https://odysee.com/$/embed/${encodeURIComponent(v.embed.split(':')[0])}:${v.embed.split(':')[1]}`;

// A link pasted into the top bar (owner, Dec 1, 2026): a channel opens its page in the app, a video
// its watch page; Odysee resolves either in one request. Returns null for anything that is not an
// Odysee link. "odysee.com/@Chan:3/some-video:a" is "lbry://@Chan#3/some-video#a" to Odysee.
export async function open(input) {
  const s = String(input ?? '').trim();
  if (!/^(https?:\/\/)?(www\.)?odysee\.com\/[^\s]+$/i.test(s)) return null;
  const a = parseChannelAddress(s);
  let path = s.replace(/^(https?:\/\/)?(www\.)?odysee\.com\//i, '').split(/[?#]/)[0].replace(/\/$/, '');
  try { path = decodeURIComponent(path); } catch { return null; }
  const segs = path.split('/');
  const video = segs.length === 2 ? segs : !a && segs.length === 1 && !segs[0].startsWith('$') ? segs : null;
  if (!video && !a) return null;
  if (!video) {
    const r = await call('resolve', { urls: [a.url] });
    const c = r?.[a.url];
    if (!c || c.error || c.value_type !== 'channel' || !ODYSEE_ID(c)) throw err(404, 'Odysee has no channel at that address.');
    return { kind: 'channel', id: ODYSEE_ID(c) };
  }
  if (!video.every(x => /^@?[^\s=&#$@%?;/\\"<>{}|^~[\]`]{1,255}$/.test(x.replace(/[:#][0-9a-f]{1,40}$/i, '')))) return null;
  // A video's own id is enough on its own, so "@Channel:x/name:id" resolves as "name#id".
  const last = video[video.length - 1];
  const url = `lbry://${(/:[0-9a-f]{40}$/i.test(last) ? [last] : video).map(x => x.replace(/:([0-9a-f]{1,40})$/i, '#$1')).join('/')}`;
  const r = await call('resolve', { urls: [url] });
  const it = r?.[url];
  if (!it || it.error) throw err(404, 'Odysee has no video at that address.');
  if (it.value_type === 'channel') return ODYSEE_ID(it) ? { kind: 'channel', id: ODYSEE_ID(it) } : null;
  const v = toVideo(it);
  if (!v) throw err(404, 'Odysee has no video at that address.');
  return { kind: 'video', video: v };
}

// A channel's page inside the app (owner, Nov 30, 2026): its details and 30 videos per page.
export async function channelPage(id, page = 1) {
  const p = parts(id);
  if (!p) throw err(400, 'That is not an Odysee channel.');
  const [info, list] = await Promise.all([
    call('claim_search', { claim_ids: [p.claim], page_size: 1 }).then(r => r?.items?.[0] || null),
    videosOf(id, p.claim, page, true),
  ]);
  const v = info?.value || {};
  return { id, name: String(v.title || p.name).slice(0, 120), avatar: thumb(v.thumbnail?.url, '176:176'), banner: thumb(v.cover?.url, '1280:320'),
    description: textRuns(v.description || ''), followers: '', url: channelUrl(id), videos: list.videos, more: list.more };
}
