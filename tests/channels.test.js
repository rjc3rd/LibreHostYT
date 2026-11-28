import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dataDir } from './helpers.js';
const channels = await import('../server/channels.js');

// 0.7.0 (owner, Nov 28, 2026): one stored list per channel, kept, and let go quietly.
const A = 'UC' + 'c'.repeat(22), B = 'UC' + 'd'.repeat(22);
const v = (id, extra = {}) => ({ id: id.padEnd(11, 'x').slice(0, 11), title: id, ...extra });

test('the newest batch tops up the front; older batches go to the end with their bookmark', () => {
  channels.topUp(A, [v('n2'), v('n1')], { name: 'Chan', token: 'T'.repeat(50) });
  let r = channels.get(A);
  assert.deepEqual(r.videos.map(x => x.title), ['n2', 'n1']);
  assert.equal(r.token, 'T'.repeat(50));            // taken only when the list was empty
  channels.topUp(A, [v('n3'), v('n2')], { token: 'U'.repeat(50) });
  r = channels.get(A);
  assert.deepEqual(r.videos.map(x => x.title), ['n3', 'n2', 'n1']);
  assert.equal(r.token, 'T'.repeat(50));            // the bookmark belongs to the end of the list
  const added = channels.addOlder(A, [v('n1'), v('o1'), v('o2')], 'V'.repeat(50));
  assert.deepEqual(added.map(x => x.title), ['o1', 'o2']);
  r = channels.get(A);
  assert.deepEqual(r.videos.map(x => x.title), ['n3', 'n2', 'n1', 'o1', 'o2']);
  assert.equal(r.token, 'V'.repeat(50)); assert.equal(r.end, false);
  channels.addOlder(A, [v('o3')], '');
  assert.equal(channels.get(A).end, true);           // no bookmark: the channel's end was reached
  assert.ok(fs.existsSync(path.join(dataDir, 'channels', `${A}.json`)));
});

test('a batch with nothing new writes nothing', () => {
  const f = path.join(dataDir, 'channels', `${A}.json`);
  const before = fs.statSync(f).mtimeMs;
  assert.equal(channels.topUp(A, [v('n3'), v('n2')]), false);
  assert.equal(fs.statSync(f).mtimeMs, before);
});

test('not subscribed: kept 30 days after last use, then let go; subscribed: always kept', () => {
  channels.topUp(B, [v('b1')]);
  const rec = channels.get(B);
  rec.usedAt = Date.now() - 31 * 86400000;           // last used a month ago
  assert.equal(channels.sweep(new Set([B])), 0);     // subscribed: kept
  assert.equal(channels.sweep(new Set()), 1);        // not subscribed and unused: gone
  assert.equal(channels.get(B), null);
  assert.ok(channels.get(A));                         // used recently: kept
});

test('at most 200 unsubscribed channels; the least recently used go first', () => {
  const ids = Array.from({ length: 203 }, (_, i) => 'UC' + String(i).padStart(22, '0'));
  ids.forEach((id, i) => { channels.topUp(id, [v('x' + i)]); channels.get(id).usedAt = Date.now() - (203 - i) * 60e3; });
  const removed = channels.sweep(new Set());
  assert.equal(removed, 4);                            // 204 unsubscribed lists (A too) -> 200
  assert.equal(channels.get(ids[0]), null);
  assert.ok(channels.get(ids[202]));
});
