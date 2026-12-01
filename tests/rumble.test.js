import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const rumble = await import('../server/rumble.js');
const ids = await import('../server/ids.js');
const library = await import('../server/library.js');
const backup = await import('../server/backup.js');
const settings = await import('../server/settings.js');
const feed = await import('../server/feed.js');
const store = await import('../server/store.js');
const { upstream } = await import('../server/images.js');

// A channel page the way Rumble sends it: video data in JSON script blocks (made-up videos).
const by = { type: 'channel', url: 'https://rumble.com/c/SomeChannel', relative_url: '/c/SomeChannel', name: 'Some Channel',
  thumb: 'https://hugh.cdn.rumble.cloud/video/z8/a.jpeg' };
const vid = (n, extra = {}) => ({ id: 451757000 + n, url: `https://rumble.com/v7abc${n}x-video-number-${n}.html`, title: `Video ${n}`,
  duration: 600 + n, thumb: `https://hugh.cdn.rumble.cloud/video/t${n}.jpg`, upload_date: `2026-11-${String(10 + n).padStart(2, '0')}T14:00:00+00:00`,
  views: 1500 * n, is_short: false, live: false, live_placeholder: false, livestream_status: null, live_datetime: null, by, ...extra });
const page = (videos, more = '') => `<html><head><meta property="og:title" content="Some Channel &amp; Friends"></head><body>
<script type="application/json">${JSON.stringify({ a: { items: videos } })}</script>
<script type="application/json">{not json</script>${more}</body></html>`;

test('ids: Rumble ids never pass as YouTube ones and back', () => {
  assert.ok(ids.isChannel('UC' + 'a'.repeat(22)));
  assert.ok(ids.isChannel('rumble:c:SomeChannel'));
  assert.ok(ids.isChannel('rumble:user:EyesIsWatchin'));
  assert.ok(!ids.isChannel('rumble:x:Some'));
  assert.ok(!ids.isChannel('rumble:c:../../etc'));
  assert.ok(ids.isVideo('dQw4w9WgXcQ'));
  assert.ok(ids.isVideo('rumble:v7j5cx8'));
  assert.ok(!ids.isVideo('rumble:7j5cx8'));
  assert.ok(!ids.YT_VIDEO.test('rumble:v7j5'));   // 11 characters, but has a colon
});

test('channel addresses: the forms people paste', () => {
  const want = { kind: 'c', slug: 'ThinkingApeRumble' };
  assert.deepEqual(rumble.parseChannelAddress('https://rumble.com/c/ThinkingApeRumble?e9s=src_v1_cmd'), want);
  assert.deepEqual(rumble.parseChannelAddress('rumble.com/c/ThinkingApeRumble/videos'), want);
  assert.deepEqual(rumble.parseChannelAddress('  www.rumble.com/c/ThinkingApeRumble/  '), want);
  assert.deepEqual(rumble.parseChannelAddress('https://rumble.com/user/EyesIsWatchin?e9s=x'), { kind: 'user', slug: 'EyesIsWatchin' });
  assert.equal(rumble.parseChannelAddress('https://rumble.com/v7j52zk-stop.html'), null);
  assert.equal(rumble.parseChannelAddress('https://evil.example/c/Name'), null);
  assert.equal(rumble.parseChannelAddress(''), null);
  assert.equal(rumble.parseChannelAddress(null), null);
  assert.equal(rumble.channelUrl('rumble:user:EyesIsWatchin'), 'https://rumble.com/user/EyesIsWatchin');
  assert.equal(rumble.channelUrl('UC' + 'a'.repeat(22)), '');
});

test('the player code is the video number in base 36 (checked against Rumble, Nov 30)', () => {
  assert.equal(rumble.embedCode(451757162), 'v7gyq22');
  assert.equal(rumble.embedCode(0), '');
  assert.equal(rumble.embedCode(NaN), '');
});

test('a channel page becomes feed videos, newest first, only that channel’s own', () => {
  const other = vid(9, { by: { ...by, relative_url: '/c/Someone', name: 'Someone' } });
  const c = rumble.parseChannelPage(page([vid(1), vid(3), vid(2), vid(3), other]), 'c', 'somechannel');
  assert.equal(c.id, 'rumble:c:SomeChannel');          // Rumble's own spelling
  assert.equal(c.name, 'Some Channel');
  assert.equal(c.avatar, by.thumb);
  assert.deepEqual(c.videos.map(v => v.title), ['Video 3', 'Video 2', 'Video 1']);
  const v = c.videos[0];
  assert.equal(v.id, 'rumble:v7abc3x');
  assert.equal(v.embed, rumble.embedCode(451757003));
  assert.equal(v.source, 'rumble');
  assert.equal(v.duration, '10:03');
  assert.equal(v.lengthSeconds, 603);
  assert.equal(v.views, '4.5K');
  assert.equal(v.published, Date.parse('2026-11-13T14:00:00Z'));
  assert.equal(v.channelId, 'rumble:c:SomeChannel');
  assert.equal(v.url, 'https://rumble.com/v7abc3x-video-number-3.html');
});

