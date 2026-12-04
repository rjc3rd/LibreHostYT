// Settings with the defaults a brand-new install starts with (agreed with the
// project owner, Nov 24, 2026: a first look like a normal YouTube page).
import * as store from './store.js';

export const DEFAULTS = {
  // Updates (Settings → Updates; read by the nightly updater, installer/librehost-yt-update.mjs)
  autoUpdate: true,           // install small updates (0.4.1 → 0.4.2) by themselves at night
  updateSeen: '',             // the version whose "updated itself to …" note was closed
  updateOfferSeen: '',        // the bigger version whose "is available" note was closed
  theme: 'system',            // 'system' | 'dark' | 'light'
  palette: 'libre',           // color theme, the same five as Libre Host Panel
  landing: 'subscriptions',   // 'subscriptions' | 'home'
  showExplore: true,          // Explore page (News, Sports, Live, Music) in the side bar
  viewType: 'grid',           // 'grid' | 'list'
  cardSize: 'default',        // video card size: 'smaller' | 'default' | 'bigger' | 'biggest'
  region: 'US',               // a new install picks it from the browser's language on the first visit
  // Search box
  searchSuggestions: true,    // YouTube's suggested searches while typing (asks YouTube from the VM)
  rememberSearches: true,     // recent searches under the empty search box, kept on the VM
  // Subscriptions feed
  perChannel: 5,              // Subscriptions shows up to this many of each channel's newest videos (1-25; owner, Nov 28)
  maxAgeDays: 0,              // 0 = no age limit
  subsSort: 'latest',         // Subscriptions order: 'latest' | 'popular' | 'oldest' (sorts what's already kept)
  subsAutoRefresh: true,      // new videos go into an open Subscriptions page after a countdown; off: a count by Refresh
  // Watched videos
  watched: 'dim',             // 'hide' | 'dim'
  rememberHistory: true,
  resume: true,
  // Player
  theater: false,
  autoplay: true,
  autoplayNext: false,
  hoverPreview: true,         // youtube.com's "Inline playback": a thumbnail plays muted under the mouse
  hoverGrow: true,            // a preview that keeps playing grows to theater size over the blurred page (owner, Nov 29)
  hoverGrowAfter: 30,         // seconds of preview before it grows: 15, 30, 45 or 60
  previewSound: false,        // remembered from the preview's own sound button
  previewCaptions: false,     // remembered from the preview's own captions button
  dataSaver: false,           // for mobile data: no theater, small thumbnails, no auto next
  // Show or hide (true = shown)
  showViews: true,
  showSubscribers: true,
  showShareActions: true,
  showComments: true,
  showDescription: true,
  showUpNext: true,
  showLiveChat: false,        // YouTube's chat window beside live streams
  // Extra tabs on channel pages (Videos is always there; Shorts follows showShorts)
  tabLive: false,
  tabChannels: false,
  tabPlaylists: false,
  tabPosts: false,            // (tabPlaylists covers Playlists and Podcasts)
  showLive: false,
  showUpcoming: false,
  showMembersOnly: false,     // "Members only" / "Members first" videos (only paying channel members can play them)
  showShorts: false,
  showRailAvatars: true,
  showLikes: false,
  calmTitles: false,
  markSubscribed: true,       // icon after the channel name outside Subscriptions
  railLabels: true,
  commentsSort: 'top',
  blockedWords: [],
  // Other sites (owner, Nov 30, 2026): their channels in Channels, their videos in Subscriptions and
  // their picks on Home. Off hides them and stops checking them; the subscriptions are kept.
  rumble: true,
  odysee: true,
  bitchute: true,
  subsSiteSkip: [],           // sites unticked on Subscriptions' site row (owner, Nov 30, 2026)
  chanSiteSkip: [],           // sites unticked on the Channels page's row (owner, Dec 1, 2026)
  histSiteSkip: [],           // sites unticked on the History page's row (owner, Dec 1, 2026)
  homeSkip: [],               // sites unticked on Home's row ('youtube', 'rumble', 'odysee', 'bitchute'); new sites show by themselves
  // Groups (owner, Nov 26): off = one combined list, exactly as before; the groups are kept.
  groupsOn: false,
  groupsShowUnassigned: true, // channels with no group show in every group
  groupsOnCards: true,        // the group tag under views and age on Subscriptions cards
  groupPick: [],              // what Subscriptions shows: [] = All, else group ids and/or 'unassigned'
  groupSkip: [],              // with groupPick empty: the groups unticked from All (owner, Nov 30)
  groupsUnassignedAt: 0,      // where Unassigned sits among the groups in that row (0 = first, -1 = last)
  // Settings page layout (owner, Dec 4, 2026): section ids, such as 'appearance' or 'show-or-hide'.
  settingsOpen: ['appearance'], // the sections shown open; a new install opens on Appearance (owner, Dec 4)
  settingsOrder: [],          // the sections in the owner's order; [] = the usual order
};

