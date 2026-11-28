import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { autoLevel } = await import('../server/feed.js');
const hour = 3600e3, day = 24 * hour;
const vids = ages => ({ videos: ages.map(a => ({ published: Date.now() - a })) });

test('busyness levels (0.7.0): very busy, busy, regular, slow, quiet', () => {
  assert.equal(autoLevel(vids([2 * hour, 8 * hour, 14 * hour, 20 * hour])), 'verybusy');
  assert.equal(autoLevel(vids([1 * day, 3 * day, 5 * day, 7 * day])), 'busy');
  assert.equal(autoLevel(vids([3 * day, 10 * day, 17 * day])), 'regular');
  assert.equal(autoLevel(vids([10 * day, 40 * day, 70 * day])), 'slow');
  assert.equal(autoLevel(vids([100 * day, 300 * day])), 'quiet');   // nothing in 3 months
  assert.equal(autoLevel(undefined), 'quiet');
  assert.equal(autoLevel(vids([5 * day])), 'regular');               // one video, recent
});

// 0.6.0 (owner, Nov 28, 2026): channel pages feed the Subscriptions feed; the full check is once a day.
const feed = await import('../server/feed.js');
const library = await import('../server/library.js');
const store = await import('../server/store.js');
const CH = 'UC' + 'a'.repeat(22), OTHER = 'UC' + 'b'.repeat(22);

test('a subscribed channel page goes into the feed and counts as its check', () => {
  library.subscribe({ id: CH, name: 'Test channel', avatar: '' });
  const before = Date.now();
  assert.equal(feed.fromChannelPage(CH, [{ id: 'abcdefghijk', title: 'New video', age: '1 hour ago' }]), true);
  const ch = store.load('feed', { channels: {} }).channels[CH];
  assert.equal(ch.videos[0].id, 'abcdefghijk');
  assert.ok(ch.checkedAt >= before);
  assert.ok(feed.build().some(v => v.id === 'abcdefghijk'));
  assert.ok(feed.status().newAt >= before);   // the open Subscriptions page counts it
});

test('a channel page of a channel you do not follow changes nothing', () => {
  assert.equal(feed.fromChannelPage(OTHER, [{ id: 'zyxwvutsrqp', title: 'x' }]), false);
  assert.equal(store.load('feed', { channels: {} }).channels[OTHER], undefined);
  assert.equal(feed.fromChannelPage(CH, []), false);
});

test('check all channels: once a day, remembered in the feed file', () => {
  const d = store.load('feed', { channels: {} });
  d.manualAt = Date.now() - 60e3;   // used a minute ago (as if before a restart)
  store.save('feed', d);
  const r = feed.refreshAll();
  assert.equal(r.refused, true);
  assert.ok(r.nextManualAt > Date.now() + 23 * 3600e3);
  assert.equal(r.manualPerChannelMs, feed.MANUAL_PER_CHANNEL_MS);
});

test("levels: the app's choice, or pinned by hand until set back to Automatic", () => {
  const auto = feed.levelOf(CH);
  assert.equal(auto.pinned, false);
  const pinned = feed.pinLevel(CH, 'verybusy');
  assert.equal(pinned.key, 'verybusy'); assert.equal(pinned.pinned, true); assert.equal(pinned.auto, auto.auto);
  assert.equal(pinned.every, 20 * 60e3);
  const back = feed.pinLevel(CH, '');
  assert.equal(back.pinned, false); assert.equal(back.key, auto.key);
  assert.equal(feed.pinLevel(CH, 'nonsense').pinned, false);
});

test('unsubscribing keeps the videos for 30 days; subscribing again brings them back', () => {
  assert.ok(feed.build().some(v => v.channelId === CH));
  library.unsubscribe(CH); feed.forget(CH);
  assert.equal(feed.build().some(v => v.channelId === CH), false);   // not shown while unsubscribed
  assert.ok(store.load('feed', { channels: {} }).channels[CH].goneAt);   // but kept
  library.subscribe({ id: CH, name: 'Test channel', avatar: '' });
  assert.ok(feed.build().some(v => v.id === 'abcdefghijk'));          // back at once, no request
});

test('several at once (Channels page): unsubscribe, undo with groups, pin levels', () => {
  const X = 'UC' + 'x'.repeat(22), Y = 'UC' + 'y'.repeat(22);
  library.subscribe({ id: X, name: 'X', avatar: '' }); library.subscribe({ id: Y, name: 'Y', avatar: '' });
  const before = library.subscriptions().filter(s => s.id === X || s.id === Y);
  library.unsubscribeMany([X, Y]);
  assert.equal(library.subscriptions().some(s => s.id === X || s.id === Y), false);
  library.subscribeMany(before);
  assert.deepEqual(library.subscriptions().filter(s => s.id === X || s.id === Y).map(s => s.id).sort(), [X, Y].sort());
  const r = feed.pinLevels([X, Y], 'quiet');
  assert.equal(r[X].key, 'quiet'); assert.equal(r[Y].pinned, true);
  assert.equal(feed.pinLevels([X, Y], '')[X].pinned, false);
});

test('subscribing again within 30 days brings the groups back too', () => {
  const Z = 'UC' + 'z'.repeat(22);
  library.subscribe({ id: Z, name: 'Z', avatar: '' });
  feed.forget(Z, ['g1', 'g2']);
  assert.deepEqual(feed.goneGroups(Z), ['g1', 'g2']);
  const d = store.load('feed', { channels: {} }); d.channels[Z].goneAt = Date.now() - 31 * 86400000; store.save('feed', d);
  assert.deepEqual(feed.goneGroups(Z), []);           // after 30 days: a new channel again
});