test('odd pages: nothing readable, live, upcoming, Shorts, foreign images', () => {
  assert.deepEqual(rumble.parseChannelPage('<html>nothing here</html>', 'c', 'X').videos, []);
  assert.equal(rumble.parseChannelPage(page([]), 'c', 'X').name, 'Some Channel & Friends');
  const c = rumble.parseChannelPage(page([
    vid(1, { live: true }), vid(2, { live_placeholder: true, live_datetime: '2027-01-01T00:00:00Z', duration: 0 }),
    vid(3, { is_short: true, thumb: 'https://evil.example/x.jpg' }), vid(4, { url: 'https://rumble.com/evil' }), vid(5, { id: 'x' }),
  ]), 'c', 'SomeChannel');
  const by3 = Object.fromEntries(c.videos.map(v => [v.title, v]));
  assert.equal(by3['Video 1'].live, true);
  assert.equal(by3['Video 1'].duration, '');
  assert.equal(by3['Video 2'].upcoming, true);
  assert.equal(by3['Video 3'].short, true);
  assert.equal(by3['Video 3'].thumb, '');               // only Rumble's image servers
  assert.equal(c.videos.length, 3);                       // no address or no number: left out
});

test('images: Rumble thumbnails only from rumble.cloud, through the VM', () => {
  const u = s => upstream(new URL(s, 'http://local'));
  const good = 'https://hugh.cdn.rumble.cloud/video/fww1/44/s8/1/G/1/q/j/G1qjB.qR4e-small.jpg';
  assert.equal(u('/img/r?u=' + encodeURIComponent(good)), good);
  assert.equal(u('/img/r?u=' + encodeURIComponent('https://rumble.cloud.evil.example/x.jpg')), null);
  assert.equal(u('/img/r?u=' + encodeURIComponent('http://hugh.cdn.rumble.cloud/x.jpg')), null);
  assert.equal(u('/img/r?u=' + encodeURIComponent('https://hugh.cdn.rumble.cloud:8443/x.jpg')), null);
  assert.equal(u('/img/r?u=' + encodeURIComponent('https://user:pw@hugh.cdn.rumble.cloud/x.jpg')), null);
});

test('subscribing, groups, the feed and the Rumble switch', () => {
  const c = rumble.parseChannelPage(page([vid(1), vid(2)]), 'c', 'SomeChannel');
  library.subscribe({ id: c.id, name: c.name, avatar: c.avatar });
  const s = library.subscriptions().find(x => x.id === c.id);
  assert.equal(s.avatar, by.thumb);
  const g = library.addGroup('Rumble picks');
  library.assignGroups([c.id], 'set', [g.id]);
  assert.deepEqual(library.subscriptions().find(x => x.id === c.id).groups, [g.id]);
  feed.fromSite(c.id, c.videos);
  assert.deepEqual(feed.build().filter(v => v.channelId === c.id).map(v => v.id), ['rumble:v7abc2x', 'rumble:v7abc1x']);
  assert.equal(feed.findVideo('rumble:v7abc1x').embed, rumble.embedCode(451757001));
  settings.update({ rumble: false });
  assert.equal(feed.build().filter(v => v.channelId === c.id).length, 0);
  assert.ok(library.subscriptions().some(x => x.id === c.id));   // kept while off
  settings.update({ rumble: true });
  assert.equal(feed.build().filter(v => v.channelId === c.id).length, 2);
});

