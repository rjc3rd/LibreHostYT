// A brand-new install isn't empty: popular, general-interest channels are subscribed from the
// start (the project owner's list of Nov 24, 2026, which also fills the README screenshots, plus
// NetworkChuck and Wolfgang's Channel, added Nov 27 after the owner invited both to try the app,
// Asmongold TV, penguinz0 and PewDiePie, added Nov 30, and channels from Rumble, Odysee and
// BitChute with starter groups, added Dec 1, all at the owner's request). Only on a fresh data
// folder; an existing install never gets them on an update. Settings → Import can remove them so
// an imported list replaces them.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as library from './library.js';
import * as youtube from './youtube.js';
import * as feed from './feed.js';
import { isOther } from './ids.js';

// Starter groups (owner, Dec 1, 2026): a few groups, with every starter channel in one except two
// left unassigned on purpose, so the Unassigned choice shows what it is for. Groups are switched
// on for new installs; they can be renamed, removed or switched off in Settings.
export const STARTER_GROUPS = [
  { id: 'gscience', name: 'Science' },
  { id: 'gtech', name: 'Tech' },
  { id: 'gcommentary', name: 'Commentary' },
  { id: 'gnews', name: 'News & Politics' },
];

// Plus channels from Rumble, Odysee and BitChute (owner's picks, Dec 1, 2026): popular there and
// fine for anyone to see on a first visit. They show only while that site is switched on.
export const STARTER = [
  { id: 'UC6107grRI4m0o2-emgoDnAA', name: 'SmarterEveryDay', group: 'gscience' },
  { id: 'UCEIwxahdLz7bap-VDs9h35A', name: 'Steve Mould', group: 'gscience' },
  { id: 'UCFhXFikryT4aFcLkLw2LBLA', name: 'NileRed', group: 'gscience' },
  { id: 'UCHnyfMqiRRG1u-2MsSQLbXA', name: 'Veritasium', group: 'gscience' },
  { id: 'odysee:@MinutePhysics:589276465a23c589801d874f484cc39f307d7ec7', name: 'minutephysics', group: 'gscience' },
  { id: 'UCWFKCr40YwOZQx8FHU_ZqqQ', name: 'JerryRigEverything', group: 'gtech' },
  { id: 'UCMiJRAwDNSNzuYeN2uWa0pA', name: 'Mrwhosetheboss', group: 'gtech' },
  { id: 'UC9x0AN7BWHpCDHSm9NiJFJQ', name: 'NetworkChuck', group: 'gtech' },
  { id: 'UCsnGwSIHyoYN0kiINAGUKxg', name: 'Wolfgang\'s Channel', group: 'gtech' },
  { id: 'rumble:c:SwitchedToLinux', name: 'SwitchedToLinux', group: 'gtech' },
  { id: 'odysee:@DistroTube:2332c0df0bd5e046db04fe7e3e79f756d35a1523', name: 'DistroTube', group: 'gtech' },
  { id: 'odysee:@rossmanngroup:aa5544b6778d3620d57d8dcd3229c6c59354857a', name: 'Louis Rossmann', group: 'gtech' },
  { id: 'odysee:@samtime:1487afc813124abbeb0629d2172be0f01ccec3bf', name: 'SAMTIME', group: 'gtech' },
  { id: 'UCQeRaTukNYft1_6AZPACnog', name: 'Asmongold TV', group: 'gcommentary' },
  { id: 'UCq6VFHwMzcMXbuKyG7SQYIg', name: 'penguinz0', group: 'gcommentary' },
  { id: 'bitchute:c:hybM74uIHJKg', name: 'The Dave Cullen Show', group: 'gcommentary' },
  { id: 'rumble:c:bongino', name: 'The Dan Bongino Show', group: 'gnews' },
  { id: 'bitchute:c:rm5OuyCakPBo', name: 'VivaFrei', group: 'gnews' },
  // Unassigned on purpose.
  { id: 'UC-lHJZR3Gqxm24_Vd_AJ5Yw', name: 'PewDiePie' },
  { id: 'rumble:c:powerslap', name: 'Power Slap' },
];
const IDS = new Set(STARTER.map(s => s.id));

// One channel blocked from the start (owner, Nov 24, 2026): automated Stack Exchange
// read-aloud videos that crowd tech searches. One click in Settings unblocks it.
export const PRE_BLOCKED = [
  { id: 'UCPF-oYb2-xN5FbCXy0167Gg', name: 'Roel Van de Paar' },
];

// Fresh = none of the user's own lists has ever been written.
export function isFreshDataFolder(dir = store.DATA_DIR) {
  return !['subscriptions', 'settings', 'history', 'blocked', 'saved'].some(n => fs.existsSync(path.join(dir, `${n}.json`)));
}

export function addIfFresh() {
  if (!isFreshDataFolder()) return false;
  const now = Date.now();
  store.save('groups', STARTER_GROUPS.map(g => ({ ...g })));
  store.save('subscriptions', STARTER.map(({ group, ...s }, i) => ({ ...s, avatar: '', addedAt: now + i, starter: true, ...(group ? { groups: [group] } : {}) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })));
  // Groups on from the start. Only this one key is written, so the first-visit questions still come.
  store.save('settings', { groupsOn: true });
  store.save('blocked', PRE_BLOCKED.map(b => ({ ...b, avatar: '', at: now })));
  return true;
}

// First run: check these at once, not at the slow background pace, so
// Subscriptions fills within seconds of the first visit. Pictures too.
export async function checkNow() {
  await Promise.all(STARTER.map(async s => {
    try { await feed.checkChannel(s.id); } catch (err) { console.error(`starter: ${s.id}: ${err.message}`); }
    // The other sites' channels get their name and picture in the same check.
    if (isOther(s.id)) return;
    try { const c = await youtube.channelPage(s.id); library.updateChannelInfo(s.id, { name: c.name, avatar: c.avatar }); } catch { /* picture comes later */ }
  }));
  // The pre-blocked channel's picture, for its chip in Settings.
  for (const b of PRE_BLOCKED) {
    try {
      const c = await youtube.channelPage(b.id);
      const list = library.blocked().map(x => (x.id === b.id && !x.avatar && c.avatar ? { ...x, avatar: c.avatar.replace(/=s\d+-/, '=s176-') } : x));
      store.save('blocked', list);
    } catch { /* fine without it */ }
  }
  store.flushAll();
}

// The starter channels the user still has (for Import's "Remove the starter channels").
export function stillSubscribed() { return library.subscriptions().filter(s => s.starter && IDS.has(s.id)); }

// Removing the starter channels also removes the starter groups that are left empty.
export function removeAll() {
  const list = library.subscriptions().filter(s => !(s.starter && IDS.has(s.id)));
  store.save('subscriptions', list);
  const used = new Set(list.flatMap(s => s.groups || []));
  const starterIds = new Set(STARTER_GROUPS.map(g => g.id));
  const groups = library.groups();
  const keep = groups.filter(g => !starterIds.has(g.id) || used.has(g.id));
  if (keep.length !== groups.length) store.save('groups', keep);
  return list;
}
