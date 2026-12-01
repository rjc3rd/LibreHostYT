// The sites besides YouTube (owner, Nov 30, 2026). Each reader has the same parts: add (a channel by
// its address), channel (its newest videos, for the background check), picks (for Home), description
// and videoInfo (for the watch page), player (the embedded player's address) and channelUrl.
// Adding another site means one more reader and one more line here.
import * as rumble from './rumble.js';
import * as odysee from './odysee.js';
import * as bitchute from './bitchute.js';
import { siteOf } from './ids.js';
import * as settings from './settings.js';

export const SITES = { rumble, odysee, bitchute };
export const reader = id => SITES[siteOf(id)] || null;
// Each site has its own Settings switch ("rumble", "odysee", "bitchute"); YouTube is always on.
export const siteOn = site => site === 'youtube' || (site in SITES && settings.get()[site] !== false);
// The site a pasted channel address belongs to.
export function byAddress(input) {
  for (const [key, mod] of Object.entries(SITES)) if (mod.parseChannelAddress(input)) return key;
  return '';
}
