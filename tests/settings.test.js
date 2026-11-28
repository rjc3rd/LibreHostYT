import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const settings = await import('../server/settings.js');

test('new-install defaults (agreed Nov 24, 2026)', () => {
  assert.equal(settings.isFresh(), true);
  const s = settings.get();
  assert.equal(s.theme, 'system');
  assert.equal(s.watched, 'dim');
  assert.equal(s.theater, false);
  assert.equal(s.railLabels, true);
  assert.equal(s.showLikes, false);
  assert.equal(s.searchSuggestions, true);
  assert.equal(s.rememberSearches, true);
  assert.equal(s.autoplayNext, false);
  assert.deepEqual(s.blockedWords, []);
});

test('only known keys, right types, sane ranges', () => {
  const s = settings.update({ perChannel: 999, refreshMinutes: 'x', theme: 'neon', autoplay: 0, nope: 1, region: 'de', blockedWords: [' a ', 'a', '', 5] });
  assert.equal(s.perChannel, 25);   // 1-25 since 0.7.0
  assert.equal(s.refreshMinutes, undefined);   // removed Nov 27: the VM checks about hourly
  assert.equal(s.theme, 'system');
  assert.equal(s.autoplay, false);
  assert.equal('nope' in s, false);
  assert.equal(s.region, 'US');
  assert.deepEqual(s.blockedWords, ['a', '5']);
  assert.equal(settings.update({ region: 'DE' }).region, 'DE');
  assert.equal(settings.isFresh(), false);
});
