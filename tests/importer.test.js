import { dataDir } from './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
const importer = await import('../server/importer.js');
const library = await import('../server/library.js');
const starter = await import('../server/starter.js');
const settings = await import('../server/settings.js');
const B = s => Buffer.from(s);
const K = 'UCsXVk37bltHxD1rDPwtNM8Q', V = 'UCHnyfMqiRRG1u-2MsSQLbXA', N = 'UCLA_DiR1FfKNvjuUpBHmylQ';

// A minimal one-file zip, deflated, the way NewPipe writes them.
function zip(name, body) {
  const data = zlib.deflateRawSync(B(body)), n = B(name);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt16LE(n.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(data.length, 20); cen.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(cen.length + n.length, 12); end.writeUInt32LE(30 + n.length + data.length, 16);
  return Buffer.concat([local, n, data, cen, n, end]);
}

test('FreeTube subscriptions (.db lines), All Channels profile wins', () => {
  const db = [JSON.stringify({ name: 'Science', subscriptions: [{ id: K, name: 'Kurzgesagt' }] }),
    JSON.stringify({ _id: 'allChannels', name: 'All Channels', subscriptions: [{ id: K, name: 'Kurzgesagt', thumbnail: 'https://yt3.ggpht.com/x' }, { id: V, name: 'Veritasium' }, { id: 'bad' }] })].join('\n');
  const r = importer.parse('freetube-subscriptions.db', B(db));
  assert.equal(r.source, 'FreeTube subscriptions');
  assert.deepEqual(r.subscriptions.map(s => s.id), [K, V]);
});

test('FreeTube history and settings', () => {
  const h = importer.parse('history.db', B(JSON.stringify({ videoId: 'dQw4w9WgXcQ', title: 'T', author: 'A', authorId: K, lengthSeconds: 200, watchProgress: 500, timeWatched: 5 })));
  assert.equal(h.history.dQw4w9WgXcQ.progress, 200);
  const st = importer.parse('settings.db', B([{ _id: 'hideWatchedSubs', value: true }, { _id: 'channelsHidden', value: JSON.stringify([{ name: N, preferredName: 'NASA' }]) }, { _id: 'forbiddenTitles', value: '["prank"]' }].map(x => JSON.stringify(x)).join('\n')));
  assert.equal(st.settings.watched, 'hide');
  assert.deepEqual(st.settings.blockedWords, ['prank']);
  assert.equal(st.blocked[0].id, N);
});

test('NewPipe JSON and zip, Takeout CSV and watch history, OPML', () => {
  const np = JSON.stringify({ app_version: '0.27.0', subscriptions: [{ service_id: 0, url: `https://www.youtube.com/channel/${V}`, name: 'Veritasium' }, { service_id: 1, url: 'x', name: 'SoundCloud' }] });
  assert.deepEqual(importer.parse('subs.json', B(np)).subscriptions.map(s => s.id), [V]);
  assert.deepEqual(importer.parse('NewPipeData.zip', zip('newpipe_subscriptions.json', np)).subscriptions.map(s => s.id), [V]);
  assert.throws(() => importer.parse('NewPipeData.zip', zip('newpipe.db', 'SQLite format 3\0')), /full backup/);
  const csv = `Channel Id,Channel Url,Channel Title\n${K},http://www.youtube.com/channel/${K},"Kurzgesagt, In a Nutshell"\n`;
  assert.equal(importer.parse('subscriptions.csv', B(csv)).subscriptions[0].name, 'Kurzgesagt, In a Nutshell');
  const wh = JSON.stringify([{ title: 'Watched Cats', titleUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', subtitles: [{ name: 'Ch', url: `https://www.youtube.com/channel/${K}` }], time: '2026-01-02T03:04:05Z' }]);
  assert.equal(importer.parse('watch-history.json', B(wh)).history.dQw4w9WgXcQ.title, 'Cats');
  const opml = `<opml version="1.1"><body><outline text="NASA" xmlUrl="https://www.youtube.com/feeds/videos.xml?channel_id=${N}"/></body></opml>`;
  assert.deepEqual(importer.parse('subs.opml', B(opml)).subscriptions.map(s => s.id), [N]);
});

test('files it can’t read get a plain answer', () => {
  assert.throws(() => importer.parse('x.txt', B('hello')), /cannot read/);
  assert.throws(() => importer.parse('x.json', B('{"app":"librehost-yt"}')), /Restore/);
  assert.throws(() => importer.parse('x.db', B('')), /empty/);
});

test('starter channels on a fresh data folder; import adds and can replace them', async () => {
  assert.equal(starter.addIfFresh(), true);
  assert.equal(library.subscriptions().length, starter.STARTER.length);
  assert.equal(starter.stillSubscribed().length, starter.STARTER.length);
  assert.deepEqual(library.blocked().map(b => b.name), ['Roel Van de Paar']);
  // Starter groups (Dec 1, 2026): on, every channel in one except the two left unassigned on
  // purpose, and the first-visit questions still come (only groupsOn was written).
  assert.deepEqual(library.groups().map(g => g.name), ['Science', 'Tech', 'Commentary', 'News & Politics']);
  assert.equal(settings.get().groupsOn, true);
  assert.equal(settings.isFresh(), true);
  const none = library.subscriptions().filter(s => !(s.groups || []).length).map(s => s.name).sort();
  assert.deepEqual(none, ['PewDiePie', 'Power Slap']);
  for (const g of library.groups()) assert.ok(library.subscriptions().some(s => (s.groups || []).includes(g.id)), `${g.name} has channels`);
  const ids = await import('../server/ids.js');
  for (const s of starter.STARTER) assert.ok(ids.isChannel(s.id), `${s.name} has a valid id`);
  const r = importer.parse('subs.csv', B(`${V},x,Veritasium\nUCxxxxxxxxxxxxxxxxxxxxxx,y,Someone\n`));
  assert.equal(importer.preview(r).newSubscriptions, 1);
  starter.removeAll();
  importer.apply(r);
  assert.deepEqual(library.subscriptions().map(s => s.id).sort(), [V, 'UCxxxxxxxxxxxxxxxxxxxxxx'].sort());
  assert.deepEqual(library.groups(), [], 'starter groups left empty are removed with the starter channels');
  assert.equal(starter.addIfFresh(), false, 'never added again to an existing data folder');
  assert.ok(dataDir);
  assert.equal(settings.get().theme, 'system');
});
