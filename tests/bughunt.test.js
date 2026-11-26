// Fixes from the bug hunt of Nov 26, 2026 (docs/BUG-HUNT-2026-11-26.md).
import { dataDir } from './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Finding 3: a damaged file is kept aside, not overwritten (written before the store loads it).
fs.mkdirSync(dataDir, { recursive: true });
fs.writeFileSync(path.join(dataDir, 'saved.json'), '{ this is not json');
const store = await import('../server/store.js');
const library = await import('../server/library.js');
const netguard = await import('../server/netguard.js');
const images = await import('../server/images.js');
const importer = await import('../server/importer.js');

test('a damaged data file is kept aside and reported', () => {
  assert.deepEqual(library.saved(), []);
  assert.equal(store.damaged.length, 1);
  assert.equal(store.damaged[0].name, 'saved');
  assert.ok(fs.existsSync(path.join(dataDir, store.damaged[0].kept)));
  assert.equal(fs.existsSync(path.join(dataDir, 'saved.json')), false);
});

test('names the app answers to (DNS rebinding)', () => {
  for (const ok of ['192.168.1.20', '192.168.1.20:8080', 'localhost', 'tube', 'yt.librehost.lan', 'pi.home.arpa', 'librehost-yt.local', 'x.internal', '[fd00::1]', ''])
    assert.equal(netguard.hostAllowed(ok), true, ok);
  for (const no of ['evil.example', 'attacker.com:80', 'yt.librehost.dev'])
    assert.equal(netguard.hostAllowed(no), false, no);
  assert.equal(netguard.hostAllowed('my.name.example', ['my.name.example']), true);
});

test('picture cache keeps an honest size when the same picture is stored twice', () => {
  const body = Buffer.alloc(1000);
  const before = images.cacheBytes();
  images.remember('https://i.ytimg.com/vi/aaaaaaaaaaa/a.jpg', { type: 'image/jpeg', body });
  images.remember('https://i.ytimg.com/vi/aaaaaaaaaaa/a.jpg', { type: 'image/jpeg', body });
  assert.equal(images.cacheBytes() - before, 1000);
});

test('tiny or damaged import files get a plain error', () => {
  assert.throws(() => importer.parse('x', Buffer.from('a')), err => err.status === 400);
  assert.throws(() => importer.parse('x.zip', Buffer.from('PK\u0003\u0004garbage')), err => err.status === 400 && /damaged/.test(err.message));
});

test('undo of a deleted group works even after its name was reused', () => {
  const g = library.addGroup('Camping');
  const removed = library.deleteGroup(g.id);
  library.addGroup('Camping');
  library.undeleteGroup(removed);
  assert.deepEqual(library.groups().map(x => x.name).sort(), ['Camping', 'Camping (2)']);
});
