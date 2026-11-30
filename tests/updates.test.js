import { dataDir } from './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// The server side reads these paths; point them into this test's own folder.
const etc = path.join(dataDir, 'etc');
fs.mkdirSync(etc);
process.env.LIBREHOST_YT_UPDATE_STATUS = path.join(dataDir, 'status.json');
process.env.LIBREHOST_YT_UPDATER = path.join(dataDir, 'update.mjs');
process.env.LIBREHOST_YT_MANAGED = path.join(etc, 'managed.json');

const up = await import('../installer/librehost-yt-update.mjs');
const updates = await import('../server/updates.js');
const settings = await import('../server/settings.js');

test('small updates: same first two numbers only; bigger ones are only reported', () => {
  const tags = ['v0.3.0', 'v0.3.1', 'v0.3.2', 'v0.3.10', 'v0.4.0', 'release-v0.3.0', 'test-pass-0.2.0', 'deploy-20261126T210157Z-0.3.0', 'v1.0', 'v0.3.3-beta'];
  assert.deepEqual(up.pick('0.3.1', tags), { small: '0.3.10', newest: '0.4.0' });
  assert.deepEqual(up.pick('0.3.10', tags), { small: null, newest: '0.4.0' });
  assert.deepEqual(up.pick('0.4.0', tags), { small: null, newest: null });
  assert.deepEqual(up.pick('0.4.0', []), { small: null, newest: null });
  assert.deepEqual(up.pick('nonsense', tags), { small: null, newest: null });
  // Never older versions, never the same one.
  assert.deepEqual(up.pick('0.5.0', tags), { small: null, newest: null });
  assert.equal(up.compare('0.3.10', '0.3.9') > 0, true);
});

test('release notes between two versions', () => {
  const md = `# Changes\n\n## 0.4.2 (December 2026)\n\n- Fix two.\n- Fix three, which is long\n  and wraps.\n\n## 0.4.1 (December 2026)\n\n- Fix one.\n\n## 0.4.0 (November 2026)\n\n- Automatic updates.\n`;
  assert.deepEqual(up.notesBetween(md, '0.4.0', '0.4.2'), ['Fix two.', 'Fix three, which is long and wraps.', 'Fix one.']);
  assert.deepEqual(up.notesBetween(md, '0.4.1', '0.4.1'), []);
  assert.deepEqual(up.notesBetween(null, '0.4.0', '0.4.2'), []);
});

test('the switch: missing or damaged settings mean on; only false turns it off', () => {
  assert.equal(up.switchOn(null), true);
  assert.equal(up.switchOn('{broken'), true);
  assert.equal(up.switchOn('{}'), true);
  assert.equal(up.switchOn('{"autoUpdate":false}'), false);
  assert.equal(up.switchOn('{"autoUpdate":true}'), true);
});

test('requests from the app: only "check", or "install" with a plain version number', () => {
  assert.deepEqual(up.readRequest('{"action":"install","version":"0.5.0"}'), { action: 'install', version: '0.5.0' });
  assert.deepEqual(up.readRequest('{"action":"install","version":"0.5.0; rm -rf /"}'), { action: 'check' });
  assert.deepEqual(up.readRequest('{"action":"install","version":"../../x"}'), { action: 'check' });
  assert.deepEqual(up.readRequest(''), { action: 'check' });
  assert.deepEqual(up.readRequest('{"action":"check"}'), { action: 'check' });
});

test('server: a copy without the updater cannot ask for updates', () => {
  assert.equal(updates.info().mode, 'unavailable');
  assert.throws(() => updates.ask('check'), /not installed with the installer/);
});

test('server: asking writes the request file; odd versions are refused; repeats wait', () => {
  fs.writeFileSync(process.env.LIBREHOST_YT_UPDATER, '');
  assert.equal(updates.info().mode, 'auto');
  assert.throws(() => updates.ask('install', '1.0; reboot'), /not a version number/);
  updates.ask('install', '0.5.0');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dataDir, 'update-request'), 'utf8')), { action: 'install', version: '0.5.0' });
  assert.equal(updates.info().pending, true);
  assert.throws(() => updates.ask('check'), /a moment ago/);
});

test('server: a damaged or odd status file never breaks Settings', () => {
  fs.writeFileSync(process.env.LIBREHOST_YT_UPDATE_STATUS, '{nope');
  assert.equal(updates.info().status, null);
  fs.writeFileSync(process.env.LIBREHOST_YT_UPDATE_STATUS, JSON.stringify({ checkedAt: 'x', result: 'weird', installed: '0.4.0',
    available: { version: '0.5.0', url: 'https://evil.example/' }, last: { from: '0.4.0', to: '0.4.1', notes: ['a', 5, ''] } }));
  const st = updates.info().status;
  assert.equal(st.result, '');
  assert.equal(st.checkedAt, '');
  assert.equal(st.available.url, '');
  assert.deepEqual(st.last.notes, ['a']);
});

