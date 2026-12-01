import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const ids = await import('../server/ids.js');
const odysee = await import('../server/odysee.js');
const bitchute = await import('../server/bitchute.js');
const sites = await import('../server/sites.js');
const kit = await import('../server/sitekit.js');
const library = await import('../server/library.js');
const settings = await import('../server/settings.js');
const feed = await import('../server/feed.js');
const { upstream } = await import('../server/images.js');

const CLAIM = 'b541d03b30c3fea017280d8ae1758a9f2035f44f';

test('ids for Odysee and BitChute, and which site an id belongs to', () => {
  assert.ok(ids.isChannel(`odysee:@Blackpilled:${CLAIM}`));
  assert.ok(ids.isVideo(`odysee:${CLAIM}`));
  assert.ok(ids.isChannel('bitchute:c:EsSVjLui2aGL'));
  assert.ok(ids.isVideo('bitchute:22ntWgUH3kZC'));
  assert.ok(!ids.isChannel('odysee:@bad/name:abc'));
  assert.ok(!ids.isVideo('bitchute:../../x'));
  assert.equal(ids.siteOf('bitchute:22ntWgUH3kZC'), 'bitchute');
  assert.equal(ids.siteOf(`odysee:${CLAIM}`), 'odysee');
  assert.equal(ids.siteOf('dQw4w9WgXcQ'), 'youtube');
  assert.equal(ids.siteOf('UC' + 'a'.repeat(22)), 'youtube');
});

test('pasted addresses go to the right site', () => {
  assert.equal(sites.byAddress('https://rumble.com/c/ThinkingApeRumble?e9s=x'), 'rumble');
  assert.equal(sites.byAddress('https://odysee.com/@Blackpilled:b'), 'odysee');
  assert.equal(sites.byAddress('odysee.com/@Cahlen'), 'odysee');
  assert.equal(sites.byAddress('lbry://@Cahlen#0'), 'odysee');
  assert.equal(sites.byAddress('https://old.bitchute.com/channel/jjack/'), 'bitchute');
  assert.equal(sites.byAddress('www.bitchute.com/channel/EsSVjLui2aGL'), 'bitchute');
  assert.equal(sites.byAddress('https://www.youtube.com/@someone'), '');
  assert.equal(sites.byAddress('@Cahlen'), '');               // could be YouTube too: a link is needed
  assert.equal(sites.byAddress(''), '');
  assert.deepEqual(odysee.parseChannelAddress('https://odysee.com/@Blackpilled:b/some-video:7'), { url: 'lbry://@Blackpilled#b' });
  assert.equal(odysee.channelUrl(`odysee:@Blackpilled:${CLAIM}`), `https://odysee.com/@Blackpilled:${CLAIM}`);
  assert.equal(bitchute.channelUrl('bitchute:c:EsSVjLui2aGL'), 'https://www.bitchute.com/channel/EsSVjLui2aGL/');
});