const LIMITS = {
  perChannel: [1, 25], maxAgeDays: [0, 365], groupsUnassignedAt: [-1, 100], hoverGrowAfter: [15, 60],
};
const CHOICES = {
  theme: ['system', 'dark', 'light'], palette: ['libre', 'violet', 'ocean', 'forest', 'ember'], landing: ['subscriptions', 'home'], viewType: ['grid', 'list'], cardSize: ['smaller', 'default', 'bigger', 'biggest'],
  watched: ['hide', 'dim'], subsSort: ['latest', 'popular', 'oldest'], commentsSort: ['top', 'new'],
};

// True until settings are saved for the first time (a brand-new install).
export function isFresh() { return !('region' in store.load('settings', {})); }

// Saved keys that are no longer settings (e.g. the removed SponsorBlock ones) are dropped.
export function get() {
  const saved = store.load('settings', {});
  // A saved choice that no longer exists (e.g. the removed 'original' colors) falls back to the default.
  return Object.fromEntries(Object.keys(DEFAULTS).map(k => {
    let v = k in saved && (!CHOICES[k] || CHOICES[k].includes(saved[k])) ? saved[k] : DEFAULTS[k];
    // A saved number outside today's range (perChannel went from 1-30 to 1-25 in 0.7.0) is brought inside it.
    if (LIMITS[k] && typeof v === 'number') v = Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], v));
    return [k, v];
  }));
}

// Only known keys, right types, sane ranges.
export function update(patch) {
  const next = get();
  for (const [k, v] of Object.entries(patch || {})) {
    if (!(k in DEFAULTS)) continue;
    const d = DEFAULTS[k];
    if (typeof d === 'boolean') next[k] = !!v;
    else if (typeof d === 'number') {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n)) continue;
      const [lo, hi] = LIMITS[k] || [0, 1e9];
      next[k] = Math.min(hi, Math.max(lo, n));
    } else if (Array.isArray(d)) {
      if (Array.isArray(v)) next[k] = [...new Set(v.map(x => String(x).trim()).filter(Boolean).map(x => x.slice(0, 100)))].slice(0, 200);
    } else if (CHOICES[k]) { if (CHOICES[k].includes(v)) next[k] = v; }
    else if (k === 'region') { if (/^[A-Z]{2}$/.test(v)) next[k] = v; }
    else if (k === 'updateSeen' || k === 'updateOfferSeen') { if (/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v)) next[k] = v; }
  }
  store.save('settings', next);
  return next;
}

// A deleted group leaves both group choices; a pick that loses its last group becomes All.
export function forgetGroup(id) {
  const { groupPick, groupSkip } = get();
  if (!groupPick.includes(id) && !groupSkip.includes(id)) return get();
  return update({ groupPick: groupPick.filter(x => x !== id), groupSkip: groupSkip.filter(x => x !== id) });
}
