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
