import { test } from 'node:test';
import assert from 'node:assert/strict';
import { durationToSeconds, secondsToDuration, ageToTimestamp, calmTitle } from '../server/normalize.js';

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