test('server: a managed copy shows its pill and refuses update requests', () => {
  fs.writeFileSync(process.env.LIBREHOST_YT_MANAGED, JSON.stringify({ label: 'Example', color: '#336699', note: 'Made by hand.' }));
  const i = updates.info();
  assert.equal(i.mode, 'managed');
  assert.deepEqual(i.managed, { label: 'Example', color: '#336699', note: 'Made by hand.', icon: false });
  assert.throws(() => updates.ask('check'), /made by hand/);
  fs.writeFileSync(process.env.LIBREHOST_YT_MANAGED, JSON.stringify({ label: 'x'.repeat(99), color: 'red; background:url(x)' }));
  assert.equal(updates.info().managed.label.length, 30);
  assert.equal(updates.info().managed.color, '');
  fs.rmSync(process.env.LIBREHOST_YT_MANAGED);
});

test('settings: the switch is on by default; seen versions take only version numbers', () => {
  assert.equal(settings.get().autoUpdate, true);
  assert.equal(settings.update({ autoUpdate: false }).autoUpdate, false);
  assert.equal(settings.update({ updateSeen: '0.4.1' }).updateSeen, '0.4.1');
  assert.equal(settings.update({ updateSeen: '<b>' }).updateSeen, '0.4.1');
  assert.equal(settings.update({ updateOfferSeen: '0.5.0' }).updateOfferSeen, '0.5.0');
});

test('update notes end at whole sentences, never mid-word (owner, Nov 29, 2026)', () => {
  // As 0.5.1's updater stored it: cut at 300 characters, in the middle of "the".
  const cutByOldUpdater = "The app keeps every channel video it has been given, so it never asks YouTube for the same videos twice. A channel's page opens from what the app already has, and More videos continues from where it left off, even days later. Channels you don't follow are kept for 30 days after you last looked at th";
  assert.equal(updates.brief(cutByOldUpdater), "The app keeps every channel video it has been given, so it never asks YouTube for the same videos twice. A channel's page opens from what the app already has, and More videos continues from where it left off, even days later.");
  // Short notes stay as they are; version numbers and "a.m." don't end a sentence.
  assert.equal(updates.brief('Small updates (for example, 0.4.1 to 0.4.2) install at 3 a.m. by themselves.'), 'Small updates (for example, 0.4.1 to 0.4.2) install at 3 a.m. by themselves.');
  // One sentence that is too long by itself ends at a word with "…".
  const long = `${'word '.repeat(80)}end.`;
  const b = updates.brief(long);
  assert.ok(b.endsWith('word…') && b.length <= 261, b);
  // Text without a full stop, cut short, also ends at a word.
  assert.equal(updates.brief('Faster pages and fewer requests to YouTube, with the sma', 40), 'Faster pages and fewer requests to…');
  assert.equal(updates.brief('No full stop but short'), 'No full stop but short');
  assert.equal(updates.brief(''), '');
  assert.equal(updates.brief(42), '');
  // The updater keeps whole items now (up to 1,000 characters), so the app has whole sentences to choose from.
  const md = `## 0.7.1 (Nov 29, 2026)\n\n- ${'A long note that goes on. '.repeat(20).trim()}\n`;
  assert.equal(up.notesBetween(md, '0.7.0', '0.7.1')[0].length, 'A long note that goes on. '.repeat(20).trim().length);
});

test('data copies before an update: named by time and version, only the newest two kept', () => {
  const name = up.copyName(new Date('2026-11-30T19:19:35.123Z'), '0.9.0');
  assert.equal(name, 'data-20261130T191935Z-before-0.9.0.tar.gz');
  const names = ['data-20261201T030000Z-before-0.9.1.tar.gz', name, 'data-20261129T010000Z-before-0.8.0.tar.gz',
    'data-20261202T030000Z-before-0.10.0.tar.gz', 'notes.txt', 'data-x-before-1.0.0.tar.gz', 'data-20261203T030000Z-before-1.0.0.tar.gz.part'];
  assert.deepEqual(up.copiesToDelete(names), ['data-20261129T010000Z-before-0.8.0.tar.gz', name]);
  assert.deepEqual(up.copiesToDelete(names.slice(0, 2)), []);
  assert.deepEqual(up.copiesToDelete([]), []);
});
