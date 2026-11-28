import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { channelPace } = await import('../server/feed.js');
const hour = 3600e3, day = 24 * hour, period = 60 * 60e3;
const vids = ages => ({ videos: ages.map(a => ({ published: Date.now() - a })) });

test('feed pace: busy, normal, quiet', () => {
  assert.equal(channelPace(vids([2 * hour, 8 * hour, 14 * hour, 20 * hour]), period).kind, 'busy');
  assert.equal(channelPace(vids([2 * hour, 8 * hour]), period).every, 20 * 60e3);
  assert.equal(channelPace(vids([3 * day, 10 * day]), period).kind, 'normal');
  assert.equal(channelPace(vids([40 * day, 80 * day]), period).every, 6 * period);
  assert.equal(channelPace(undefined, period).kind, 'normal');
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
