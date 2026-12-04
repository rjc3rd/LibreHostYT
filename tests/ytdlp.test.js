import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.js';
import * as y from '../server/ytdlp.js';

const ID = '0U9UEWLaEC8';
const GV = 'https://rr1---sn-abc.googlevideo.com/videoplayback/id/1/itag/136/expire/1796418685/x';
const MAN = 'https://manifest.googlevideo.com/api/manifest/hls_playlist/expire/1796418685/ei/x/itag/232/file/index.m3u8';

test('the relay only reaches YouTube’s video servers over HTTPS', () => {
  for (const u of [GV, MAN, 'https://googlevideo.com/x', 'https://a.b.googlevideo.com:443/x']) assert.equal(y.allowedUpstream(u), true, u);
  for (const u of ['http://rr1.googlevideo.com/x', 'https://evil.com/x', 'https://googlevideo.com.evil.com/x', 'https://evilgooglevideo.com/x',
    'https://user:pw@rr1.googlevideo.com/x', 'https://rr1.googlevideo.com:8080/x', 'file:///etc/passwd', 'https://127.0.0.1/x', '', 'junk'])
    assert.equal(y.allowedUpstream(u), false, u);
});

test('relay addresses go there and back unchanged', () => {
  const p = y.relayPath(ID, GV);
  assert.match(p, /^\/stream\/0U9UEWLaEC8\/r\/[A-Za-z0-9_-]+$/);
  assert.equal(y.dec(p.split('/r/')[1]), GV);
});

test('master playlist: H.264 qualities kept, the rest dropped, every address through the app', () => {
  const master = [
    '#EXTM3U',
    `#EXT-X-MEDIA:URI="${MAN}",TYPE=AUDIO,GROUP-ID="234",NAME="English"`,
    '#EXT-X-STREAM-INF:BANDWIDTH=2568901,CODECS="avc1.4D401F,mp4a.40.2",RESOLUTION=1280x720,AUDIO="234"',
    MAN,
    '#EXT-X-STREAM-INF:BANDWIDTH=976408,CODECS="vp09.00.21.08,mp4a.40.2",RESOLUTION=640x360,AUDIO="234"',
    MAN.replace('232', '605'),
    '#EXT-X-STREAM-INF:BANDWIDTH=1,CODECS="avc1.4D401E",RESOLUTION=640x360',
    'https://evil.example.com/steal.m3u8',
  ].join('\n');
  const out = y.rewritePlaylist(master, ID, MAN);
  assert.equal((out.match(/STREAM-INF/g) || []).length, 2);
  assert.doesNotMatch(out, /vp09/);
  assert.doesNotMatch(out, /googlevideo|evil\.example/);   // no outside address is left in it
  assert.match(out, /URI="\/stream\/0U9UEWLaEC8\/r\//);
});

test('media playlist: relative addresses are resolved before they are relayed', () => {
  const text = ['#EXTM3U', '#EXT-X-MAP:URI="init.mp4"', '#EXTINF:5.1,', 'seg1.ts', '#EXTINF:5.1,', GV, '#EXT-X-ENDLIST'].join('\n');
  const out = y.rewritePlaylist(text, ID, 'https://rr1---sn-abc.googlevideo.com/dir/index.m3u8').split('\n');
  assert.equal(y.dec(out[1].match(/\/r\/([^"]+)"/)[1]), 'https://rr1---sn-abc.googlevideo.com/dir/init.mp4');
  assert.equal(y.dec(out[3].split('/r/')[1]), 'https://rr1---sn-abc.googlevideo.com/dir/seg1.ts');
  assert.equal(out.at(-1), '#EXT-X-ENDLIST');
});

test('expiry is read from the playlist address', () => {
  assert.equal(y.expiryOf(MAN), 1796418685000);
  assert.equal(y.expiryOf('https://x.googlevideo.com/v?expire=1796418685&a=1'), 1796418685000);
  assert.ok(y.expiryOf('https://x.googlevideo.com/v') > Date.now());
});

test('the HLS master playlist is picked from yt-dlp’s answer', () => {
  assert.equal(y.pickMaster({ formats: [{ protocol: 'https', url: GV }, { protocol: 'm3u8_native', manifest_url: MAN }] }), MAN);
  assert.equal(y.pickMaster({ formats: [{ protocol: 'https', url: GV }] }), null);
  assert.equal(y.pickMaster(null), null);
});

test('yt-dlp errors become plain words', () => {
  assert.match(y.plainError('WARNING: x\nERROR: [youtube] 0U9UEWLaEC8: Sign in to confirm you’re not a bot.'), /not a bot/);
  assert.equal(y.plainError('ERROR: [youtube] 0U9UEWLaEC8: Private video. Sign in if you have access'), 'This video is private.');
  assert.equal(y.plainError('ERROR: [youtube] 0U9UEWLaEC8: Video unavailable'), 'YouTube says this video is not available.');
  assert.equal(y.plainError(''), 'yt-dlp could not read this video.');
  assert.match(y.plainError('ERROR: [youtube] 0U9UEWLaEC8: Something new'), /^yt-dlp said: Something new$/);
});

test('a wrong video ID is refused before yt-dlp runs', async () => {
  await assert.rejects(y.lookup('../../etc'), /not a YouTube video ID/);
  await assert.rejects(y.lookup('-oProxyCmd=x'), /not a YouTube video ID/);
});

// Bug check, Dec 4, 2026: redirects used to be followed first and checked afterwards, so the VM
// could be made to ask another address once. Now each hop is checked before it is asked.
test('the relay follows a redirect only to another of YouTube’s video servers', async () => {
  const realFetch = globalThis.fetch;
  const A = 'https://r1.googlevideo.com/videoplayback?a=1', B = 'https://r2.googlevideo.com/videoplayback?b=1';
  const asked = [];
  const run = async (routes) => {
    asked.length = 0;
    globalThis.fetch = async u => { asked.push(u); const r = routes[u] || {}; return new Response('piece', { status: r.status ?? 200, headers: r.headers ?? { 'content-type': 'video/mp4' } }); };
    const res = { headersSent: false, code: 0, writeHead(c) { this.code = c; this.headersSent = true; }, end() {}, write() { return true; }, on() { return this; }, once() { return this; }, emit() { return false; }, removeListener() { return this; } };
    await y.serve({ headers: {}, method: 'GET' }, res, new URL(`http://x${y.relayPath(ID, A)}`));
    return res.code;
  };
  try {
    assert.equal(await run({ [A]: { status: 302, headers: { location: B } } }), 200);
    assert.deepEqual(asked, [A, B]);
    await assert.rejects(run({ [A]: { status: 302, headers: { location: 'http://127.0.0.1:8080/api/state' } } }), /somewhere else/);
    assert.deepEqual(asked, [A]);
    await assert.rejects(run({ [A]: { status: 302, headers: { location: B } }, [B]: { status: 302, headers: { location: A } } }), /somewhere else/);
    assert.equal(asked.length, 5);
  } finally { globalThis.fetch = realFetch; }
});
