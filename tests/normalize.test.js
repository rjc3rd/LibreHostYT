import { test } from 'node:test';
import assert from 'node:assert/strict';
import { durationToSeconds, secondsToDuration, ageToTimestamp, calmTitle, parseItem } from '../server/normalize.js';

test('durations', () => {
  assert.equal(durationToSeconds('4:05'), 245);
  assert.equal(durationToSeconds('1:02:03'), 3723);
  assert.equal(durationToSeconds('LIVE'), 0);
  assert.equal(secondsToDuration(245), '4:05');
  assert.equal(secondsToDuration(3723), '1:02:03');
  assert.equal(secondsToDuration(0), '');
});

test('"3 hours ago" style ages', () => {
  const now = 1_700_000_000_000;
  assert.equal(ageToTimestamp('3 hours ago', now), now - 3 * 3600e3);
  assert.equal(ageToTimestamp('Streamed 2 days ago', now), now - 2 * 86400e3);
  assert.equal(ageToTimestamp('1mo ago', now), now - 30 * 86400e3);
  assert.equal(ageToTimestamp('yesterday', now), 0);
});

test('calm titles', () => {
  assert.equal(calmTitle('THIS VIDEO IS HUGE!!!'), 'This Video IS Huge!'); // words of 4+ letters only
  assert.equal(calmTitle('DIY TV fix'), 'DIY TV fix');
});

// Nov 30, 2026: search results showed the view count where the channel name belongs,
// because YouTube moved the name next to a small avatar ("avatar stack").
test('lockup cards read the channel name from the avatar stack', () => {
  const part = s => ({ text: { toString: () => s } });
  const lockup = (rows) => ({
    type: 'LockupView', content_type: 'VIDEO', content_id: '6C4yQMVKEkc',
    metadata: { title: 'A title', metadata: { metadata_rows: rows } },
  });
  const withStack = parseItem(lockup([
    { metadata_parts: [{ text: null, avatar_stack: { text: { toString: () => 'penguinz0' } } }] },
    { metadata_parts: [part('1.5M views'), part('7 hours ago')] },
  ]));
  assert.equal(withStack.channelName, 'penguinz0');
  assert.equal(withStack.views, '1.5M views');
  const plain = parseItem(lockup([{ metadata_parts: [part('Some Channel')] }, { metadata_parts: [part('10K views'), part('2 days ago')] }]));
  assert.equal(plain.channelName, 'Some Channel');
  // A lost name must leave the slot empty, never show the view count as the name.
  const lost = parseItem(lockup([{ metadata_parts: [part('1.5M')] }, { metadata_parts: [part('7 hours ago')] }]));
  assert.equal(lost.channelName, '');
});
