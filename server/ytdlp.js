// Fallback player (owner, Dec 4, 2026): when an uploader does not allow YouTube's embedded
// player, the watch page plays the video through yt-dlp on this machine instead.
//
// How it works:
//   1. yt-dlp (the app's own copy, installed from yt-dlp's GitHub releases by install.sh and
//      kept current by a root timer) finds the video's HLS playlist: picture and sound in
//      pieces of a few seconds each.
//   2. The browser asks this app for the playlist and for each piece. The app fetches them from
//      YouTube and passes them straight on. Nothing is written to disk: every piece goes through
//      memory only, and nginx is told not to buffer or log these requests.
// The playlist addresses YouTube hands out work only from the address that asked for them and
// expire after a few hours, which is also why the pieces go through this machine.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import * as store from './store.js';

export const BIN = process.env.LIBREHOST_YT_YTDLP || '/usr/local/lib/librehost-yt/yt-dlp';
const VID = /^[\w-]{11}$/;
const LOOKUP_TIMEOUT = 60e3;
const MAX_CACHED = 30;
// After a failed lookup, ask root's yt-dlp updater to run, at most this often.
const UPDATE_ASK_EVERY = 6 * 3600e3;

// ---- is it there? ----
export function available() { try { fs.accessSync(BIN, fs.constants.X_OK); return true; } catch { return false; } }

// ---- finding the playlist ----
const cache = new Map();   // id -> { master, expires, duration }
const pending = new Map(); // id -> Promise (one lookup per video, however many ask at once)

// The playlist address carries its expiry: .../expire/1796418685/...
export function expiryOf(url) {
  const m = /\/expire\/(\d{9,11})\//.exec(url) || /[?&]expire=(\d{9,11})/.exec(url);
  return m ? Number(m[1]) * 1000 : Date.now() + 3600e3;
}

// From yt-dlp's JSON: the HLS master playlist (all qualities plus the sound tracks).
export function pickMaster(info) {
  const f = (info?.formats || []).find(x => x.protocol?.startsWith('m3u8') && x.manifest_url);
  return f ? f.manifest_url : null;
}

// yt-dlp's own words are technical; keep the useful part of the last ERROR line.
export function plainError(stderr) {
  const line = String(stderr || '').split('\n').filter(l => l.startsWith('ERROR:')).pop() || '';
  const msg = line.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?([\w-]{11}:\s*)?/, '').trim();
  if (/sign in to confirm/i.test(msg)) return 'YouTube asked yt-dlp to sign in to prove it is not a bot. This usually passes after a while.';
  if (/private video/i.test(msg)) return 'This video is private.';
  if (/(not available|unavailable|removed)/i.test(msg)) return 'YouTube says this video is not available.';
  if (/age/i.test(msg) && /confirm|restricted/i.test(msg)) return 'This video is age-restricted, and yt-dlp cannot play it without a YouTube login.';
  return msg ? `yt-dlp said: ${msg.slice(0, 300)}` : 'yt-dlp could not read this video.';
}

function askForUpdate() {
  const file = path.join(store.DATA_DIR, 'ytdlp-update-request');
  const stamp = path.join(store.DATA_DIR, 'ytdlp-update-asked');
  try {
    const last = fs.existsSync(stamp) ? fs.statSync(stamp).mtimeMs : 0;
    if (Date.now() - last < UPDATE_ASK_EVERY) return;
    fs.writeFileSync(stamp, '');
    fs.writeFileSync(file, `${new Date().toISOString()}\n`);
  } catch { /* the updater still runs every night */ }
}

function runLookup(id) {
  return new Promise((resolve, reject) => {
    // No cache folder (the app may only write its data folder), node answers YouTube's
    // JavaScript challenge, and never a whole playlist when a link happens to carry one.
    const args = ['-J', '--no-cache-dir', '--no-warnings', '--no-playlist', '--js-runtimes', 'node',
      '--', `https://www.youtube.com/watch?v=${id}`];
    const p = spawn(BIN, args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: LOOKUP_TIMEOUT, env: { ...process.env, HOME: store.DATA_DIR } });
    const out = []; let err = ''; let size = 0;
    p.stdout.on('data', d => { size += d.length; if (size < 64e6) out.push(d); });
    p.stderr.on('data', d => { if (err.length < 20000) err += d; });
    p.on('error', e => reject(Object.assign(new Error(e.code === 'ENOENT' ? 'yt-dlp is not installed on this machine.' : `yt-dlp could not start (${e.code || e.message}).`), { status: 503 })));
    p.on('close', (code, signal) => {
      if (signal) return reject(Object.assign(new Error('yt-dlp took too long to answer. Try again in a moment.'), { status: 504 }));
      if (code !== 0) { askForUpdate(); return reject(Object.assign(new Error(plainError(err)), { status: 502 })); }
      let info;
      try { info = JSON.parse(Buffer.concat(out).toString('utf8')); } catch { return reject(Object.assign(new Error('yt-dlp gave an answer the app could not read.'), { status: 502 })); }
      const master = pickMaster(info);
      if (!master) { askForUpdate(); return reject(Object.assign(new Error('yt-dlp found no playable stream for this video.'), { status: 502 })); }
      resolve({ master, expires: expiryOf(master), duration: Number(info.duration) || 0, live: !!info.is_live });
    });
  });
}