test('history and Saved keep what a Rumble video needs to play again, and backups keep it all', () => {
  const v = { id: 'rumble:v7abc1x', t: 0, title: 'Video 1', channelId: 'rumble:c:SomeChannel', channelName: 'Some Channel', lengthSeconds: 601,
    thumb: 'https://hugh.cdn.rumble.cloud/video/t1.jpg', url: 'https://rumble.com/v7abc1x-video-number-1.html', embed: 'v7gyq22' };
  const e = library.recordProgress(v);
  assert.equal(e.channelId, 'rumble:c:SomeChannel');
  assert.equal(e.url, v.url); assert.equal(e.embed, 'v7gyq22'); assert.equal(e.thumb, v.thumb);
  assert.equal(library.recordProgress({ ...v, url: 'https://evil.example/x', id: 'rumble:v7abc9x' }).url, '');
  assert.equal(library.toggleSaved(v).saved, true);
  assert.equal(library.saved()[0].url, v.url);
  store.flushAll?.();
  const copy = backup.exportAll('test');
  const read = backup.preview(copy);
  assert.equal(read.subscriptions, library.subscriptions().length);
  const r = backup.restore(copy, 'replace', 'test');
  assert.ok(r);
  assert.ok(library.subscriptions().some(x => x.id === 'rumble:c:SomeChannel'));
  assert.equal(library.history()['rumble:v7abc1x'].url, v.url);
  assert.equal(library.saved().find(x => x.id === v.id).embed, 'v7gyq22');
});

test('a video’s description: paragraphs, line breaks and only http(s) links', () => {
  const html = `<div class="container" data-js="media_long_description_container">
    <p class="media-description media-description--first">Line one &amp; more<br>Visit <a href="https://example.org/a?b=1&amp;c=2" rel="nofollow">example.org</a></p><button>Show more</button>
    <p class="media-description media-description--more">Second<br><a href="javascript:alert(1)">bad</a></p></div><div>after</div>`;
  assert.deepEqual(rumble.parseDescription(html), [
    { text: 'Line one & more\nVisit ' }, { text: 'example.org', url: 'https://example.org/a?b=1&c=2' }, { text: '\n\nSecond\nbad' }]);
  assert.deepEqual(rumble.parseDescription('<html>no description</html>'), []);
});

test('Up Next for a Rumble video: the channel’s others first, then other Rumble channels', () => {
  const other = { ...by, relative_url: '/c/Other', name: 'Other' };
  const b = rumble.parseChannelPage(page([vid(5, { by: other }), vid(6, { by: other })]), 'c', 'Other');
  library.subscribe({ id: b.id, name: b.name, avatar: b.avatar });
  feed.fromSite(b.id, b.videos);
  const list = feed.siteUpNext('rumble:v7abc2x', 'rumble:c:SomeChannel').map(v => v.id);
  assert.deepEqual(list, ['rumble:v7abc1x', 'rumble:v7abc6x', 'rumble:v7abc5x']);
});

test('Rumble’s picks list for Home: cards from the listing, live marked, odd entries left out', () => {
  const item = (n, extra = '') => `<li><article class="video-item "><a class="video-item--a" href="/v7pick${n}-some-title-${n}.html"><div><img
    class="video-item--img"
    src="https://hugh.cdn.rumble.cloud/video/p${n}.jpg" alt="x"></div>${extra}<span class="video-item--duration" data-value="1:02:03"></span></a>
    <div class="video-item--info"><time class="video-item--meta video-item--time" datetime=2026-11-25T21:43:57-04:00 title="x">4 days ago</time>
    <h3 class=video-item--title>Title &amp; ${n}</h3><address class=video-item--by><a rel=author class="video-item--by-a video-item--by-a--c1" href="/c/Chan${n}?e9s=x"><div class=ellipsis-1>Chan ${n}<svg><title>Verified</title></svg></div></a></address>
    <footer><div class="rumbles-vote" data-type="1" data-id="45180036${n}"></div><div class="video-counters--item video-item--views"><svg></svg>12.5K</div></footer></article></li>`;
  const html = item(1) + item(2, '<span class="video-item--live" data-value="LIVE"></span>') + item(1)
    + '<article class="video-item"><a class="video-item--a" href="/v7bad-x.html"></a></article>';
  const list = rumble.parseListing(html);
  assert.equal(list.length, 2);
  const [a, b] = list;
  assert.equal(a.id, 'rumble:v7pick1');
  assert.equal(a.embed, rumble.embedCode(451800361));
  assert.equal(a.title, 'Title & 1');
  assert.equal(a.channelId, 'rumble:c:Chan1');
  assert.equal(a.channelName, 'Chan 1');
  assert.equal(a.views, '12.5K');
  assert.equal(a.duration, '1:02:03');
  assert.equal(a.lengthSeconds, 3723);
  assert.equal(a.published, Date.parse('2026-11-26T01:43:57Z'));
  assert.equal(b.live, true);
  assert.equal(b.duration, '');
});