test('an Odysee search result becomes a feed video', () => {
  const v = odysee.toVideo({ claim_id: '7c7ec4aa0d9b92ed2ef48d9a061ed93bb1e2b7f5', name: 'INSOMNIA-STREAM', timestamp: 1,
    value: { title: 'Insomnia stream', release_time: '1795932000', video: { duration: 9925 }, thumbnail: { url: 'https://thumbs.odycdn.com/e3.webp' } },
    signing_channel: { name: '@Blackpilled', claim_id: CLAIM, value: { title: 'Black Pilled', thumbnail: { url: 'https://example.org/pic.jpg' } } } });
  assert.equal(v.id, 'odysee:7c7ec4aa0d9b92ed2ef48d9a061ed93bb1e2b7f5');
  assert.equal(v.embed, 'INSOMNIA-STREAM:7c7ec4aa0d9b92ed2ef48d9a061ed93bb1e2b7f5');
  assert.equal(v.channelId, `odysee:@Blackpilled:${CLAIM}`);
  assert.equal(v.duration, '2:45:25');
  assert.equal(v.published, 1795932000000);
  assert.equal(v.thumb, 'https://thumbnails.odycdn.com/optimize/s:640:360/quality:85/plain/https://thumbs.odycdn.com/e3.webp');
  // A picture somewhere else goes through Odysee's own image service, never straight to that host.
  assert.match(v.avatar, /^https:\/\/thumbnails\.odycdn\.com\/optimize\/s:176:176\/quality:85\/plain\/https:\/\/example\.org\/pic\.jpg$/);
  assert.equal(odysee.player(v), 'https://odysee.com/$/embed/INSOMNIA-STREAM:7c7ec4aa0d9b92ed2ef48d9a061ed93bb1e2b7f5');
  assert.equal(odysee.toVideo({ claim_id: 'nothex', name: 'x' }), null);
  assert.equal(odysee.toVideo({ claim_id: '7c7ec4aa0d9b92ed2ef48d9a061ed93bb1e2b7f5', name: 'bad/name' }), null);
  const paid = odysee.toVideo({ claim_id: '7c7ec4aa0d9b92ed2ef48d9a061ed93bb1e2b7f5', name: 'paid', value: { fee: { amount: '5' } } });
  assert.equal(paid.members, true);
});

test('descriptions as plain text become runs with only http(s) links', () => {
  assert.deepEqual(kit.textRuns('Watch https://example.org/a. Then\r\nmore javascript:alert(1)'),
    [{ text: 'Watch ' }, { text: 'https://example.org/a', url: 'https://example.org/a' }, { text: '. Then\nmore javascript:alert(1)' }]);
  assert.deepEqual(kit.textRuns('<p>One &amp; two</p><p>Three<br>four</p>'), [{ text: 'One & two\n\nThree\nfour' }]);
  assert.deepEqual(kit.textRuns(''), []);
  assert.equal(kit.seconds('1:02:03'), 3723);
  assert.equal(kit.seconds('nonsense'), 0);
  assert.equal(kit.viewsText(15672), '16K');
});

test('pictures from Odysee and BitChute only through their own image servers', () => {
  const u = s => upstream(new URL('/img/r?u=' + encodeURIComponent(s), 'http://local'));
  for (const ok of ['https://thumbs.odycdn.com/a.webp', 'https://thumbnails.odycdn.com/optimize/s:640:360/quality:85/plain/https://x.example/a.jpg',
    'https://thumbnails.lbry.com/UCvaHgYcWAAcn5D54w4Dqezg', 'https://static-3.bitchute.com/live/cover_images/a/b_640x360.jpg']) assert.equal(u(ok), ok);
  for (const bad of ['https://odycdn.com.evil.example/a.jpg', 'https://static-3.bitchute.com.evil.example/a.jpg', 'http://thumbs.odycdn.com/a.webp', 'https://www.bitchute.com/a.jpg'])
    assert.equal(u(bad), null);
});