export async function lookup(id) {
  if (!VID.test(id)) throw Object.assign(new Error('That is not a YouTube video ID.'), { status: 400 });
  const hit = cache.get(id);
  // Ten minutes to spare, so a video started near the end of its window can still finish loading.
  if (hit && hit.expires - Date.now() > 10 * 60e3) return hit;
  if (pending.has(id)) return pending.get(id);
  if (!available()) throw Object.assign(new Error('yt-dlp is not installed on this machine, so the fallback player cannot work. Running the installer again puts it back.'), { status: 503 });
  const job = runLookup(id).then(r => {
    cache.delete(id); cache.set(id, r);
    while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value);
    return r;
  }).finally(() => pending.delete(id));
  pending.set(id, job);
  return job;
}

// ---- passing the pieces through ----
// Only YouTube's own video hosts, over HTTPS: the relay can never be pointed anywhere else.
export function allowedUpstream(u) {
  let x;
  try { x = new URL(u); } catch { return false; }
  return x.protocol === 'https:' && !x.username && !x.password && (x.port === '' || x.port === '443')
    && /^([a-z0-9-]+\.)*googlevideo\.com$/.test(x.hostname);
}

const enc = u => Buffer.from(u, 'utf8').toString('base64url');
export function dec(s) { try { return Buffer.from(String(s), 'base64url').toString('utf8'); } catch { return ''; } }
export const relayPath = (id, u) => `/stream/${id}/r/${enc(u)}`;

// Every address in a playlist (plain lines and URI="..." attributes) goes through this app.
// In the master playlist only H.264 qualities are kept: every browser plays them, and small
// machines such as a Raspberry Pi decode them easily.
export function rewritePlaylist(text, id, base) {
  const abs = u => { try { return new URL(u, base).href; } catch { return null; } };
  const lines = String(text).split(/\r?\n/);
  const out = [];
  const isMaster = lines.some(l => l.startsWith('#EXT-X-STREAM-INF'));
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i];
    if (isMaster && l.startsWith('#EXT-X-STREAM-INF')) {
      const codecs = /CODECS="([^"]*)"/.exec(l)?.[1] || '';
      if (codecs && !/avc1/.test(codecs)) { i++; continue; }  // drop this quality and its address line
    }
    if (l.startsWith('#')) {
      l = l.replace(/URI="([^"]+)"/g, (m, u) => { const a = abs(u); return a && allowedUpstream(a) ? `URI="${relayPath(id, a)}"` : m; });
      out.push(l);
    } else if (l.trim()) {
      const a = abs(l.trim());
      if (a && allowedUpstream(a)) out.push(relayPath(id, a));
    } else out.push(l);
  }
  return out.join('\n');
}

const PLAYLIST = /mpegurl/i;

// GET /stream/<id>/master.m3u8 and /stream/<id>/r/<address>
export async function serve(req, res, url) {
  const m = /^\/stream\/([\w-]{11})\/(master\.m3u8|r\/([A-Za-z0-9_-]{20,4000}))$/.exec(url.pathname);
  if (!m) throw Object.assign(new Error('There is nothing at that address.'), { status: 404 });
  const id = m[1];
  let upstream;
  if (m[2] === 'master.m3u8') upstream = (await lookup(id)).master;
  else {
    upstream = dec(m[3]);
    if (!allowedUpstream(upstream)) throw Object.assign(new Error('That address is not one of YouTube’s video servers.'), { status: 400 });
  }
  const ac = new AbortController();
  const stop = () => ac.abort();
  res.on('close', stop);
  const headers = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0' };
  if (req.headers.range && /^bytes=\d*-\d*$/.test(req.headers.range)) headers.Range = req.headers.range;
  // Redirects are followed by hand, a few at most, and each one may only lead to another of
  // YouTube's video servers, so the app never even asks another host.
  let r, at = upstream;
  try {
    for (let hops = 0; ; hops++) {
      r = await fetch(at, { headers, signal: ac.signal, redirect: 'manual' });
      if (r.status < 300 || r.status > 399 || !r.headers.get('location')) break;
      const next = new URL(r.headers.get('location'), at).href;
      r.body?.cancel().catch(() => {});
      if (hops >= 4 || !allowedUpstream(next)) { stop(); throw Object.assign(new Error('YouTube’s video server sent the app somewhere else.'), { status: 502 }); }
      at = next;
    }
  } catch (err) {
    if (ac.signal.aborted && !err.status) return;
    throw err.status ? err : Object.assign(new Error('YouTube’s video server did not answer.'), { status: 502 });
  }
  if (r.status === 403 && m[2] === 'master.m3u8') cache.delete(id);
  if (!r.ok) { stop(); throw Object.assign(new Error(r.status === 403 ? 'YouTube refused this piece of the video. Reloading the page usually fixes it.' : `YouTube’s video server answered ${r.status}.`), { status: 502 }); }
  const type = r.headers.get('content-type') || '';
  const common = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (PLAYLIST.test(type) || m[2] === 'master.m3u8' || /\.m3u8$|\/hls_(variant|playlist)\//.test(new URL(at).pathname)) {
    const text = await r.text();
    if (text.length > 4e6) throw Object.assign(new Error('That playlist is too large.'), { status: 502 });
    const body = rewritePlaylist(text, id, at);
    res.writeHead(200, { ...common, 'Content-Type': 'application/vnd.apple.mpegurl' });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }
  const h = { ...common, 'Content-Type': /^(video|audio)\/[\w.+-]+$/.test(type) ? type : 'application/octet-stream' };
  for (const k of ['content-length', 'content-range', 'accept-ranges']) { const v = r.headers.get(k); if (v) h[k] = v; }
  res.writeHead(r.status, h);
  if (req.method === 'HEAD' || !r.body) { stop(); res.end(); return; }
  // Straight through: each chunk is handed on as it arrives and then dropped.
  Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res);
}

export function forget() { cache.clear(); }
