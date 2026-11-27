// A brand-new install isn't empty: eight popular, general-interest channels are
// subscribed from the start (the project owner's list of Nov 24, 2026, which also fills the
// README screenshots, plus NetworkChuck and Wolfgang's Channel, added Nov 27 after the owner
// invited both to try the app). Only on
// a fresh data folder; an existing install never gets them on an update.
// Settings → Import can remove them so an imported list replaces them.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as library from './library.js';
import * as youtube from './youtube.js';
import * as feed from './feed.js';

export const STARTER = [
  { id: 'UC6107grRI4m0o2-emgoDnAA', name: 'SmarterEveryDay' },
  { id: 'UCEIwxahdLz7bap-VDs9h35A', name: 'Steve Mould' },
  { id: 'UCWFKCr40YwOZQx8FHU_ZqqQ', name: 'JerryRigEverything' },
  { id: 'UCMiJRAwDNSNzuYeN2uWa0pA', name: 'Mrwhosetheboss' },
  { id: 'UCFhXFikryT4aFcLkLw2LBLA', name: 'NileRed' },
  { id: 'UCHnyfMqiRRG1u-2MsSQLbXA', name: 'Veritasium' },
  { id: 'UC9x0AN7BWHpCDHSm9NiJFJQ', name: 'NetworkChuck' },
  { id: 'UCsnGwSIHyoYN0kiINAGUKxg', name: 'Wolfgang\'s Channel' },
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
  store.save('subscriptions', STARTER.map((s, i) => ({ ...s, avatar: '', addedAt: now + i, starter: true }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })));
  store.save('blocked', PRE_BLOCKED.map(b => ({ ...b, avatar: '', at: now })));
  return true;
}

// First run: check these at once, not at the slow background pace, so
// Subscriptions fills within seconds of the first visit. Pictures too.
export async function checkNow() {
  await Promise.all(STARTER.map(async s => {
    try { await feed.checkChannel(s.id); } catch (err) { console.error(`starter: ${s.id}: ${err.message}`); }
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

export function removeAll() {
  const list = library.subscriptions().filter(s => !(s.starter && IDS.has(s.id)));
  store.save('subscriptions', list);
  return list;
}