test('each site’s switch hides its channels and stops their checks; subscriptions stay', () => {
  library.subscribe({ id: `odysee:@Blackpilled:${CLAIM}`, name: 'Black Pilled' });
  library.subscribe({ id: 'bitchute:c:EsSVjLui2aGL', name: 'Jjack' });
  const mk = (id, ch, n) => ({ id, source: ch.split(':')[0], embed: id.split(':')[1], url: '', title: `V${n}`, channelId: ch, channelName: '', avatar: '', thumb: '',
    duration: '1:00', lengthSeconds: 60, views: '', published: Date.now() - n * 1000, age: '', live: false, upcoming: false, short: false, members: false });
  feed.fromSite(`odysee:@Blackpilled:${CLAIM}`, [mk('odysee:' + 'a'.repeat(40), `odysee:@Blackpilled:${CLAIM}`, 1)]);
  feed.fromSite('bitchute:c:EsSVjLui2aGL', [mk('bitchute:22ntWgUH3kZC', 'bitchute:c:EsSVjLui2aGL', 2)]);
  const shown = () => feed.build().map(v => v.id).sort();
  assert.deepEqual(shown(), ['bitchute:22ntWgUH3kZC', 'odysee:' + 'a'.repeat(40)]);
  settings.update({ odysee: false });
  assert.deepEqual(shown(), ['bitchute:22ntWgUH3kZC']);
  assert.equal(sites.siteOn('odysee'), false);
  assert.equal(sites.siteOn('youtube'), true);
  settings.update({ odysee: true, bitchute: false });
  assert.deepEqual(shown(), ['odysee:' + 'a'.repeat(40)]);
  assert.equal(library.subscriptions().length, 2);
  settings.update({ bitchute: true });
  const e = library.recordProgress({ id: 'bitchute:22ntWgUH3kZC', t: 0, title: 'V', channelId: 'bitchute:c:EsSVjLui2aGL', thumb: 'https://static-3.bitchute.com/live/x.jpg',
    url: 'https://www.bitchute.com/video/22ntWgUH3kZC/', embed: '22ntWgUH3kZC' });
  assert.equal(e.source, 'bitchute'); assert.equal(e.url, 'https://www.bitchute.com/video/22ntWgUH3kZC/'); assert.equal(e.embed, '22ntWgUH3kZC');
});

// Links pasted into the top bar (Dec 1, 2026): anything that is not that site's channel or video
// link gives null without asking the site.
test('open() ignores links that are not the site’s own channels or videos', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('no request expected'); };
  try {
    const { SITES } = sites;
    assert.equal(await SITES.rumble.open('https://www.youtube.com/@someone'), null);
    assert.equal(await SITES.rumble.open('c/Name'), null);
    assert.equal(await SITES.rumble.open('https://rumble.com/videos?sort=views'), null);
    assert.equal(await SITES.bitchute.open('https://www.bitchute.com/search/?query=x'), null);
    assert.equal(await SITES.odysee.open('https://odysee.com/$/settings'), null);
    assert.equal(await SITES.odysee.open('https://rumble.com/c/Name'), null);
  } finally { globalThis.fetch = realFetch; }
});

// The quick playlist (Dec 1, 2026): kept in the order ticked, no doubles, other sites keep what
// their player needs, odd ids refused, and remove and clear work.
test('quick playlist on the VM', () => {
  library.quickClear();
  library.quickAdd({ id: 'dQw4w9WgXcQ', title: 'A', channelId: 'UC6107grRI4m0o2-emgoDnAA', thumb: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg' });
  library.quickAdd({ id: 'bitchute:p5Q1yDm19wMn', title: 'B', embed: 'p5Q1yDm19wMn', url: 'https://www.bitchute.com/video/p5Q1yDm19wMn/', thumb: 'https://evil.example/x.jpg' });
  library.quickAdd({ id: 'dQw4w9WgXcQ', title: 'again' });
  const q = library.quick();
  assert.deepEqual(q.map(v => v.id), ['dQw4w9WgXcQ', 'bitchute:p5Q1yDm19wMn']);
  assert.equal(q[1].embed, 'p5Q1yDm19wMn');
  assert.equal(q[1].thumb, '', 'pictures from other hosts are dropped');
  assert.throws(() => library.quickAdd({ id: '<script>' }), /not a valid video ID/);
  assert.deepEqual(library.quickRemove('dQw4w9WgXcQ').map(v => v.id), ['bitchute:p5Q1yDm19wMn']);
  assert.deepEqual(library.quickClear(), []);
});

// History's "Remove these N" (Dec 1, 2026): removes only the given ids that are in history.
test('removing several videos from history', () => {
  library.clearHistory();
  for (const id of ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc']) library.recordProgress({ id, t: 5, title: id }, true);
  assert.equal(library.forgetMany(['aaaaaaaaaaa', 'ccccccccccc', 'not-there', 5]), 2);
  assert.deepEqual(Object.keys(library.history()), ['bbbbbbbbbbb']);
  assert.equal(library.forgetMany('nope'), 0);
});
