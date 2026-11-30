import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const library = await import('../server/library.js');
const backup = await import('../server/backup.js');
const settings = await import('../server/settings.js');

const A = 'UC' + 'a'.repeat(22), B = 'UC' + 'b'.repeat(22), C = 'UC' + 'c'.repeat(22);
const sub = id => library.subscriptions().find(s => s.id === id);

test('groups are off by default and start empty', () => {
  const s = settings.get();
  assert.equal(s.groupsOn, false);
  assert.equal(s.groupsShowUnassigned, true);
  assert.equal(s.groupsOnCards, true);
  assert.deepEqual(s.groupPick, []);
  assert.deepEqual(library.groups(), []);
});

test('names: trimmed, at most 50 characters, no doubles, not empty', () => {
  const g = library.addGroup('  Camping   trips ');
  assert.equal(g.name, 'Camping trips');
  assert.match(g.id, /^g[a-z0-9]+$/);
  assert.equal(library.addGroup('x'.repeat(80)).name.length, 50);
  assert.throws(() => library.addGroup('camping TRIPS'), /already have/);
  assert.throws(() => library.addGroup('   '), /Enter a name/);
  assert.throws(() => library.renameGroup(g.id, 'X'.repeat(50)), /already have/);
  assert.equal(library.renameGroup(g.id, 'Camping').find(x => x.id === g.id).name, 'Camping');
});

test('a channel can be in several groups; set, add, remove; unknown groups ignored', () => {
  const garage = library.addGroup('Garage'), welding = library.addGroup('Welding');
  library.subscribe({ id: A, name: 'Garage guy' });
  library.subscribe({ id: B, name: 'Welding school', groups: [welding.id, 'gnope'] });
  assert.equal(sub(A).groups, undefined); // unassigned
  assert.deepEqual(sub(B).groups, [welding.id]);
  library.assignGroups([A], 'set', [garage.id]);
  library.assignGroups([A, B], 'add', [welding.id]);
  assert.deepEqual(sub(A).groups, [garage.id, welding.id]);
  assert.deepEqual(sub(B).groups, [welding.id]);
  library.assignGroups([B], 'remove', [welding.id]);
  assert.equal(sub(B).groups, undefined);
  library.assignGroups([A], 'set', []);
  assert.equal(sub(A).groups, undefined);
  assert.throws(() => library.assignGroups([A], 'swap', []), /Unknown/);
});

test('subscribing again keeps the groups; deleting a group never unsubscribes, and undo puts it back', () => {
  const [garage, welding] = ['Garage', 'Welding'].map(n => library.groups().find(g => g.name === n));
  library.assignGroups([A], 'set', [garage.id, welding.id]);
  library.subscribe({ id: B, name: 'Welding school', groups: [welding.id] });
  library.subscribe({ id: A, name: 'Garage guy renamed' });
  assert.deepEqual(sub(A).groups, [garage.id, welding.id]);
  const removed = library.deleteGroup(welding.id);
  assert.deepEqual(removed.members.sort(), [A, B].sort());
  assert.deepEqual(sub(A).groups, [garage.id]);
  assert.equal(sub(B).groups, undefined);
  assert.equal(library.subscriptions().length, 2);
  library.undeleteGroup(removed);
  assert.ok(library.groups().some(g => g.id === welding.id && g.name === 'Welding'));
  assert.deepEqual(sub(B).groups, [welding.id]);
  assert.ok(sub(A).groups.includes(welding.id));
});

test('backups carry groups; merge adds missing groups and renames clashes', () => {
  const copy = backup.exportAll('test');
  assert.ok(copy.groups.length >= 3);
  assert.ok(copy.subscriptions.find(s => s.id === A).groups.length);
  const file = { app: 'librehost-yt', groups: [{ id: 'gzzz1', name: 'Garage' }, { id: 'gzzz2', name: 'Hollywood news' }],
    subscriptions: [{ id: C, name: 'Gossip', groups: ['gzzz2', 'gmissing'] }] };
  assert.equal(backup.preview(file).groups, 2);
  backup.restore(file, 'merge', 'test');
  const names = library.groups().map(g => g.name);
  assert.ok(names.includes('Garage (2)'));
  assert.ok(names.includes('Hollywood news'));
  assert.deepEqual(sub(C).groups, ['gzzz2']);
  backup.restore(file, 'replace', 'test');
  assert.deepEqual(library.groups().map(g => g.id), ['gzzz1', 'gzzz2']);
});

test('group order: saved as given, unknown ids ignored, missing groups kept at the end', () => {
  const ids = library.groups().map(g => g.id);
  assert.ok(ids.length >= 2);
  const rev = [...ids].reverse();
  assert.deepEqual(library.orderGroups([...rev, 'gnope', 42]).map(g => g.id), rev);
  assert.deepEqual(library.orderGroups([ids[1]]).map(g => g.id), [ids[1], ...rev.filter(x => x !== ids[1])]);
  assert.equal(library.orderGroups('junk').length, ids.length);
});

test('Unassigned position: a number from -1 (last) up, default 0', () => {
  assert.equal(settings.get().groupsUnassignedAt, 0);
  assert.equal(settings.update({ groupsUnassignedAt: 3 }).groupsUnassignedAt, 3);
  assert.equal(settings.update({ groupsUnassignedAt: -1 }).groupsUnassignedAt, -1);
  assert.equal(settings.update({ groupsUnassignedAt: -9 }).groupsUnassignedAt, -1);
  assert.equal(settings.update({ groupsUnassignedAt: 'x' }).groupsUnassignedAt, -1);
});

test('group choices: hidden groups are saved, and a deleted group leaves both lists', () => {
  const s = settings.update({ groupPick: [], groupSkip: ['gaaa', 'unassigned'] });
  assert.deepEqual(s.groupSkip, ['gaaa', 'unassigned']);
  assert.deepEqual(settings.forgetGroup('gaaa').groupSkip, ['unassigned']);
  settings.update({ groupPick: ['gbbb'], groupSkip: [] });
  assert.deepEqual(settings.forgetGroup('gbbb').groupPick, []); // its last group gone: All
  assert.deepEqual(settings.forgetGroup('gnone').groupSkip, []);
  settings.update({ groupPick: [], groupSkip: [] });
});
