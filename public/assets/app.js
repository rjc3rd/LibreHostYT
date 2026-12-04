// LibreHost YT — browser side. One page; each view is drawn from the VM's JSON API.
// Videos play in YouTube's own embedded player, straight from YouTube to this browser.

// ---------------- helpers ----------------
const $ = s => document.querySelector(s);
const SVG_NS = 'http://www.w3.org/2000/svg';

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const PATHS = {
  rss: 'M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14M6 18.5h.01',
  home: 'M3.5 10.5 12 4l8.5 6.5V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z',
  users: 'M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20a6.5 6.5 0 0 1 13 0M15.5 11.5l2 2 4-4.5',
  clock: 'M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3 4v4h4',
  pin: 'M9 3.5h6l-1 6 3.5 3.5h-11L10 9.5zM12 13v7.5',
  bookmark: 'M6.5 3.5h11v17L12 16.5l-5.5 4z',
  bookmarkFill: 'M6.5 3.5h11v17L12 16.5l-5.5 4z',
  sliders: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.8-4.8',
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  refresh: 'M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4',
  more: 'M12 5.5h.01M12 12h.01M12 18.5h.01',
  moreH: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  newTab: 'M8 8V4.5h11.5V16H16M4.5 8H16v11.5H4.5z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  theater: 'M3 6.5h18v11H3z',
  normal: 'M3 6.5h12v11H3zM18 8.5v7',
  fullscreen: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  fullscreenExit: 'M9 4v5H4M15 4v5h5M15 20v-5h5M9 20v-5H4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6 6 18',
  userPlus: 'M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  mic: 'M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3ZM6 11.5a6 6 0 0 0 12 0M12 17.5V21',
  play: 'M7 4.5v15l12-7.5z',
  userCheck: 'M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20a6.5 6.5 0 0 1 13 0M15.5 11.5l2 2 4-4.5',
  userMinus: 'M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20a6.5 6.5 0 0 1 13 0M16 11h6',
  block: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.6 5.6l12.8 12.8',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  eyeOff: 'M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-2.8 3.4M6.6 6.7C4 8.5 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.6 0 3-.4 4.2-1',
  menu: 'M4 7h16M4 12h16M4 17h16',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  trash: 'M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13',
  sort: 'M7 4v16M3.5 16.5 7 20l3.5-3.5M14 6h7M14 12h5M14 18h3',
  lock: 'M6.5 10.5h11a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1ZM8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM15.5 8.5l-2 5-5 2 2-5z',
  upload: 'M12 15V4M7.5 8.5 12 4l4.5 4.5M4.5 15v4a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4',
  volume: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  volumeOff: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5',
  chevronDown: 'M6.5 9.5 12 15l5.5-5.5',
  grip: 'M9 6h0M15 6h0M9 12h0M15 12h0M9 18h0M15 18h0',
  tag: 'M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.3 7.3a1 1 0 0 1-1.4 0zM8 8h.01',
  plus: 'M12 5v14M5 12h14',
  thumbUp: 'M7.5 10.5v9h-3v-9zM7.5 10.5l3.5-7a2 2 0 0 1 2 2.3L12.4 9.5h5.4a2 2 0 0 1 2 2.4l-1.3 6a2 2 0 0 1-2 1.6H7.5',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z',
  shieldOff: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM4 4l16 16',
  cc: 'M4.5 5.5h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1ZM10.5 10.2a2 2 0 1 0 0 3.6M16.5 10.2a2 2 0 1 0 0 3.6',
};

// replaceChildren that skips null/false (conditional parts)
function put(el, ...kids) { el.replaceChildren(...kids.flat(Infinity).filter(k => k != null && k !== false)); }

function icon(name, cls) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  if (cls) s.setAttribute('class', cls);
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', PATHS[name] || '');
  if (name === 'bookmarkFill') p.setAttribute('fill', 'currentColor');
  if (name === 'grip') s.setAttribute('stroke-width', '3.2');
  s.append(p);
  return s;
}

async function api(path, body) {
  const opts = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const r = await fetch(`/api${path}`, opts);
  let data = {};
  try { data = await r.json(); } catch { /* empty */ }
  // nginx answers an oversized upload itself, without the app's JSON message.
  if (!r.ok) throw new Error(data.error || (r.status === 413 ? 'That is too large for the app.' : `Request failed (${r.status})`));
  if (body !== undefined) { const what = TAB_NEWS.find(([re]) => re.test(path))?.[1]; if (what) tellTabs(what); }
  return data;
}

// ---------------- other open tabs (owner, Nov 28, 2026) ----------------
// A change in one tab shows in every other open tab of the app in this browser, in place, with no
// reload: subscribe and unsubscribe, groups, levels, blocking, a restore. The tab that made the
// change sends one short note; each other tab asks the VM for the current lists and updates its
// Subscribe buttons, subscribed marks, side bar pictures, group tags and the page it shows.
// Other browsers and devices see the change the next time they open a page.
const TAB_NEWS = [[/^\/(subscribe|unsubscribe|subscribe-many|unsubscribe-many|subscriptions\/)/, 'subs'],
  [/^\/groups\//, 'groups'], [/^\/levels\/pin/, 'levels'], [/^\/(block|unblock)$/, 'blocked'], [/^\/restore$/, 'subs'],
  [/^\/settings$/, 'settings'], [/^\/quick\//, 'quick']];
const tabLine = (() => { try { return new BroadcastChannel('librehost-yt'); } catch { return null; } })();
let tabNews = new Set(), tabTimer = null;
function tellTabs(what) {
  if (!tabLine) return;
  tabNews.add(what);
  clearTimeout(tabTimer);   // several changes in a row go out as one note
  tabTimer = setTimeout(() => { try { tabLine.postMessage({ what: [...tabNews] }); } catch { /* closed */ } tabNews = new Set(); }, 150);
}
if (tabLine) tabLine.onmessage = e => { if (Array.isArray(e.data?.what)) syncFromVm(e.data.what).catch(() => {}); };
async function syncFromVm(what) {
  const before = new Set(S.subs.map(x => x.id));
  const st = await api('/state');
  S.subs = st.subscriptions; S.groups = st.groups || []; S.blocked = st.blocked || S.blocked;
  const after = new Set(S.subs.map(x => x.id));
  // A change in Settings (owner, Dec 1, 2026): the parts every page shares follow at once (colors,
  // card size, side bar, subscribed marks, and the top bar's hint for the sites switched on). The
  // page itself is never redrawn, so a paused video stays where it is; it follows on the next page.
  if (what.includes('settings')) {
    S.settings = st.settings;
    applyTheme(S.settings.theme); applyPalette(S.settings.palette); applyCardSize(S.settings.cardSize);
    $('#shell').classList.toggle('labels', !!S.settings.railLabels);
    refreshTopbar();
  }
  if (what.includes('quick')) { S.quick = st.quick || []; refreshQuick(); }
  drawRail(); markSubscribed(); refreshTags();
  for (const id of new Set([...before, ...after])) if (before.has(id) !== after.has(id)) document.dispatchEvent(new CustomEvent('subs-changed', { detail: id }));
  document.dispatchEvent(new CustomEvent('tabs-synced', { detail: { what } }));
}

function ago(ts) {
  if (!ts) return '';
  const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
  const units = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [n, u] of units) if (s >= n) { const k = Math.floor(s / n); return `${k} ${u}${k > 1 ? 's' : ''} ago`; }
  return 'just now';
}

function shortAgo(age) {
  // "1mo ago" -> "1 month ago" etc. for YouTube-provided strings.
  return String(age || '').replace(/^(\d+)\s*(mo|y|w|d|h|m|s)\s+ago$/i, (_, n, u) => {
    const name = { mo: 'month', y: 'year', w: 'week', d: 'day', h: 'hour', m: 'minute', s: 'second' }[u.toLowerCase()];
    return `${n} ${name}${n === '1' ? '' : 's'} ago`;
  });
}

function views(v) {
  if (!v) return '';
  return /view|watching/i.test(v) ? v.replace(/^No views$/, 'No views') : `${v} views`;
}

// "1.2M" / "388K" / "1,234" / "No views" as a number, for sorting by views.
function viewCount(v) {
  const m = /([\d.,]+)\s*([KMB])?/i.exec(String(v || '').replace(/^No views$/i, '0'));
  if (!m) return 0;
  return parseFloat(m[1].replace(/,/g, '')) * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || '').toUpperCase()] || 1) || 0;
}

function duration(sec) {
  sec = Math.round(sec || 0);
  const h_ = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h_ ? `${h_}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
}

function calm(t) {
  return String(t || '').replace(/([!?])\1+/g, '$1').replace(/\b([A-Z][A-Z'’]{3,})\b/g, w => w[0] + w.slice(1).toLowerCase());
}
const title = t => (S.settings.calmTitles ? calm(t) : t);

// YouTube images come through the VM (same site), so privacy extensions
// don't block them as third-party images.
function viaVm(src) {
  if (!src) return '';
  try {
    const u = new URL(src.startsWith('//') ? `https:${src}` : src);
    if (u.hostname === 'i.ytimg.com' || (/^i\d\.ytimg\.com$/.test(u.hostname) && u.pathname.startsWith('/s_p/'))) {
      const q = new URLSearchParams();
      for (const k of ['sqp', 'rs']) if (u.searchParams.get(k)) q.set(k, u.searchParams.get(k));
      return `/img${u.pathname}${q.size ? `?${q}` : ''}`;
    }
    if (/^yt\d?\.(ggpht|googleusercontent)\.com$/.test(u.hostname)) return `/img/a?u=${encodeURIComponent(u.href)}`;
    // Rumble's, Odysee's and BitChute's own image servers, through the VM like YouTube's.
    if (/^(([a-z0-9-]+\.)+rumble\.cloud|thumbs\.odycdn\.com|thumbnails\.odycdn\.com|thumbnails\.lbry\.com|static-\d{1,2}\.bitchute\.com)$/i.test(u.hostname)) return `/img/r?u=${encodeURIComponent(u.href)}`;
  } catch { /* not a URL */ }
  return src;
}

function img(src, cls, alt = '') {
  if (!src) return h('div', { class: `ph ${cls || ''}`, 'aria-hidden': 'true' });
  return h('img', { src: viaVm(src), class: cls, alt, loading: 'lazy', decoding: 'async' });
}

function richText(runs) {
  const out = h('div', { class: 'rich' });
  for (const r of runs || []) {
    if (r.url && r.url.startsWith('/')) out.append(h('a', { href: r.url, 'data-link': true }, r.text));
    else if (r.url && /^https?:\/\//.test(r.url)) {
      // YouTube links stay in this app; everything else opens in a new tab.
      const inner = internalUrl(r.url);
      out.append(inner ? h('a', { href: inner, 'data-link': true }, r.text) : h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer' }, r.text));
    } else out.append(r.text);
  }
  return out;
}

// youtube.com/@name (and the older /c/name and /user/name): look the channel up, then show it
// at its usual /channel/UC… address. The extension and pasted links send people here.
async function openChannelByName(view, alive, kind, name) {
  view.append(h('div', { class: 'empty' }, h('p', {}, `Opening ${kind === '@' ? '@' : kind}${name}…`)));
  let r;
  try { r = await api(`/resolve-channel?path=${encodeURIComponent(kind + name)}`); } catch (err) {
    if (!alive()) return;
    const yt = `https://www.youtube.com/${kind}${encodeURIComponent(name)}`;
    view.replaceChildren(h('div', { class: 'empty' }, h('h2', {}, 'This channel could not be opened'), h('p', {}, err.message),
      h('a', { class: 'btn', href: yt, target: '_blank', rel: 'noopener' }, icon('external'), 'Open on YouTube')));
    return;
  }
  if (alive()) go(`/channel/${r.id}`, { replace: true });
}

function internalUrl(u) {
  try {
    const x = new URL(u);
    if (/(^|\.)youtube\.com$/.test(x.hostname) && x.pathname === '/watch' && x.searchParams.get('v')) return `/watch?v=${x.searchParams.get('v')}${/^[\w-]{10,64}$/.test(x.searchParams.get('list') || '') ? `&list=${x.searchParams.get('list')}` : ''}${x.searchParams.get('t') ? `&t=${parseInt(x.searchParams.get('t'), 10) || 0}` : ''}`;
    if (x.hostname === 'youtu.be' && /^\/[\w-]{11}$/.test(x.pathname)) return `/watch?v=${x.pathname.slice(1)}`;
    if (/(^|\.)youtube\.com$/.test(x.hostname) && x.pathname === '/playlist' && /^[\w-]{10,64}$/.test(x.searchParams.get('list') || '')) return `/playlist?list=${x.searchParams.get('list')}`;
    if (/(^|\.)youtube\.com$/.test(x.hostname) && /^\/channel\/UC[\w-]{22}$/.test(x.pathname)) return x.pathname;
    const named = /^\/(@[^/]+|c\/[^/]+|user\/[^/]+)(?:\/[a-z]+)?\/?$/.exec(x.pathname);
    if (/(^|\.)youtube\.com$/.test(x.hostname) && named) return `/${named[1]}`;
  } catch { /* not a URL */ }
  return '';
}

// The site a pasted link belongs to (owner, Dec 1, 2026), for the top bar's label: 'rumble',
// 'odysee' or 'bitchute' for those sites' addresses, else '' (YouTube links and words).
function linkSite(v) {
  const m = /^(?:https?:\/\/)?(?:[a-z]+\.)?(rumble|odysee|bitchute)\.com\/\S*$/i.exec(String(v || '').trim());
  return m ? m[1].toLowerCase() : '';
}

// ---------------- app state ----------------
const S = { settings: {}, subs: [], groups: [], blocked: [], saved: new Set(), quick: [], feed: {}, version: '', fresh: false, starter: 0, https: { available: false, names: [] } };
const subscribed = id => S.subs.some(s => s.id === id);

// ---------------- Other sites: Rumble, Odysee, BitChute (owner, Nov 30, 2026) ----------------
// Their channels and videos live beside the YouTube ones, with the site's name as the id's prefix
// ("rumble:…", "odysee:…", "bitchute:…"). Their channel names link to the channel on its own site
// (the app has no channel page for them), and their videos play on the app's watch page in the
// site's own embedded player. Each site has its own switch in Settings → Search and sites.
const SITE_LABEL = { youtube: 'YouTube', rumble: 'Rumble', odysee: 'Odysee', bitchute: 'BitChute' };
const OTHER_SITES = ['rumble', 'odysee', 'bitchute'];
const siteOf = id => (typeof id === 'string' && OTHER_SITES.includes(id.split(':')[0]) ? id.split(':')[0] : 'youtube');
const isOther = id => siteOf(id) !== 'youtube';
const siteOn = site => site === 'youtube' || S.settings[site] !== false;
const otherSitesOn = () => OTHER_SITES.filter(siteOn);
// Subscriptions the pages show: another site's only while that site is on.
const shownSubs = () => S.subs.filter(s => siteOn(siteOf(s.id)));
function siteChannelUrl(id) {
  const [site, ...rest] = String(id || '').split(':');
  if (site === 'rumble' && /^(c|user)$/.test(rest[0])) return `https://rumble.com/${rest[0]}/${rest[1]}`;
  if (site === 'odysee' && rest.length === 2) return `https://odysee.com/@${encodeURIComponent(rest[0].slice(1))}:${rest[1]}`;
  if (site === 'bitchute' && rest[0] === 'c') return `https://www.bitchute.com/channel/${rest[1]}/`;
  return '';
}
// Where a channel name or picture goes: its channel page inside the app (owner, Nov 30, 2026: the
// other sites' channels too; their page has a button to open the channel on its own site).
const chanHref = id => (isOther(id) ? `/site-channel?id=${encodeURIComponent(id)}` : `/channel/${id}`);
const chanLink = (id, attrs, ...kids) => h('a', { ...attrs, href: chanHref(id), 'data-link': true }, ...kids);
const videoPageUrl = v => (isOther(v.id) ? v.url || '' : `https://www.youtube.com/watch?v=${v.id}`);
// The small site label on video cards (other sites only) and under names on Channels: words, no logos.
// YouTube videos get the label too while any other site is switched on (owner, Dec 1, 2026), so
// every card says where it comes from; with YouTube alone it goes without saying.
const sourceMark = id => (isOther(id) || otherSitesOn().length ? h('span', { class: `src-mark ${siteOf(id)}`, title: `A ${SITE_LABEL[siteOf(id)]} channel` }, SITE_LABEL[siteOf(id)]) : null);
// The site pill under each name on the Channels page (owner, Nov 30, 2026): plain words, no logos.
// Shown only while more than one site is in use; with YouTube alone every card would say the same.
const moreThanOneSite = () => S.subs.some(s => isOther(s.id) && siteOn(siteOf(s.id)));
const sitePill = id => h('span', { class: `src-mark site ${siteOf(id)}` }, SITE_LABEL[siteOf(id)]);
// Sites in use on Subscriptions: YouTube, and each other site that is on and has a channel you follow.
const subsSites = () => ['youtube', ...OTHER_SITES.filter(k => siteOn(k) && S.subs.some(s => siteOf(s.id) === k))];
// The sites ticked on Subscriptions' row (owner, Nov 30, 2026); one always stays ticked.
const subsSitesPicked = () => { const all = subsSites(), p = all.filter(k => !(S.settings.subsSiteSkip || []).includes(k)); return p.length ? p : all; };
const subsSiteShown = site => subsSitesPicked().includes(site);

async function loadState() {
  const st = await api('/state');
  S.settings = st.settings; S.subs = st.subscriptions; S.groups = st.groups || []; S.blocked = st.blocked;
  S.saved = new Set(st.savedIds); S.quick = st.quick || []; S.feed = st.feed; S.version = st.version;
  S.build = st.build || '';
  S.timeZone = st.timeZone || 'UTC';
  S.updates = st.updates || { mode: 'unavailable' };
  S.damaged = st.damaged || [];
  S.fresh = !!st.fresh; S.starter = st.starter || 0; S.https = st.https || { available: false, names: [] };
  applyTheme(S.settings.theme);
  applyPalette(S.settings.palette);
  $('#shell').classList.toggle('labels', !!S.settings.railLabels);
  applyCardSize(S.settings.cardSize);
  document.documentElement.classList.toggle('qp-on', S.quick.length > 0);
}
function applyCardSize(v) {
  if (v && v !== 'default') document.documentElement.dataset.cards = v;
  else delete document.documentElement.dataset.cards;
}

function applyTheme(t) {
  try { localStorage.setItem('yt-theme', t); } catch { /* blocked */ }
  const real = t === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;
  document.documentElement.setAttribute('data-theme', real === 'light' ? 'light' : 'dark');
}
function applyPalette(p) {
  try { localStorage.setItem('yt-palette', p); } catch { /* blocked */ }
  document.documentElement.setAttribute('data-palette', p || 'libre');
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (S.settings.theme === 'system') applyTheme('system'); });

// Countries offered under Settings → Region: the ones with the most YouTube viewers
// in each part of the world (YouTube itself isn't available in China).
const REGIONS = ['US', 'CA', 'MX', 'BR', 'AR', 'CO', 'CL', 'PE',
  'GB', 'IE', 'DE', 'AT', 'CH', 'FR', 'BE', 'NL', 'ES', 'PT', 'IT', 'GR', 'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'HU', 'RO', 'UA', 'TR',
  'IL', 'SA', 'AE', 'EG', 'NG', 'KE', 'ZA',
  'IN', 'PK', 'BD', 'ID', 'MY', 'SG', 'TH', 'VN', 'PH', 'JP', 'KR', 'TW', 'HK', 'AU', 'NZ'];

async function saveSetting(patch) {
  Object.assign(S.settings, patch);
  const r = await api('/settings', patch);
  S.settings = r.settings;
  if ('theme' in patch) applyTheme(S.settings.theme);
  if ('palette' in patch) applyPalette(S.settings.palette);
  if ('markSubscribed' in patch) markSubscribed();
  if ('cardSize' in patch) applyCardSize(S.settings.cardSize);
  if ('railLabels' in patch) $('#shell').classList.toggle('labels', !!S.settings.railLabels);
  if (OTHER_SITES.some(k => k in patch)) refreshTopbar();
  if ('showRailAvatars' in patch || 'railLabels' in patch || 'showExplore' in patch || OTHER_SITES.some(k => k in patch)) drawRail();
}

// ---------------- toasts and menus ----------------
function toast(msg, action) {
  const t = h('div', { class: 'toast' }, h('span', {}, msg));
  // An action that fails (Undo after the server said no) says why, never nothing.
  if (action) t.append(h('button', { onclick: () => { Promise.resolve().then(() => action.run(t)).catch(err => toast(err.message || 'That did not work.')); t.remove(); } }, action.label));
  $('#toasts').append(t);
  setTimeout(() => t.remove(), action ? 7000 : 3500);
}

let openMenu = null;
function closeMenu() { if (openMenu) { const m = openMenu; openMenu = null; m.el.remove(); m.btn?.setAttribute('aria-expanded', 'false'); m.onClose?.(); } }
// A click on something that just went away (a menu item that opened another menu) doesn't close the new one.
document.addEventListener('click', e => { if (openMenu && e.target.isConnected && !openMenu.el.contains(e.target) && !(openMenu.btn && openMenu.btn.contains(e.target))) closeMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
window.addEventListener('scroll', closeMenu, { passive: true });

// Below the button that opened it, else above it. When neither fits, it goes beside the
// button, never over it, so a second click on the same button can close it (owner, Nov 26).
function placeMenu(el, at, anchor) {
  document.body.append(el);
  const r = el.getBoundingClientRect();
  let x = Math.max(8, Math.min(at.x, innerWidth - r.width - 8));
  let y = at.y + r.height > innerHeight - 8 ? Math.max(8, (at.top ?? at.y) - r.height - 4) : at.y;
  const a = anchor?.getBoundingClientRect?.();
  if (a && x < a.right && x + r.width > a.left && y < a.bottom && y + r.height > a.top) {
    y = Math.max(8, Math.min(a.top, innerHeight - r.height - 8));
    x = a.left - r.width - 8 >= 8 ? a.left - r.width - 8 : Math.min(a.right + 8, innerWidth - r.width - 8);
  }
  el.style.left = `${x}px`; el.style.top = `${y}px`;
}

function showMenu(items, at, btn) {
  closeMenu();
  // A small X in the top-right corner closes it, like the group list (owner, Nov 26).
  const el = h('div', { class: 'menu', role: 'menu' },
    h('button', { class: 'menu-x', type: 'button', 'aria-label': 'Close', title: 'Close', onclick: e => { e.stopPropagation(); closeMenu(); } }, icon('x')),
    items.map(it => it === '-' ? h('hr') :
    h('button', { role: 'menuitem', class: [it.danger ? 'danger' : '', it.oneLine ? 'one-line' : ''].join(' ').trim() || null, title: it.oneLine ? it.label : null, onclick: () => { closeMenu(); it.run(); } }, icon(it.icon), it.oneLine ? h('span', {}, it.label) : it.label)));
  // Never over the button that opened it, so a second click on that button closes it.
  placeMenu(el, { top: btn ? btn.getBoundingClientRect().top : at.y, ...at }, btn);
  openMenu = { el, btn };
  btn?.setAttribute('aria-expanded', 'true');
  el.querySelector('button[role="menuitem"]')?.focus({ preventScroll: true });
}

function videoMenu(v, card) {
  const isSaved = S.saved.has(v.id);
  const items = [
    { icon: isSaved ? 'bookmarkFill' : 'bookmark', label: isSaved ? 'Remove from Saved' : 'Save for later', run: () => toggleSave(v) },
    v.watched
      ? { icon: 'eyeOff', label: 'Mark as not watched', run: async () => { await api('/watched', { id: v.id, watched: false }); v.watched = false; card?.classList.remove('watched'); card?.querySelector('.bar')?.remove(); toast('Marked as not watched'); } }
      : { icon: 'check', label: 'Mark as watched', run: async () => { await api('/watched', { id: v.id, watched: true, title: v.title, channelId: v.channelId, channelName: v.channelName, lengthSeconds: v.lengthSeconds }); v.watched = true; if (S.settings.watched === 'hide' && card?.dataset.feed) card.remove(); else card?.classList.add('watched'); toast('Marked as watched'); } },
    '-',
    { icon: 'link', label: 'Copy link', run: () => (isOther(v.id) ? copyText(v.url || '', 'Link copied') : copyLink(v.id)) },
    isOther(v.id)
      ? { icon: 'external', label: `Open on ${SITE_LABEL[siteOf(v.id)]}`, run: () => { if (v.url) window.open(v.url, '_blank', 'noopener'); } }
      : { icon: 'external', label: 'Open on YouTube', run: () => window.open(`https://www.youtube.com/watch?v=${v.id}`, '_blank', 'noopener') },
  ];
  if (v.channelId && groupsOn() && subscribed(v.channelId)) {
    items.push('-', { icon: 'tag', label: 'Groups ▸', run: () => {
      const b = card?.querySelector('.menu-btn'); const r = b ? b.getBoundingClientRect() : { right: innerWidth / 2 + 120, bottom: innerHeight / 2, top: innerHeight / 2 };
      groupMenu({ id: v.channelId, name: v.channelName }, { x: r.right - 260, y: r.bottom + 4, top: r.top }, b);
    } });
  }
  if (v.channelId) items.push('-',
    subscribed(v.channelId)
      ? { icon: 'userMinus', label: `Unsubscribe from ${v.channelName || 'this channel'}`, run: () => toggleSubscribe({ id: v.channelId, name: v.channelName || 'this channel', avatar: v.avatar }) }
      : { icon: 'userPlus', label: `Subscribe to ${v.channelName || 'this channel'}`, run: () => toggleSubscribe({ id: v.channelId, name: v.channelName || 'this channel', avatar: v.avatar }) },
    { icon: 'block', label: subscribed(v.channelId) ? `Unsubscribe and block ${v.channelName || 'this channel'}` : `Don't show videos from ${v.channelName || 'this channel'}`, danger: true, run: () => blockChannel({ id: v.channelId, name: v.channelName, avatar: v.avatar }) });
  return items;
}

async function toggleSave(v) {
  const r = await api('/saved/toggle', v);
  if (r.saved) S.saved.add(v.id); else S.saved.delete(v.id);
  toast(r.saved ? 'Saved for later' : 'Removed from Saved');
  document.dispatchEvent(new CustomEvent('saved-changed', { detail: v.id }));
}

async function copyLink(id) { return copyText(`https://www.youtube.com/watch?v=${id}`, 'Link copied'); }

async function copyText(link, done = 'Copied') {
  try { await navigator.clipboard.writeText(link); toast(done); return; } catch { /* plain HTTP: browsers allow the clipboard only on HTTPS */ }
  // Fallback: the older copy command, and if even that's refused, the link selected to copy by hand.
  const ta = h('textarea', { class: 'offscreen', readonly: true, 'aria-hidden': 'true' });
  ta.value = link; document.body.append(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* not allowed */ }
  ta.remove();
  if (ok) { toast(done); return; }
  const inp = h('input', { class: 'input', readonly: true, value: link, 'aria-label': 'Text to copy' });
  const t = h('div', { class: 'toast' }, h('span', {}, 'Copy:'), inp, h('button', { onclick: () => t.remove() }, 'Close'));
  $('#toasts').append(t);
  inp.focus(); inp.select();
  setTimeout(() => t.remove(), 15000);
}

async function blockChannel(c, onUndo) {
  // A followed channel is unsubscribed too (owner, Dec 3, 2026: blocking means being done with
  // it); its groups are forgotten, and Undo puts back both the subscription and its groups.
  const sub = subscribed(c.id);
  const r = await api('/block', sub ? { ...c, unsubscribe: true } : c);
  S.blocked = r.blocked;
  if (sub) {
    S.subs = r.subscriptions;
    drawRail(); markSubscribed();
    document.dispatchEvent(new CustomEvent('subs-changed', { detail: c.id }));
  }
  document.querySelectorAll(`.card[data-channel="${CSS.escape(c.id)}"]`).forEach(el => el.remove());
  const name = c.name || 'this channel';
  toast(sub ? `Unsubscribed from ${name} and blocked it` : `Videos from ${name} will no longer be shown`, { label: 'Undo', run: async () => {
    S.blocked = (await api('/unblock', { id: c.id })).blocked;
    if (sub) {
      S.subs = (await api('/subscribe', { ...c, groups: r.groups || [] })).subscriptions;
      drawRail(); markSubscribed();
      document.dispatchEvent(new CustomEvent('subs-changed', { detail: c.id }));
    }
    if (onUndo) onUndo(); else route();
  } });
}

// Block / Unblock for one channel, as on the channel page. On the watch page (owner, Dec 3) Undo
// and Unblock only redraw the button, so the video keeps playing.
function blockButton(chan, inPlace) {
  const isBlocked = () => S.blocked.some(b => b.id === chan.id);
  const btn = h('button', { class: 'btn quiet fixed-w' });
  lockWidth(btn, ['Unblock', 'Block'].map(w => () => btn.replaceChildren(icon('block'), w)));
  // For a followed channel, Block asks first in the same spot (owner, Dec 3, 2026), like the
  // quick playlist's ✕: "Unsubscribe and block? Yes | Cancel".
  const wrap = h('span', { class: 'block-wrap' });
  const draw = () => { btn.replaceChildren(icon('block'), isBlocked() ? 'Unblock' : 'Block'); wrap.replaceChildren(btn); };
  const block = async () => { await blockChannel(chan, inPlace ? draw : undefined); draw(); };
  draw();
  btn.addEventListener('click', async () => {
    if (isBlocked()) { S.blocked = (await api('/unblock', { id: chan.id })).blocked; toast(`${chan.name || 'This channel'} unblocked`); draw(); }
    else if (subscribed(chan.id)) wrap.replaceChildren(h('span', { class: 'block-ask' }, 'Unsubscribe and block?'),
      h('button', { class: 'btn danger', onclick: block }, 'Yes'),
      h('button', { class: 'btn quiet', onclick: draw }, 'Cancel'));
    else await block();
  });
  return wrap;
}

async function toggleSubscribe(c, btn) {
  if (subscribed(c.id)) {
    const had = S.subs.find(s => s.id === c.id)?.groups;
    S.subs = (await api('/unsubscribe', { id: c.id })).subscriptions;
    // On the Subscriptions feed, that channel's videos go away with it.
    if (!btn && location.pathname === '/') document.querySelectorAll(`.card[data-feed][data-channel="${CSS.escape(c.id)}"]`).forEach(el => el.remove());
    toast(`Unsubscribed from ${c.name}`, { label: 'Undo', run: async () => { S.subs = (await api('/subscribe', { ...c, groups: had || [] })).subscriptions; drawRail(); route(); } });
  } else {
    // A new channel always arrives unassigned, wherever Subscribe was clicked (owner, Nov 26:
    // the group picked on Subscriptions earlier has nothing to do with a channel found on Home).
    S.subs = (await api('/subscribe', { ...c, groups: [] })).subscriptions;
    // Just the fact (owner, Nov 26): the channel is easy to find under Unassigned, right after All.
    toast(`Subscribed to ${c.name}`);
  }
  drawRail();
  markSubscribed();
  if (btn) setSubBtn(btn, c);
  document.dispatchEvent(new CustomEvent('subs-changed', { detail: c.id }));
}

function setSubBtn(btn, c) {
  const on = subscribed(c.id);
  btn.className = `btn ${on ? 'subscribed' : 'primary'}${btn.dataset.keep ? ` ${btn.dataset.keep}` : ''}`;
  btn.textContent = on ? 'Subscribed' : 'Subscribe';
  if (S.settings.showSubscribers && c.subscribers) btn.append(h('span', { class: 'count', style: null }, ` · ${c.subscribers.replace(/\s*subscribers?/i, '')}`));
}

// A button whose word changes (Subscribe/Subscribed, Block/Unblock, Save/Saved) keeps the width
// of its longest wording, so the buttons beside it never move (owner, Nov 28, 2026). Each variant
// is drawn once, measured, and the button goes back to how it was.
// The same for the many Subscribe/Unsubscribe buttons on the Channels page (owner, Nov 29), done
// without measuring: the other word sits invisibly in the same spot and sets the width.
const swapWords = (word, other) => [h('span', {}, word), h('span', { class: 'swap-other', 'aria-hidden': 'true' }, other)];
function lockWidth(btn, variants, tries = 0) {
  // A short timer, not requestAnimationFrame: browsers pause animation frames in background tabs.
  setTimeout(() => {
    // Built before the page is shown: try again on the next frames until it is (about 2 s).
    if (!btn.isConnected) { if (tries < 120) lockWidth(btn, variants, tries + 1); return; }
    const cls = btn.className, kids = [...btn.childNodes];
    let w = 0;
    for (const draw of variants) { draw(); w = Math.max(w, btn.getBoundingClientRect().width); }
    btn.className = cls; btn.replaceChildren(...kids);
    if (w) btn.style.minWidth = `${Math.ceil(w)}px`;
  }, 16);
}
const lockSubWidth = (btn, c) => lockWidth(btn, [true, false].map(on => () => {
  btn.className = `btn ${on ? 'subscribed' : 'primary'} ${btn.dataset.keep || ''}`;
  btn.textContent = on ? 'Subscribed' : 'Subscribe';
  if (S.settings.showSubscribers && c.subscribers) btn.append(h('span', { class: 'count' }, ` · ${c.subscribers.replace(/\s*subscribers?/i, '')}`));
}));

// ---------------- Groups (owner, Nov 26) ----------------
// Channels sorted by subject; a channel can be in several groups, or none ("Unassigned",
// which shows in every group unless switched off). Off in Settings = one combined list.
const groupsOn = () => !!S.settings.groupsOn;
const groupById = id => S.groups.find(g => g.id === id);
const groupName = id => groupById(id)?.name || 'a group';
const groupsOf = channelId => (S.subs.find(s => s.id === channelId)?.groups || []).filter(id => groupById(id));
const pickNow = () => (S.settings.groupPick || []).filter(x => x === 'unassigned' || groupById(x));
const realPick = () => pickNow().filter(x => x !== 'unassigned');
// All ticks every box; unticking one from there hides just that group (owner, Nov 30). Saved as
// "All except these" so a group made later shows up by itself.
const skipNow = () => pickNow().length ? [] : (S.settings.groupSkip || []).filter(x => x === 'unassigned' || groupById(x));
const keyOn = key => pickNow().length ? pickNow().includes(key) : !skipNow().includes(key);
const showingAll = () => !pickNow().length && !skipNow().length;
const nothingPicked = () => !pickNow().length && rowOrder().every(k => skipNow().includes(k));
const unassignedCount = () => S.subs.filter(s => !groupsOf(s.id).length).length;

// Does Subscriptions show this channel with the current pick? Channels without a group show
// exactly when the Unassigned box is ticked, so the box always tells the truth (owner, Nov 26).
function channelShown(channelId) {
  if (!subsSiteShown(siteOf(channelId))) return false;
  if (!groupsOn()) return true;
  const gs = groupsOf(channelId);
  if (!gs.length) return keyOn('unassigned');
  return gs.some(keyOn);
}

// The tag's words: the group being viewed first, then the others; "+N" for the rest.
function tagWords(channelId) {
  const gs = groupsOf(channelId);
  const order = [...S.groups.filter(g => gs.includes(g.id) && keyOn(g.id)), ...S.groups.filter(g => gs.includes(g.id) && !keyOn(g.id))];
  return { first: order[0]?.name || '', more: order.length - 1, all: order.map(g => g.name) };
}

function groupTag(channelId, channelName) {
  const b = h('button', { class: 'gtag', 'aria-haspopup': 'menu', 'aria-expanded': 'false', dataset: { gtagFor: channelId } });
  fillTag(b);
  b.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    if (openMenu?.btn === b) { closeMenu(); return; }
    const r = b.getBoundingClientRect();
    groupMenu({ id: channelId, name: channelName }, { x: r.left, y: r.bottom + 4, top: r.top }, b);
  });
  return b;
}
function fillTag(b) {
  const w = tagWords(b.dataset.gtagFor);
  b.classList.toggle('none', !w.first);
  b.title = w.first ? `Groups: ${w.all.join(', ')}. Click to change them.` : 'This channel has no group yet, so it shows in every group. Click to choose one.';
  b.setAttribute('aria-label', w.first ? `Groups: ${w.all.join(', ')}. Change` : 'Unassigned. Choose groups');
  put(b, h('span', { class: 'gname' }, w.first || 'Unassigned'), w.more > 0 ? h('span', { class: 'gmore' }, `+${w.more}`) : null, icon('chevronDown'));
}
const refreshTags = channelId => document.querySelectorAll(channelId ? `.gtag[data-gtag-for="${CSS.escape(channelId)}"]` : '.gtag').forEach(fillTag);

// Set one channel's groups; the toast offers Undo. Tells open pages through 'groups-changed'.
async function setChannelGroups(c, next, prev, { quiet = false } = {}) {
  S.subs = (await api('/groups/assign', { channels: [c.id], mode: 'set', groups: next })).subscriptions;
  refreshTags(c.id);
  document.dispatchEvent(new CustomEvent('groups-changed', { detail: { channels: [c.id] } }));
  if (quiet) return;
  const added = next.filter(x => !prev.includes(x)), removed = prev.filter(x => !next.includes(x));
  const who = c.name || 'This channel';
  const msg = !next.length ? `${who} has no group now, so it shows under Unassigned`
    : added.length === 1 && !removed.length ? `${who} added to ${groupName(added[0])}`
    : removed.length === 1 && !added.length ? `${who} removed from ${groupName(removed[0])}`
    : `${who}’s groups changed`;
  toast(msg, { label: 'Undo', run: async () => {
    await setChannelGroups(c, prev, next, { quiet: true });
    document.dispatchEvent(new CustomEvent('groups-changed', { detail: { channels: [c.id], undo: true } }));
  } });
}

// The checkbox list behind a tag, the ⋮ menu's "Groups ▸" and the "Change" in a toast.
// It stays open while you tick; clicking elsewhere or Esc closes it.
function groupMenu(c, at, btn) {
  closeMenu();
  const el = h('div', { class: 'menu gmenu', role: 'menu', 'aria-label': `Groups for ${c.name || 'this channel'}` });
  const draw = () => {
    const cur = groupsOf(c.id);
    const item = (label, on, run, cls = '') => h('button', { role: 'menuitemcheckbox', 'aria-checked': String(on), class: cls, title: label, onclick: e => { e.stopPropagation(); run(); } },
      h('span', { class: 'box', 'aria-hidden': 'true' }, on ? icon('check') : null), h('span', { class: 'gname' }, label));
    const newInput = h('input', { class: 'input', maxlength: 50, placeholder: 'New group name', 'aria-label': 'New group name' });
    const addNew = async () => {
      const name = newInput.value.trim(); if (!name) return;
      try {
        const r = await api('/groups/add', { name }); S.groups = r.groups; groupsListChanged();
        await setChannelGroups(c, [...groupsOf(c.id), r.group.id], groupsOf(c.id));
        draw();
      } catch (err) { toast(err.message); }
    };
    newInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addNew(); } });
    put(el, h('div', { class: 'gm-head' }, h('span', {}, c.name || 'This channel'),
        h('button', { class: 'gm-x', type: 'button', 'aria-label': 'Close', title: 'Close', onclick: e => { e.stopPropagation(); closeMenu(); } }, icon('x'))),
      S.groups.map(g => item(g.name, cur.includes(g.id), () => {
        const next = cur.includes(g.id) ? cur.filter(x => x !== g.id) : [...cur, g.id];
        setChannelGroups(c, next, cur).then(draw, err => toast(err.message));
      })),
      S.groups.length ? h('hr') : h('p', { class: 'gm-empty' }, 'No groups yet. Make one:'),
      item('Unassigned', !cur.length, () => { if (cur.length) setChannelGroups(c, [], cur).then(draw, err => toast(err.message)); }, 'un'),
      h('form', { class: 'gm-new', onsubmit: e => { e.preventDefault(); addNew(); } }, newInput, h('button', { class: 'btn', type: 'submit', 'aria-label': 'Add group' }, icon('plus'))),
      h('button', { class: 'btn primary gm-done', type: 'button', onclick: e => { e.stopPropagation(); closeMenu(); } }, 'Done'));
  };
  draw();
  placeMenu(el, at, btn);
  openMenu = { el, btn, onClose: () => document.dispatchEvent(new CustomEvent('groups-menu-closed', { detail: { channel: c.id } })) };
  btn?.setAttribute('aria-expanded', 'true');
  el.querySelector('button')?.focus({ preventScroll: true });
}

// pick: the groups shown ([] = All); skip: with All, the groups unticked from it.
async function savePick(next, skip = []) {
  S.settings.groupPick = next; S.settings.groupSkip = skip;
  document.dispatchEvent(new CustomEvent('groups-pick'));
  try { await saveSetting({ groupPick: next, groupSkip: skip }); } catch { toast('Your choice of groups could not be saved.'); }
}

// The order of the row: Unassigned and the groups, as the owner arranged them (Nov 26).
// All is always first and Add group always last; neither is part of the order.
function rowOrder() {
  const keys = S.groups.map(g => g.id);
  const at = Number(S.settings.groupsUnassignedAt ?? 0);
  keys.splice(at < 0 || at > keys.length ? keys.length : at, 0, 'unassigned');
  return keys;
}
const keyLabel = key => key === 'unassigned' ? 'Unassigned' : groupName(key);
// Tells every open page that the list of groups changed (a group was made, renamed or moved).
const groupsListChanged = () => document.dispatchEvent(new CustomEvent('groups-list'));

// Put a new order in place on this page only (saveOrder also saves it on the server).
function applyOrder(keys) {
  const byId = new Map(S.groups.map(g => [g.id, g]));
  S.groups = [...keys.filter(k => byId.has(k)).map(k => byId.get(k)), ...S.groups.filter(g => !keys.includes(g.id))];
  const at = keys.indexOf('unassigned');
  S.settings.groupsUnassignedAt = at < 0 ? S.settings.groupsUnassignedAt : at >= S.groups.length ? -1 : at;
}
// Save a new order; the row and the menu redraw at once and go back if saving fails.
async function saveOrder(keys, { undoFrom, prev } = {}) {
  const before = prev || { groups: S.groups, at: S.settings.groupsUnassignedAt };
  applyOrder(keys);
  groupsListChanged();
  try {
    const r = await api('/groups/order', { order: keys });
    S.groups = r.groups; S.settings = r.settings;
    if (undoFrom) toast('Your groups are sorted A–Z.', { label: 'Undo', run: () => saveOrder(undoFrom) });
  } catch {
    S.groups = before.groups; S.settings.groupsUnassignedAt = before.at;
    groupsListChanged();
    toast('The new order could not be saved. Please try again.');
  }
}
function sortGroupsAZ() {
  const keys = rowOrder();
  const sorted = [...S.groups].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true })).map(g => g.id);
  // Unassigned keeps its place; only the groups around it are sorted.
  const at = keys.indexOf('unassigned');
  sorted.splice(at, 0, 'unassigned');
  if (sorted.join() === keys.join()) { toast('Your groups are already in A–Z order.'); return; }
  saveOrder(sorted, { undoFrom: keys });
}

// The row across the top of Subscriptions: All · Unassigned and the groups in your order ·
// "…" · Add group. Groups that do not fit on one line go into the "…" menu (owner, Nov 26).
// Click a name = only that one; click its box = add it to (or take it from) what's shown.
// All ticks every box, so a box unticked from there hides only that group.
// Drag a pill (in the row or in the menu) to move it; Alt and the arrow keys do the same.
function groupPicker() {
  const row = h('div', { class: 'gpick', role: 'group', 'aria-label': 'Groups to show' });
  let menuEl = null, hidden = [], focusKey = null;

  const moveBy = (key, step) => {
    const keys = rowOrder(), i = keys.indexOf(key), j = i + step;
    if (i < 0 || j < 0 || j >= keys.length) return;
    keys.splice(i, 1); keys.splice(j, 0, key);
    focusKey = key; saveOrder(keys);
  };
  // From All (or All minus some), a box changes the "except" list; from a picked few, the pick
  // itself. Ticking every box lights All again; unticking the last one shows nothing.
  const toggleKey = (key, on) => {
    const keys = rowOrder(), pick = pickNow();
    if (!pick.length) return savePick([], on ? [...skipNow(), key] : skipNow().filter(x => x !== key));
    const next = on ? pick.filter(x => x !== key) : [...pick, key];
    if (!next.length) return savePick([], keys);
    if (keys.every(k => next.includes(k))) return savePick([]);
    return savePick(next);
  };
  const pickParts = (key, label) => {
    const on = keyOn(key);
    const box = h('button', { class: 'box', role: 'checkbox', 'aria-checked': String(on), 'aria-label': `${on ? 'Stop showing' : 'Also show'} ${label}`, title: on ? `Stop showing ${label}` : `Also show ${label}`,
      onclick: () => toggleKey(key, on) }, on ? icon('check') : null);
    // Picking one group by its name also ticks Unassigned (Settings switch, on by default), so
    // channels that have not been sorted yet stay in sight until the box is unticked.
    const name = h('button', { class: 'name', title: `Show only ${label}. Drag to move it.`, dataset: { key },
      onclick: () => savePick(key !== 'unassigned' && S.settings.groupsShowUnassigned ? [key, 'unassigned'] : [key]),
      onkeydown: e => {
        if (!e.altKey) return;
        const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
        if (step) { e.preventDefault(); moveBy(key, step); }
      } }, label);
    return { on, box, name };
  };
  const chip = key => {
    const label = keyLabel(key), p = pickParts(key, label);
    const el = h('span', { class: `gchip${p.on ? ' on' : ''}${key === 'unassigned' ? ' un' : ''}`, dataset: { key } }, p.box, p.name);
    draggable(el, key);
    return el;
  };

  const moreBtn = h('button', { class: 'gchip more', 'aria-haspopup': 'menu', 'aria-expanded': 'false', hidden: true,
    onclick: e => { e.stopPropagation(); if (menuEl && openMenu?.el === menuEl) closeMenu(); else openMore(); } }, icon('moreH'));
  const openMore = () => {
    closeMenu();
    menuEl = h('div', { class: 'menu gmenu gover', role: 'menu', 'aria-label': 'More groups' },
      h('div', { class: 'gm-head' }, h('span', {}, 'More groups'),
        h('button', { class: 'gm-x', type: 'button', 'aria-label': 'Close', title: 'Close', onclick: e => { e.stopPropagation(); closeMenu(); } }, icon('x'))),
      h('div', { class: 'gm-list' }, hidden.map(key => {
        const label = keyLabel(key), p = pickParts(key, label);
        const el = h('div', { class: `gm-row${p.on ? ' on' : ''}${key === 'unassigned' ? ' un' : ''}`, dataset: { key } }, p.box, p.name);
        draggable(el, key);
        return el;
      })),
      h('p', { class: 'gm-hint' }, 'Drag a group into the row above to keep it in sight, or drag one here from the row.'),
      h('hr'),
      h('button', { role: 'menuitem', type: 'button', onclick: e => { e.stopPropagation(); closeMenu(); sortGroupsAZ(); } }, icon('sort'), 'Sort groups A–Z'));
    const r = moreBtn.getBoundingClientRect();
    placeMenu(menuEl, { x: r.right - 260, y: r.bottom + 4, top: r.top }, moreBtn);
    openMenu = { el: menuEl, btn: moreBtn };
    moreBtn.setAttribute('aria-expanded', 'true');
  };

  const adding = h('form', { class: 'gadd', hidden: true, onsubmit: async e => {
    e.preventDefault();
    const name = adding.firstChild.value.trim(); if (!name) return;
    try { S.groups = (await api('/groups/add', { name })).groups; groupsListChanged(); toast(`The group “${name}” was added. You can add channels to it with the tag under each video or on the Channels page.`); }
    catch (err) { toast(err.message); }
  } }, h('input', { class: 'input', maxlength: 50, placeholder: 'Group name', 'aria-label': 'New group name', onkeydown: e => { if (e.key === 'Escape') draw(); } }),
    h('button', { class: 'btn', type: 'submit' }, 'Add'));
  const addBtn = h('button', { class: 'gchip add', title: 'Add a group', 'aria-label': 'Add group', onclick: () => { addBtn.hidden = true; adding.hidden = false; fit(); adding.firstChild.focus(); } },
    icon('plus'), h('span', { class: 'lbl' }, 'Add group'));
  const allBtn = h('button', { class: 'gchip all' }, 'All');
  allBtn.addEventListener('click', () => savePick([]));

  // Show the pills in order until the line is full; the rest go into "…".
  function fit() {
    const chips = [...row.querySelectorAll(':scope > .gchip[data-key]')];
    chips.forEach(c => { c.hidden = false; });
    moreBtn.hidden = true;
    const gap = parseFloat(getComputedStyle(row).columnGap) || 8;
    const tail = el => el.hidden ? 0 : el.offsetWidth + gap;
    const room = row.clientWidth - allBtn.offsetWidth - tail(addBtn) - tail(adding);
    const widths = chips.map(c => c.offsetWidth + gap);
    let used = widths.reduce((a, b) => a + b, 0), n = chips.length;
    if (used > room) {
      moreBtn.hidden = false;
      const left = room - moreBtn.offsetWidth - gap;
      used = 0; n = 0;
      while (n < chips.length && used + widths[n] <= left) used += widths[n++];
    }
    chips.forEach((c, i) => { c.hidden = i >= n; });
    hidden = chips.slice(n).map(c => c.dataset.key);
    // The count tells what differs from All inside "…": from a picked few, the ones picked; from
    // All minus some, the ones hidden.
    const few = pickNow().length > 0, lit = hidden.filter(k => keyOn(k) === few).length;
    moreBtn.classList.toggle('on', lit > 0);
    put(moreBtn, icon('moreH'), lit ? h('span', { class: 'cnt' }, `${lit}`) : null);
    const words = `${hidden.length} more group${hidden.length === 1 ? '' : 's'}${lit ? `, ${lit} of them ${few ? 'picked' : 'hidden'}` : ''}`;
    moreBtn.title = words; moreBtn.setAttribute('aria-label', `${words}. Show them`);
  }

  function draw() {
    const wasOpen = menuEl && openMenu?.el === menuEl;
    if (wasOpen) closeMenu();
    const all = showingAll();
    allBtn.className = `gchip all${all ? ' on' : ''}`;
    allBtn.setAttribute('aria-pressed', String(all));
    addBtn.hidden = false; adding.hidden = true; adding.firstChild.value = '';
    put(row, allBtn, rowOrder().map(chip), moreBtn, addBtn, adding);
    fit();
    if (wasOpen && hidden.length) openMore();
    if (focusKey) { (menuEl?.isConnected ? menuEl : row).querySelector(`.name[data-key="${CSS.escape(focusKey)}"]`)?.focus(); focusKey = null; }
  }

  // ---- dragging, with a mouse or a finger (a finger holds still for a moment first) ----
  let drag = null, suppressClick = false;
  const line = h('div', { class: 'gdrop', hidden: true });
  function draggable(el, key) {
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || drag) return;
      const start = { x: e.clientX, y: e.clientY };
      const touch = e.pointerType !== 'mouse';
      let timer = touch ? setTimeout(() => begin(e), 350) : null;
      const move = ev => {
        if (drag) return;
        const far = Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6;
        if (touch && far) stop(); // the finger is scrolling the page
        else if (!touch && far) begin(ev);
      };
      const stop = () => { clearTimeout(timer); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', stop); document.removeEventListener('pointercancel', stop); };
      const begin = ev => { stop(); startDrag(el, key, ev); };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', stop);
      document.addEventListener('pointercancel', stop);
    });
  }
  function startDrag(el, key, e) {
    const r = el.getBoundingClientRect();
    const ghost = el.cloneNode(true);
    ghost.className = `${el.className} gghost`; ghost.hidden = false;
    ghost.style.width = `${r.width}px`;
    document.body.append(ghost, line);
    drag = { el, key, ghost, dx: e.clientX - r.left, dy: e.clientY - r.top, target: null };
    el.classList.add('gdragging');
    document.body.classList.add('gdrag-on');
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', cancel);
    document.addEventListener('keydown', onKey, true);
    onMove(e);
  }
  const noScroll = e => { if (drag) e.preventDefault(); };
  document.addEventListener('touchmove', noScroll, { passive: false });
  function onMove(e) {
    if (!drag) return;
    drag.ghost.style.left = `${e.clientX - drag.dx}px`; drag.ghost.style.top = `${e.clientY - drag.dy}px`;
    drag.target = targetAt(e.clientX, e.clientY);
    const t = drag.target;
    moreBtn.classList.toggle('drop', t?.zone === 'more');
    if (!t || t.zone === 'more') { line.hidden = true; return; }
    line.hidden = false;
    line.className = `gdrop ${t.zone === 'menu' ? 'h' : 'v'}`;
    Object.assign(line.style, { left: `${t.x}px`, top: `${t.y}px`, width: t.w ? `${t.w}px` : '', height: t.hgt ? `${t.hgt}px` : '' });
  }
  // Where a drop would land: before which pill (or at the end), and where to draw the marker.
  function targetAt(x, y) {
    const rr = row.getBoundingClientRect();
    const mr = moreBtn.hidden ? null : moreBtn.getBoundingClientRect();
    if (mr && x >= mr.left && x <= mr.right && y >= mr.top - 6 && y <= mr.bottom + 6) {
      if (!(menuEl && openMenu?.el === menuEl)) openMore();
      return { zone: 'more' };
    }
    if (menuEl?.isConnected) {
      const m = menuEl.querySelector('.gm-list').getBoundingClientRect();
      const box = menuEl.getBoundingClientRect();
      if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
        const items = [...menuEl.querySelectorAll('.gm-row')].filter(r => r.dataset.key !== drag.key);
        const after = items.find(r => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
        const yy = after ? after.getBoundingClientRect().top - 1 : (items.length ? items[items.length - 1].getBoundingClientRect().bottom + 1 : m.top + 4);
        return { zone: 'menu', before: after?.dataset.key ?? null, x: m.left + 8, y: yy, w: m.width - 16 };
      }
    }
    if (y >= rr.top - 16 && y <= rr.bottom + 16 && x >= rr.left - 16 && x <= rr.right + 16) {
      const chips = [...row.querySelectorAll(':scope > .gchip[data-key]')].filter(c => !c.hidden && c.dataset.key !== drag.key);
      const after = chips.find(c => { const b = c.getBoundingClientRect(); return x < b.left + b.width / 2; });
      const ref = after || chips[chips.length - 1];
      const b = ref ? ref.getBoundingClientRect() : allBtn.getBoundingClientRect();
      const xx = after ? b.left - 5 : b.right + 3;
      // At the end of the row: before the first pill that sits in "…" (if any).
      const before = after ? after.dataset.key : (hidden.find(k => k !== drag.key) ?? null);
      return { zone: 'row', before, x: xx, y: b.top, hgt: b.height };
    }
    return null;
  }
  function endDrag() {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', cancel);
    document.removeEventListener('keydown', onKey, true);
    drag.ghost.remove(); line.remove(); line.hidden = true;
    drag.el.classList.remove('gdragging'); moreBtn.classList.remove('drop');
    document.body.classList.remove('gdrag-on');
    // The click that ends a drag must not also pick a group or close the menu.
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 0);
    const d = drag; drag = null; return d;
  }
  function cancel() { if (drag) endDrag(); }
  function onKey(e) { if (e.key === 'Escape' && drag) { e.stopPropagation(); endDrag(); } }
  function onUp() {
    if (!drag) return;
    const { key, target: t } = endDrag();
    if (!t) return;
    const keys = rowOrder().filter(k => k !== key);
    const before = t.zone === 'more' ? (hidden.find(k => k !== key) ?? null) : t.before;
    const i = before == null ? keys.length : keys.indexOf(before);
    keys.splice(i < 0 ? keys.length : i, 0, key);
    const was = rowOrder().join(), prev = { groups: S.groups, at: S.settings.groupsUnassignedAt };
    // Dropped in the row, it stays in sight (the last pill moves into "…" if needed); dropped
    // on "…" or in its menu, it goes into the menu even when it would fit in the row.
    const want = t.zone === 'row';
    closeMenu();
    for (let pos = keys.indexOf(key); ; ) {
      applyOrder(keys); draw();
      const next = want ? pos - 1 : pos + 1;
      if (hidden.includes(key) !== want || next < 0 || next >= keys.length) break;
      keys.splice(pos, 1); keys.splice(next, 0, key); pos = next;
    }
    if (t.zone !== 'row' && hidden.length) openMore();
    if (keys.join() !== was) saveOrder(keys, { prev });
  }
  row.addEventListener('click', e => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('click', e => { if (suppressClick && menuEl?.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);

  const ro = new ResizeObserver(() => { if (!drag) { const was = menuEl && openMenu?.el === menuEl; fit(); if (was) { if (hidden.length) openMore(); else closeMenu(); } } });
  ro.observe(row);
  draw();
  row.redraw = draw;
  row.stop = () => { ro.disconnect(); document.removeEventListener('touchmove', noScroll); };
  return row;
}

// ---------------- video cards ----------------
// Small "subscribed" icon after the channel name, on every video card from a channel you follow.
function subMark(channelId, name) {
  const on = S.settings.markSubscribed !== false && subscribed(channelId);
  const tip = `Subscribed to ${name || 'this channel'}`;
  return h('span', { class: 'submark', title: tip, 'aria-label': tip, role: 'img', hidden: !on, dataset: { subFor: channelId } }, icon('userCheck'));
}
// After subscribing or unsubscribing, or flipping the setting, update every marker on the page.
function markSubscribed() {
  document.querySelectorAll('.submark').forEach(el => { el.hidden = !(S.settings.markSubscribed !== false && subscribed(el.dataset.subFor)); });
}

function card(v, { feed = false, list = '' } = {}) {
  const href = `/watch?v=${v.id}${list ? `&list=${encodeURIComponent(list)}` : ''}`;
  const showAv = !!v.avatar;
  const sub = [];
  if (v.channelName) sub.push(v.channelId ? chanLink(v.channelId, {}, v.channelName) : v.channelName);
  if (v.channelId) sub.push(subMark(v.channelId, v.channelName));
  sub.push(sourceMark(v.id));
  const meta = [];
  if (S.settings.showViews && v.views) meta.push(views(v.views));
  // Count from the upload time so the label stays current between channel checks;
  // YouTube's own text only for upcoming premieres or when there's no time.
  const when = v.published && !v.upcoming ? ago(v.published) : v.age ? shortAgo(v.age) : '';
  if (when) meta.push(when);
  if (v.watchedAt) meta.push(`watched ${ago(v.watchedAt)}`);
  const badge = v.live ? h('span', { class: 'badge live' }, 'LIVE') : v.upcoming ? h('span', { class: 'badge' }, 'UPCOMING') : v.members ? h('span', { class: 'badge' }, 'MEMBERS') : v.short ? h('span', { class: 'badge' }, 'SHORT') : v.duration ? h('span', { class: 'badge' }, v.duration) : null;
  const pct = v.progress && v.lengthSeconds ? Math.min(100, (v.progress / v.lengthSeconds) * 100) : 0;
  const menuBtn = h('button', { class: 'icon-btn menu-btn', 'aria-label': 'More actions', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('more'));
  const el = h('article', { class: `card${v.watched ? ' watched' : ''}`, dataset: { id: v.id, channel: v.channelId || '', ...(feed ? { feed: '1' } : {}) } },
    h('a', { class: 'thumb', href, 'data-link': true, 'aria-label': v.title },
      // Data saver: always YouTube's small 320 px thumbnail.
      // Other sites' videos always use their own thumbnail.
      isOther(v.id) ? (v.thumb ? h('img', { src: viaVm(v.thumb), alt: '', loading: 'lazy', decoding: 'async' }) : h('div', { class: 'ph', 'aria-hidden': 'true' }))
        : h('img', { src: viaVm(S.settings.dataSaver || !v.thumb ? `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg` : v.thumb), alt: '', loading: 'lazy', decoding: 'async' }),
      badge,
      v.watched && pct > 0 ? h('span', { class: 'bar' }, h('i', { style: null, dataset: { w: pct } })) : null),
    h('div', { class: 'body' },
      showAv ? (v.channelId ? chanLink(v.channelId, { tabindex: '-1', 'aria-hidden': 'true' }, img(v.avatar, 'av')) : h('a', { href, 'data-link': true, tabindex: '-1', 'aria-hidden': 'true' }, img(v.avatar, 'av'))) : h('span'),
      h('div', {},
        h('a', { class: 'title', href, 'data-link': true }, title(v.title)),
        sub.length ? h('div', { class: 'sub' }, sub) : null,
        meta.length ? h('div', { class: 'sub' }, meta.join(' • ')) : null,
        feed && v.channelId && groupsOn() && S.settings.groupsOnCards && subscribed(v.channelId) ? h('div', { class: 'sub gline' }, groupTag(v.channelId, v.channelName)) : null),
      menuBtn));
  const bar = el.querySelector('.bar > i');
  if (bar) bar.style.width = `${bar.dataset.w}%`;
  menuBtn.addEventListener('click', e => { e.stopPropagation(); if (openMenu?.btn === menuBtn) { closeMenu(); return; } const r = menuBtn.getBoundingClientRect(); showMenu(videoMenu(v, el), { x: r.right - 240, y: r.bottom + 4 }, menuBtn); });
  el.append(quickTick(v));
  el._video = v;
  return el;
}

// ---------------- Quick playlist (owner, Dec 1, 2026) ----------------
// A checkbox on every video card, on every page, adds the video to the quick playlist. The first
// tick brings up a "Quick playlist N" button in the top bar, counting as you go; it plays the list
// in the order you ticked, even with autoplay off. YouTube videos move on by themselves when they
// end; the other sites' players don't say when a video ends, so a Next button moves on.
// Played videos stay in the list, dimmed, and the count goes up (owner, Dec 1: "2 / 20, 3 / 20");
// Clear empties it. The list is kept on the VM like Saved.
const QUICK = 'quickplaylist';
const inQuick = id => S.quick.some(v => v.id === id);
const quickTitle = on => (on ? 'In your quick playlist (click to take it out)' : 'Add to your quick playlist');
function quickTick(v) {
  const on = inQuick(v.id);
  const b = h('button', { class: `qtick${on ? ' on' : ''}`, role: 'checkbox', 'aria-checked': String(on), 'aria-label': `Quick playlist: ${v.title || 'this video'}`,
    title: quickTitle(on), dataset: { qid: v.id } }, on ? icon('check') : null);
  b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); quickToggle(v); });
  return b;
}
async function quickToggle(v) {
  const was = inQuick(v.id);
  S.quick = was ? S.quick.filter(x => x.id !== v.id) : [...S.quick, v];
  refreshQuick();
  try { S.quick = (await api(was ? '/quick/remove' : '/quick/add', was ? { id: v.id } : v)).quick; }
  catch (err) { toast(err.message); S.quick = was ? [...S.quick, v] : S.quick.filter(x => x.id !== v.id); }
  refreshQuick();
}
function refreshQuick() {
  document.documentElement.classList.toggle('qp-on', S.quick.length > 0);
  document.querySelectorAll('.qtick').forEach(b => {
    const on = inQuick(b.dataset.qid);
    b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); b.title = quickTitle(on);
    b.replaceChildren(...(on ? [icon('check')] : []));
  });
  const wrap = $('#topbar .qp-wrap');
  if (wrap) {
    wrap.hidden = !S.quick.length;
    const n = wrap.querySelector('.qp-n');
    if (n) n.textContent = S.quick.length; else if (!S.quick.length) wrap._normal?.();
  }
  document.dispatchEvent(new CustomEvent('quick-changed'));
}
// The top bar's Quick playlist button with a ✕ beside it that clears the list from any page (owner,
// Dec 1, 2026). With more than one video, ✕ asks first in the same spot: "Clear 15? Clear | Cancel".
async function quickClearAll() {
  S.quick = []; refreshQuick();
  try { S.quick = (await api('/quick/clear', {})).quick; } catch (err) { toast(err.message); }
  refreshQuick();
}
function quickBar() {
  const wrap = h('div', { class: 'qp-wrap', hidden: !S.quick.length });
  const normal = () => wrap.replaceChildren(
    h('button', { class: 'btn qp-btn', title: 'Play your quick playlist', onclick: playQuick },
      icon('play'), h('span', { class: 'qp-l' }, 'Quick playlist'), h('span', { class: 'qp-n' }, String(S.quick.length))),
    h('button', { class: 'btn qp-x', title: 'Clear the quick playlist', 'aria-label': 'Clear the quick playlist', onclick: () => {
      if (S.quick.length < 2) { quickClearAll(); return; }
      wrap.replaceChildren(h('span', { class: 'qp-ask' }, `Clear ${S.quick.length}?`),
        h('button', { class: 'btn danger qp-yes', onclick: () => { quickClearAll(); normal(); } }, 'Clear'),
        h('button', { class: 'btn quiet qp-no', onclick: normal }, 'Cancel'));
    } }, icon('x')));
  normal();
  wrap._normal = normal;
  return wrap;
}
const playQuick = () => { if (S.quick.length) go(`/watch?v=${encodeURIComponent(S.quick[0].id)}&list=${QUICK}`); };
// The next video in the list opens (or the list is done).
function quickAdvance(id) {
  const at = S.quick.findIndex(v => v.id === id);
  const next = at < 0 ? S.quick[0] : S.quick[at + 1];
  if (next) go(`/watch?v=${encodeURIComponent(next.id)}&list=${QUICK}`);
  else toast('That was the last video in your quick playlist.');
}
// The list beside the player while the quick playlist plays: Next, Clear, and the videos in order.
function quickPanel(side, id, alive) {
  side.hidden = false;
  const box = h('div', { class: 'pl-panel qp-panel' });
  side.prepend(box);
  const draw = () => {
    if (!alive()) return;
    const at = S.quick.findIndex(v => v.id === id);
    const next = at < 0 ? S.quick[0] : S.quick[at + 1];
    const grid = videoGrid(S.quick, { compact: true, batch: 300, list: QUICK });
    box.replaceChildren(
      h('div', { class: 'qp-head' },
        h('h2', {}, 'Quick playlist', h('span', { class: 'meta' }, ` · ${at >= 0 ? `${at + 1} / ` : ''}${S.quick.length}`)),
        h('div', { class: 'toolbar' },
          next ? h('button', { class: 'btn primary', title: `Next: ${next.title}`, onclick: () => quickAdvance(id) }, icon('play'), 'Next') : null,
          h('button', { class: 'btn quiet', onclick: quickClearAll }, 'Clear'))),
      S.quick.length ? h('div', { class: 'pl-scroll' }, grid) : h('p', { class: 'meta' }, 'Your quick playlist is empty.'));
    // Played videos dimmed; the playing one highlighted and, with room, second from the top, so
    // the one before it stays in view (owner, Dec 1, 2026).
    const cards = [...grid.querySelectorAll('.card')];
    cards.forEach((c, i) => c.classList.toggle('qp-played', at >= 0 && i < at));
    const cur = cards[at];
    if (cur) {
      cur.classList.add('current');
      const top = cards[at - 1] || cur;
      const place = () => { const sc = box.querySelector('.pl-scroll'); if (sc && top.isConnected) sc.scrollTop += top.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8; };
      // Once now and once more after the page has settled (the panel can be drawn before it is shown).
      requestAnimationFrame(place); setTimeout(place, 400);
    }
    // A second Next right under the player, beside theater and full screen, so it is always at hand.
    const tools = document.querySelector('.watch .player-tools');
    tools?.querySelector('.qp-next')?.remove();
    if (tools && next) tools.prepend(h('button', { class: 'btn primary qp-next', title: `Next: ${next.title}`, onclick: () => quickAdvance(id) }, icon('play'), 'Next'));
  };
  draw();
  document.addEventListener('quick-changed', draw);
  onLeave(() => document.removeEventListener('quick-changed', draw));
}

// ---------------- Full title on hover (owner, Nov 30, 2026) ----------------
// A title cut off after two lines shows in full in a small box over the card when the mouse
// rests on the title itself (never the thumbnail) for TITLE_TIP_DELAY. Sweeping past shows
// nothing, titles that already fit show nothing, and the box takes no clicks, so clicking
// still opens the video. It sits on top of the card, so nothing on the page moves.
const TITLE_TIP_DELAY = 800;
const titleTip = { el: null, timer: null, link: null };
function hideTitleTip() {
  clearTimeout(titleTip.timer);
  titleTip.el?.remove();
  Object.assign(titleTip, { el: null, timer: null, link: null });
}
function showTitleTip(link) {
  if (!link.isConnected || link.scrollHeight <= link.clientHeight + 1) return; // fits: nothing hidden
  const r = link.getBoundingClientRect(), cs = getComputedStyle(link);
  const tip = h('div', { class: 'title-tip', 'aria-hidden': 'true' }, link.textContent);
  // Same font and width as the title, its text exactly over the title's first lines.
  Object.assign(tip.style, { left: `${r.left - 9}px`, top: `${r.top - 6}px`, width: `${r.width + 18}px`, fontSize: cs.fontSize, lineHeight: cs.lineHeight, fontWeight: cs.fontWeight });
  document.body.append(tip);
  // Keep it on screen when the card is near the window's bottom edge.
  const b = tip.getBoundingClientRect();
  if (b.bottom > innerHeight - 8) tip.style.top = `${Math.max(8, innerHeight - 8 - b.height)}px`;
  titleTip.el = tip;
}
document.addEventListener('pointerover', e => {
  if (!canHover.matches) return;
  const link = e.target.closest?.('.card .title');
  if (!link || link === titleTip.link) return;
  hideTitleTip();
  titleTip.link = link;
  titleTip.timer = setTimeout(() => showTitleTip(link), TITLE_TIP_DELAY);
});
document.addEventListener('pointerout', e => {
  const link = titleTip.link;
  if (link && !link.contains(e.relatedTarget)) hideTitleTip();
});
for (const ev of ['pointerdown', 'wheel', 'keydown']) document.addEventListener(ev, hideTitleTip, { passive: true, capture: true });
window.addEventListener('scroll', hideTitleTip, { passive: true, capture: true });
window.addEventListener('blur', hideTitleTip);
window.addEventListener('popstate', hideTitleTip);

// ---------------- Hover preview (youtube.com calls it "Inline playback") ----------------
// Resting the mouse on a thumbnail plays the video there, muted, in YouTube's own
// embedded player: a sound button, a captions button and a progress bar along the
// bottom edge. Moving away stops it. Never on touch screens, in Up Next, with Data saver,
// or for live, upcoming and members-only videos. Nothing is saved to history.
const PREVIEW_DELAY = 400; // ms the mouse must rest first, so sweeping across the grid loads nothing
const HIDE_YT_OVERLAY = 3; // s of hidden playback while YouTube's start overlay fades
const canHover = matchMedia('(hover: hover) and (pointer: fine)');
const pv = { card: null, timer: null, player: null, layer: null, tick: null, grown: false, growTimer: null, unGrow: null };

function previewable(c) {
  const v = c?._video;
  return !!v && S.settings.hoverPreview && !S.settings.dataSaver && canHover.matches
    && !c.closest('.compact') && !v.live && !v.upcoming && !v.members && !isOther(v.id);
}

function stopPreview() {
  clearTimeout(pv.timer); clearInterval(pv.tick); clearTimeout(pv.growTimer);
  const unGrow = pv.unGrow;
  try { unGrow?.(); } catch { /* the grown view's own cleanup; never blocks stopping */ }
  try { pv.player?.destroy(); } catch { /* already gone */ }
  pv.layer?.remove();
  pv.card?.classList.remove('previewing');
  Object.assign(pv, { card: null, timer: null, player: null, layer: null, tick: null, grown: false, growTimer: null, unGrow: null });
}

// The growing preview (owner, Nov 29, 2026, after YouTube's TV app): a preview that keeps playing
// for the chosen time (Settings, 30 s at first) grows from its thumbnail toward the middle of the
// window, to about theater size, in front of the page, which is blurred and darkened. From then on
// it is no longer a hover preview: the mouse can go anywhere, other windows and screens don't stop
// it, and it counts as watched. Clicking the video pauses it, F or the button goes full screen, and
// Esc, Close or a click outside the video closes it. The sound and captions stay as they were.
// When the video ends it shrinks back into its thumbnail. The same player grows (moving YouTube's
// frame elsewhere in the page would reload it), so it is fixed in place over the page instead.
const GROW_UNDER = 56;  // px under the grown video for its title and buttons
const GROW_MARGIN = 24; // px kept free around it
function growTarget() {
  const aw = Math.max(160, innerWidth - 2 * GROW_MARGIN), ah = Math.max(90, innerHeight - 2 * GROW_MARGIN - GROW_UNDER);
  const w = Math.min(aw, ah * 16 / 9), hgt = w * 9 / 16;
  return { left: (innerWidth - w) / 2, top: Math.max(GROW_MARGIN, (innerHeight - hgt - GROW_UNDER) / 2), width: w, height: hgt };
}
function placeLayer(layer, r) {
  for (const k of ['left', 'top', 'width', 'height']) layer.style[k] = `${Math.round(r[k] * 10) / 10}px`;
}

async function startPreview(c) {
  const v = c._video;
  const thumb = c.querySelector('.thumb');
  const host = h('div');
  const soundBtn = h('button', { class: 'pv-btn', type: 'button' });
  const ccBtn = h('button', { class: 'pv-btn', type: 'button', title: 'Captions', 'aria-label': 'Captions' }, icon('cc'));
  const fill = h('i');
  const bar = h('span', { class: 'pv-bar', title: 'Jump to here' }, fill);
  const left = h('span', { class: 'pv-time' });
  // Only used once grown: a cover that takes clicks (pause) instead of the link, and the row
  // under the video.
  const catcher = h('div', { class: 'pv-catch' });
  const fsBtn = h('button', { class: 'pv-btn', type: 'button' });
  const closeBtn = h('button', { class: 'pv-close', type: 'button', title: 'Close (Esc)' }, icon('x'), 'Close');
  const under = h('div', { class: 'pv-under' }, h('span', { class: 'pv-title' }, title(v.title)), fsBtn, closeBtn);
  const layer = h('div', { class: 'pv-layer' }, h('div', { class: 'pv-frame' }, host), catcher, h('div', { class: 'pv-tools' }, ccBtn, soundBtn), left, bar, under);
  thumb.append(layer);
  Object.assign(pv, { layer });
  c.classList.add('previewing');

  let YT;
  try { YT = await loadYouTubeApi(); } catch { stopPreview(); return; }
  if (pv.card !== c) return;
  const p = () => pv.card === c ? pv.player : null;
  const drawSound = () => {
    const on = p() && !p().isMuted?.();
    soundBtn.replaceChildren(icon(on ? 'volume' : 'volumeOff'));
    soundBtn.title = on ? 'Mute' : 'Turn the sound on';
    soundBtn.setAttribute('aria-label', soundBtn.title);
  };
  const drawCc = () => ccBtn.setAttribute('aria-pressed', String(!!S.settings.previewCaptions));
  const setCaptions = on => {
    try { if (on) { p().loadModule('captions'); p().setOption('captions', 'reload', true); } else p().unloadModule('captions'); } catch { /* no captions module */ }
  };
  // Buttons sit inside the thumbnail link: keep their clicks from opening the video.
  const own = fn => e => { e.preventDefault(); e.stopPropagation(); if (p()) fn(); };
  soundBtn.addEventListener('click', own(() => {
    const on = p().isMuted();
    if (on) { p().unMute(); p().setVolume(100); } else p().mute();
    saveSetting({ previewSound: on }).catch(() => {});
    setTimeout(drawSound, 50);
  }));
  ccBtn.addEventListener('click', own(() => {
    const on = !S.settings.previewCaptions;
    setCaptions(on);
    saveSetting({ previewCaptions: on }).catch(() => {});
    drawCc();
  }));
  // Click the bar to jump (like youtube.com). YouTube's embed shows its title, pause sign
  // and logo again for ~3 s after every jump; the owner tried it and kept it (Nov 24).
  bar.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    const pl = p(), d = pl?.getDuration?.() || 0, r = bar.getBoundingClientRect();
    if (d) pl.seekTo(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * d, true);
  });
  drawSound(); drawCc();

  // ----- growing -----
  const isFs = () => document.fullscreenElement === layer;
  const drawFs = () => {
    fsBtn.replaceChildren(icon(isFs() ? 'fullscreenExit' : 'fullscreen'));
    fsBtn.title = isFs() ? 'Exit full screen (f)' : 'Full screen (f)';
    fsBtn.setAttribute('aria-label', isFs() ? 'Exit full screen' : 'Full screen');
  };
  const toggleFs = () => { if (isFs()) document.exitFullscreen().catch(() => {}); else layer.requestFullscreen?.().catch(() => {}); };
  const togglePlay = () => {
    const pl = p(); if (!pl?.getPlayerState) return;
    if (pl.getPlayerState() === YT.PlayerState.PLAYING) pl.pauseVideo(); else pl.playVideo();
  };
  // Once grown it is really being watched: saved like the watch page does, every few seconds.
  let lastSent = -1;
  const send = (finished = false, beacon = false) => {
    const pl = p(); if (!pl?.getCurrentTime) return;
    const t = Math.floor(pl.getCurrentTime() || 0);
    if (!finished && Math.abs(t - lastSent) < 3) return;
    lastSent = t;
    const len = v.lengthSeconds || Math.floor(pl.getDuration?.() || 0);
    const body = { id: v.id, t, finished, title: v.title, channelId: v.channelId, channelName: v.channelName, lengthSeconds: len };
    if (S.settings.rememberHistory) { v.lengthSeconds = len; v.progress = finished ? len : t; v.watched = true; }
    if (beacon) navigator.sendBeacon('/api/progress', new Blob([JSON.stringify(body)], { type: 'application/json' }));
    else api('/progress', body).catch(() => {});
  };
  let dim = null, saveTimer = null, idleTimer = null, closing = false;
  const onResize = () => { if (!isFs() && !closing) placeLayer(layer, growTarget()); };
  const onWheel = e => e.preventDefault();
  const onPageHide = () => send(false, true);
  const onKey = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeGrown(); }
    else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); e.stopPropagation(); toggleFs(); }
    else if (e.key === ' ' || e.key === 'k') { e.preventDefault(); e.stopPropagation(); togglePlay(); }
    // The page behind is out of use while the video is grown: it doesn't scroll.
    else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) e.preventDefault();
  };
  // In full screen the row under the video sits over its bottom edge and fades when the mouse rests.
  const onMove = () => {
    layer.classList.remove('idle'); clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (isFs()) layer.classList.add('idle'); }, 2500);
  };
  const markCard = () => {
    if (!v.watched) return;
    c.classList.add('watched');
    const pct = v.progress && v.lengthSeconds ? Math.min(100, (v.progress / v.lengthSeconds) * 100) : 0;
    let b = thumb.querySelector(':scope > .bar');
    if (!b && pct > 0) { b = h('span', { class: 'bar' }, h('i')); thumb.append(b); }
    if (b) b.firstChild.style.width = `${pct}%`;
  };
  // Undoes everything growing set up; stopPreview calls it, whatever the way out.
  const unGrow = () => {
    send();
    clearInterval(saveTimer); clearTimeout(idleTimer);
    if (isFs()) document.exitFullscreen().catch(() => {});
    window.removeEventListener('resize', onResize);
    window.removeEventListener('wheel', onWheel, { capture: true });
    window.removeEventListener('pagehide', onPageHide);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('fullscreenchange', drawFs);
    const d = dim; dim = null;
    if (d) { d.classList.remove('on'); setTimeout(() => d.remove(), 300); }
    markCard();
  };
  const closeGrown = (finished = false) => {
    if (closing || pv.card !== c) return;
    closing = true;
    if (finished) send(true);
    const back = () => {
      dim?.classList.remove('on');
      layer.classList.add('shrinking');
      placeLayer(layer, thumb.getBoundingClientRect());
      setTimeout(() => { if (pv.card === c) stopPreview(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320);
    };
    if (isFs()) document.exitFullscreen().then(() => setTimeout(back, 50), back); else back();
  };
  const grow = () => {
    if (pv.card !== c || pv.grown || !S.settings.hoverGrow || !layer.classList.contains('playing')) return;
    closeMenu();
    pv.grown = true; pv.unGrow = unGrow;
    placeLayer(layer, thumb.getBoundingClientRect());
    layer.classList.add('grown');
    dim = h('div', { class: 'pv-dim' });
    dim.addEventListener('click', e => { e.preventDefault(); closeGrown(); });
    document.body.append(dim);
    layer.getBoundingClientRect(); // starts the move from the thumbnail's own spot
    dim.classList.add('on');
    placeLayer(layer, growTarget());
    window.addEventListener('resize', onResize);
    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('fullscreenchange', drawFs);
    layer.addEventListener('mousemove', onMove);
    drawFs();
    send();
    saveTimer = setInterval(send, 10000);
  };
  // While grown, no click inside it opens the link it sits in.
  layer.addEventListener('click', e => {
    if (!pv.grown || pv.card !== c) return;
    e.preventDefault(); e.stopPropagation();
    if (e.target === catcher) togglePlay();
  });
  catcher.addEventListener('dblclick', e => { if (pv.grown) { e.preventDefault(); toggleFs(); } });
  fsBtn.addEventListener('click', own(toggleFs));
  closeBtn.addEventListener('click', own(() => closeGrown()));

  const from = S.settings.resume && v.progress > 5 && v.lengthSeconds && v.progress < v.lengthSeconds - 15 ? Math.floor(v.progress) : 0;
  pv.player = new YT.Player(host, {
    videoId: v.id, host: 'https://www.youtube.com', width: '100%', height: '100%',
    playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, rel: 0, playsinline: 1,
      cc_load_policy: S.settings.previewCaptions ? 1 : 0, start: from, origin: location.origin, enablejsapi: 1 },
    events: {
      onReady: e => {
        if (pv.card !== c) return;
        e.target.mute(); e.target.playVideo();
        // YouTube's player keeps its own captions memory from earlier videos; the CC button wins.
        setCaptions(!!S.settings.previewCaptions);
      },
      onStateChange: e => {
        if (pv.card !== c) return;
        // The end of the video: a grown one shrinks back into its thumbnail and stops.
        if (e.data === YT.PlayerState.ENDED && pv.grown) { closeGrown(true); return; }
        if (e.data !== YT.PlayerState.PLAYING || pv.tick) return;
        // YouTube's embed draws its own title, pause sign and logo over the first ~3 s of
        // playback (again after any jump). The thumbnail stays on top while they fade, so
        // the preview shows from about 3 s in.
        const t0 = e.target.getCurrentTime() || 0;
        pv.tick = setInterval(() => {
          const pl = p(); if (!pl?.getCurrentTime) return;
          const t = pl.getCurrentTime() || 0, d = pl.getDuration() || 0;
          if (!layer.classList.contains('playing')) {
            if (t - t0 < HIDE_YT_OVERLAY && t < d - 1) return;
            if (!S.settings.previewCaptions) setCaptions(false);
            layer.classList.add('playing');
            // Sound only once the page has been clicked this visit: browsers stop
            // videos that start with sound before that.
            if (S.settings.previewSound && navigator.userActivation?.hasBeenActive !== false) { pl.unMute(); pl.setVolume(100); }
            setTimeout(drawSound, 50);
            // Counted from the moment the preview shows.
            if (S.settings.hoverGrow) pv.growTimer = setTimeout(grow, (S.settings.hoverGrowAfter || 30) * 1000);
            return;
          }
          fill.style.width = d ? `${(t / d) * 100}%` : '0';
          left.textContent = d ? duration(Math.max(0, Math.round(d - t))) : '';
        }, 100);
      },
      onError: () => { if (pv.card === c) stopPreview(); }, // embedding blocked etc.: just the thumbnail
    },
  });
}

document.addEventListener('pointerover', e => {
  if (pv.grown) return; // a grown preview no longer follows the mouse
  const c = e.target.closest?.('.card');
  const onThumb = !!e.target.closest?.('.card .thumb');
  if (c && onThumb && c === pv.card) return;
  if (pv.card && (!onThumb || c !== pv.card)) stopPreview();
  if (!onThumb || !previewable(c)) return;
  pv.card = c;
  pv.timer = setTimeout(() => { if (pv.card === c) startPreview(c); }, PREVIEW_DELAY);
});
// The small preview stops when the mouse leaves the window or the window loses focus (a click on
// another screen); a grown one keeps playing, as the watch page does.
const stopSmallPreview = () => { if (!pv.grown) stopPreview(); };
document.documentElement.addEventListener('pointerleave', stopSmallPreview);
window.addEventListener('blur', stopSmallPreview);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') stopSmallPreview(); });
// Clicking a playing preview opens the video where the preview had got to (as youtube.com does).
document.addEventListener('click', e => {
  if (pv.grown) return;
  const a = e.target.closest?.('.card.previewing a.thumb');
  const t = a && pv.player?.getCurrentTime ? Math.floor(pv.player.getCurrentTime() || 0) : 0;
  if (t > 2) a.setAttribute('href', `${a.getAttribute('href').replace(/&t=\d+/, '')}&t=${t}`);
}, true);

// Draws cards in batches as the owner scrolls, so 1,000 videos stay fast.
function videoGrid(items, opts = {}) {
  const grid = h('div', { class: `grid${S.settings.viewType === 'list' && !opts.compact ? ' list' : ''}${opts.compact ? ' compact' : ''}` });
  let i = 0;
  const step = opts.batch || 48;
  const sentinel = h('div', { class: 'sentinel' });
  const more = () => {
    const end = Math.min(items.length, i + step);
    for (; i < end; i++) grid.append(card(items[i], opts));
    if (i >= items.length) { io.disconnect(); sentinel.remove(); }
  };
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) more(); }, { rootMargin: '1200px' });
  more();
  const wrap = h('div', {}, grid, sentinel);
  if (i < items.length) { io.observe(sentinel); onLeave(() => io.disconnect()); }
  wrap.grid = grid;
  wrap.add = list => { for (const v of list) grid.append(card(v, opts)); };
  return wrap;
}

function skeletonGrid(n = 12) {
  return h('div', { class: 'grid', 'aria-hidden': 'true' }, Array.from({ length: n }, () =>
    h('div', { class: 'skel-card' }, h('div', { class: 'skel s-thumb' }), h('div', { class: 'skel s-line' }), h('div', { class: 'skel s-line short' }))));
}

function errorBox(err, retry) {
  return h('div', { class: 'empty' }, h('h2', {}, 'This page could not be loaded'), h('p', {}, err.message || String(err)),
    retry ? h('button', { class: 'btn', onclick: retry }, icon('refresh'), 'Try again') : null);
}

// ---------------- rail and top bar ----------------
const NAV = [
  { path: '/home', icon: 'home', label: 'Home' },
  { path: '/explore', icon: 'compass', label: 'Explore', when: () => S.settings.showExplore !== false },
  { path: '/', icon: 'rss', label: 'Subscriptions' },
  { path: '/channels', icon: 'users', label: 'Channels' },
  { path: '/history', icon: 'clock', label: 'History' },
  { path: '/saved', icon: 'bookmark', label: 'Saved' },
  { path: '/settings', icon: 'sliders', label: 'Settings' },
];

function drawRail() {
  const rail = $('#rail');
  put(rail,
    h('button', { class: 'item rail-toggle', title: S.settings.railLabels ? 'Hide labels' : 'Show labels', 'aria-label': 'Toggle labels', onclick: () => saveSetting({ railLabels: !S.settings.railLabels }) }, icon('menu')),
    h('div', { class: 'rail-nav' }, NAV.filter(n => !n.when || n.when()).map(n => h('a', { class: 'item', href: n.path, 'data-link': true, title: n.label, 'data-path': n.path }, icon(n.icon), h('span', { class: 'label' }, n.label)))),
    S.settings.showRailAvatars ? h('hr') : null,
    S.settings.showRailAvatars ? h('div', { class: 'rail-avatars', 'aria-label': 'Your channels' },
      shownSubs().map(s => chanLink(s.id, { title: s.name }, img(s.avatar, '', ''), h('span', { class: 'name' }, s.name)))) : null);
  markRail();
}

function markRail() {
  const p = location.pathname;
  document.querySelectorAll('.rail .item[data-path]').forEach(a => {
    if (a.dataset.path === p) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

// Drop-down under the search box: recent searches (empty box, "Remember searches" on)
// or YouTube's suggestions while typing ("Search suggestions" on). Both optional: any
// failure just shows nothing.
function searchDropdown(form, input) {
  const list = h('div', { class: 'search-drop', role: 'listbox', hidden: true });
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-autocomplete', 'list');
  form.append(list);
  let items = [], active = -1, kind = '', seq = 0, timer = null;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
  const pick = q => { input.value = q; close(); form.requestSubmit(); };
  const draw = () => {
    if (!items.length) { close(); return; }
    list.replaceChildren(...items.map((q, i) => h('div', { class: `opt${i === active ? ' on' : ''}`, role: 'option', 'aria-selected': String(i === active),
      onmousedown: e => { e.preventDefault(); pick(q); } },
      icon(kind === 'recent' ? 'clock' : 'search'), h('span', {}, q),
      kind === 'recent' ? h('button', { class: 'x', type: 'button', 'aria-label': `Remove ${q} from recent searches`, title: 'Remove',
        onmousedown: async e => { e.preventDefault(); e.stopPropagation(); items = (await api('/searches/remove', { q })).items.map(s => s.q); draw(); } }, icon('x')) : null)));
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
  };
  const update = async () => {
    const v = input.value.trim();
    const my = ++seq;
    if (!v) {
      if (!S.settings.rememberSearches) { close(); return; }
      const r = await api('/searches').catch(() => ({ items: [] }));
      if (my !== seq) return;
      kind = 'recent'; items = r.items.map(s => s.q); active = -1; draw();
      return;
    }
    if (!S.settings.searchSuggestions || internalUrl(v) || linkSite(v)) { close(); return; }
    const r = await api(`/suggest?q=${encodeURIComponent(v)}`).catch(() => ({ items: [] }));
    if (my !== seq || document.activeElement !== input) return;
    kind = 'suggest'; items = r.items; active = -1; draw();
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(update, input.value.trim() ? 180 : 0); });
  input.addEventListener('focus', () => { if (!input.value.trim()) update(); });
  input.addEventListener('blur', () => { seq++; close(); });
  input.addEventListener('keydown', e => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length + 1) % (items.length + 1);
      if (active === items.length) active = -1;
      draw();
    } else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(items[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  return { close };
}

// The top bar (owner, Dec 1, 2026): search looks on YouTube only, which the "Search YouTube"
// section at the bar's left says ("YouTube" on phones). A link from Rumble, Odysee or BitChute
// opens its channel or video in the app, and the section says "Open Rumble link" as soon as such a
// link is pasted. The hint names only the sites switched on in Settings → Search and sites ("or paste a
// Rumble, Odysee or BitChute link"; "or paste a link" on phones) and is empty with none of them on:
// that YouTube links work needs no explaining (owner).
const narrowBar = matchMedia('(max-width: 600px)');
const barHint = () => {
  const names = otherSitesOn().map(k => SITE_LABEL[k]);
  if (!names.length) return '';
  return narrowBar.matches ? 'or paste a link' : `or paste a ${listWords(names)} link`;
};
const barWhere = v => {
  // A link from a site switched off keeps "Search YouTube"; Enter then says that site is off.
  const site = linkSite(v), name = site && siteOn(site) && SITE_LABEL[site];
  if (narrowBar.matches) return name || 'YouTube';
  return name ? `Open ${name} link` : 'Search YouTube';
};
// The section is as wide as its longest possible words (invisible copies underneath), so the text
// in the bar never moves when a pasted link changes them.
const barWhereSizes = () => ['', ...otherSitesOn().map(k => `${k}.com/x`)].map(barWhere);
narrowBar.addEventListener('change', () => refreshTopbar());
// The top bar drawn again for a change of settings, keeping whatever is typed in it.
function refreshTopbar() {
  const i = $('#topbar input[name=q]');
  if (!i) return;
  const focused = document.activeElement === i;
  drawTopbar(i.value);
  if (focused) $('#topbar input[name=q]').focus();
}
function drawTopbar(keep) {
  const q = keep ?? (new URLSearchParams(location.search).get('q') || '');
  const input = h('input', { type: 'search', name: 'q', placeholder: barHint(), 'aria-label': 'Search YouTube, or paste a link', value: q, autocomplete: 'off' });
  const whereNow = h('span', { class: 'bs-now' });
  const where = h('span', { class: 'bar-sec' }, ...barWhereSizes().map(t => h('span', { class: 'bs-size', 'aria-hidden': 'true' }, t)), whereNow);
  const showWhere = () => {
    const site = linkSite(input.value);
    whereNow.textContent = barWhere(input.value);
    where.title = site && siteOn(site) ? `Opens this ${SITE_LABEL[site]} link in the app` : 'Search looks on YouTube';
  };
  input.addEventListener('input', showWhere);
  showWhere();
  let opening = false;
  const form = h('form', { class: 'search', role: 'search', onsubmit: async e => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    closeDrop();
    if (linkSite(v)) {
      if (opening) return;
      opening = true;
      try { go((await api(`/site/open?url=${encodeURIComponent(v)}`)).path); } catch (err) { toast(err.message); } finally { opening = false; }
      return;
    }
    const inner = internalUrl(v) || (/^[\w-]{11}$/.test(v) ? `/watch?v=${v}` : '');
    go(inner || `/search?q=${encodeURIComponent(v)}`);
  } }, where, input, h('button', { class: 'icon-btn', type: 'submit', 'aria-label': 'Search' }, icon('search')));
  const drop = searchDropdown(form, input);
  const closeDrop = drop.close;
  $('#topbar').replaceChildren(
    h('div', { class: 'group nav-arrows' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => history.back() }, icon('back')),
      h('button', { class: 'icon-btn', 'aria-label': 'Forward', onclick: () => history.forward() }, icon('forward'))),
    form,
    h('div', { class: 'group' },
      quickBar(),
      h('button', { class: 'icon-btn', 'aria-label': 'Switch light or dark', title: 'Switch light or dark', onclick: () => {
        const now = document.documentElement.getAttribute('data-theme');
        saveSetting({ theme: now === 'dark' ? 'light' : 'dark' });
      } }, themeIcon())));
}

function themeIcon() {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z');
  s.append(p);
  return s;
}

// ---------------- router ----------------
let leaveHooks = [];
function onLeave(fn) { leaveHooks.push(fn); }
let routeToken = 0;
let landed = false; // first page of this visit decides Subscriptions or Home

function go(url, { replace = false } = {}) {
  if (url === location.pathname + location.search) return;
  history[replace ? 'replaceState' : 'pushState']({}, '', url);
  route();
}

document.addEventListener('click', e => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});
window.addEventListener('popstate', route);

async function route() {
  closeMenu();
  stopPreview();
  checkBuild();
  for (const fn of leaveHooks.splice(0)) { try { fn(); } catch { /* ignore */ } }
  const token = ++routeToken;
  const p = location.pathname;
  const q = new URLSearchParams(location.search);
  const view = $('#view');
  view.replaceChildren();
  // Lets the bars above the page match its width (Settings is a narrower column).
  $('.main').dataset.page = p === '/settings' ? 'settings' : '';
  markRail();
  drawTopbar();
  window.scrollTo(0, 0);
  const alive = () => token === routeToken;
  let m;
  try {
    if (p === '/' && S.settings.landing === 'home' && !landed) { landed = true; go('/home', { replace: true }); return; }
    landed = true;
    if (p === '/') await viewSubscriptions(view, alive);
    else if (p === '/home') await viewHome(view, alive);
    else if (p === '/explore') await viewExplore(view, alive, q.get('t') || 'news');
    else if (p === '/watch' && /^(rumble:v[a-z0-9]{3,12}|odysee:[0-9a-f]{40}|bitchute:[A-Za-z0-9]{6,20})$/.test(q.get('v') || '')) await viewWatchSite(view, alive, q.get('v'), q.get('list') === QUICK ? QUICK : '');
    else if (p === '/watch' && /^[\w-]{11}$/.test(q.get('v') || '')) await viewWatch(view, alive, q.get('v'), parseInt(q.get('t'), 10) || 0, /^[\w-]{10,64}$/.test(q.get('list') || '') ? q.get('list') : '');
    else if (p === '/playlist' && /^[\w-]{10,64}$/.test(q.get('list') || '')) await viewPlaylist(view, alive, q.get('list'));
    else if ((m = /^\/channel\/(UC[\w-]{22})$/.exec(p))) await viewChannel(view, alive, m[1]);
    else if (p === '/site-channel' && isOther(q.get('id') || '')) await viewSiteChannel(view, alive, q.get('id'));
    else if ((m = /^\/(@|c\/|user\/)([^/]+)(?:\/[a-z]+)?\/?$/.exec(decodeURIComponent(p)))) await openChannelByName(view, alive, m[1], m[2]);
    else if (p === '/channels') viewChannels(view);
    else if (p === '/history') await viewHistory(view, alive);
    else if (p === '/saved') await viewSaved(view, alive);
    else if (p === '/search') await viewSearch(view, alive, q.get('q') || '');
    else if (p === '/settings') viewSettings(view);
    else if (p === '/certificate') viewCertificate(view);
    else view.append(h('div', { class: 'empty' }, h('h2', {}, 'Page not found'), h('a', { class: 'btn', href: '/', 'data-link': true }, 'Go to Subscriptions')));
  } catch (err) {
    if (alive()) view.replaceChildren(errorBox(err, route));
  }
}

function pageHead(iconName, text, ...right) {
  document.title = `${text} · YT`;
  return h('div', { class: 'page-head' }, h('h1', {}, icon(iconName), text), right.length ? h('div', { class: 'toolbar' }, right) : null);
}

// The title row with the site buttons (owner, Dec 1, 2026): Home, Explore, Subscriptions and
// Channels show the site buttons right after the title. Every one of these titles is as wide as
// "Subscriptions" (an invisible copy of it underneath sets the width, so this holds with any font
// or zoom), so the buttons start at the same spot on every page. Narrow screens put them under
// the title.
function pageHeadSites(iconName, text, sites, ...right) {
  document.title = `${text} · YT`;
  const title = h('h1', { class: 'ph-title' },
    h('span', { class: 'ph-size', 'aria-hidden': 'true' }, icon('rss'), 'Subscriptions'),
    h('span', { class: 'ph-now' }, icon(iconName), text));
  right = right.filter(Boolean);
  return h('div', { class: 'page-head with-sites' }, h('div', { class: 'ph-left' }, title, sites), right.length ? h('div', { class: 'toolbar' }, right) : null);
}
// The site buttons: a box adds or removes a site, the name shows only that site, and one site
// always stays ticked. `sites()` lists the sites in use on that page (YouTube first); each page
// remembers its own choice in `skipKey`. The row hides when only one site is in use.
function siteButtons(sites, skipKey, onChange) {
  const row = h('div', { class: 'gpick site-row', role: 'group', 'aria-label': 'Sites to show' });
  const picked = () => { const all = sites(), p = all.filter(k => !(S.settings[skipKey] || []).includes(k)); return p.length ? p : all; };
  const save = skip => {
    S.settings[skipKey] = skip; draw(); onChange();
    saveSetting({ [skipKey]: skip }).catch(() => toast('The choice of sites could not be saved.'));
  };
  function draw() {
    const all = sites(), on = new Set(picked());
    row.hidden = all.length < 2;
    put(row, all.map(k => {
      const isOn = on.has(k), last = isOn && on.size === 1, name = SITE_LABEL[k];
      const box = h('button', { class: 'box', role: 'checkbox', 'aria-checked': String(isOn),
        'aria-label': last ? `${name} stays ticked: one site always shows` : `${isOn ? 'Stop showing' : 'Also show'} ${name}`,
        title: last ? 'One site always stays ticked' : isOn ? `Stop showing ${name}` : `Also show ${name}`,
        onclick: () => { if (last) return; const skip = S.settings[skipKey] || []; save(isOn ? [...skip, k] : skip.filter(x => x !== k)); } }, isOn ? icon('check') : null);
      const label = h('button', { class: 'name', title: `Show only ${name}`, onclick: () => save(all.filter(x => x !== k)) }, name);
      return h('span', { class: `gchip${isOn ? ' on' : ''}` }, box, label);
    }));
  }
  draw();
  return { row, picked, draw };
}
// Explore shows YouTube's picks only: a ticked YouTube button that cannot be changed, and the other
// sites switched on in Settings beside it, faded and unticked (owner, Dec 1, 2026), so the row
// looks the same on every page. Shown only while another site is switched on.
const exploreSiteRow = () => {
  const tip = 'Explore shows YouTube’s picks only.';
  const chip = (k, on) => h('span', { class: `gchip locked${on ? ' on' : ' off'}`, title: tip, 'aria-disabled': on ? null : 'true' },
    h('span', { class: 'box', 'aria-hidden': 'true' }, on ? icon('check') : null), h('span', { class: 'name' }, SITE_LABEL[k]));
  return h('div', { class: 'gpick site-row', role: 'group', 'aria-label': tip, hidden: !otherSitesOn().length },
    chip('youtube', true), ...otherSitesOn().map(k => chip(k, false)));
};

// ---------------- Subscriptions ----------------
async function viewSubscriptions(view, alive) {
  // The page only shows what the VM already has; it never asks YouTube (owner, Nov 28, 2026).
  // One button in a fixed spot left of the sort buttons, always the same width (sized for
  // "99+ videos waiting", text centered; phones drop "waiting"), so nothing ever shifts:
  // "No videos waiting", "3 videos waiting", ... A click adds what is waiting. With
  // Auto-refresh on, about 3 minutes after the first new video the button turns red, counts
  // 3, 2, 1 and adds them by itself (at a calm moment near the top; see tryAuto).
  const waitLabel = n => [n ? `${n > 99 ? '99+' : n.toLocaleString('en-US')} video${n === 1 ? '' : 's'}` : 'No videos', h('span', { class: 'wb-long' }, ' waiting')];
  const waitIcon = h('span', { class: 'wb-icon' }, icon('refresh'));
  const waitText = h('span', { class: 'wb-text' });
  const waitBtn = h('button', { class: 'btn waitbtn', onclick: () => clickWait() },
    h('span', { class: 'wb' },
      h('span', { class: 'wb-size', 'aria-hidden': 'true' }, h('span', { class: 'wb-icon' }, icon('refresh')), ...waitLabel(100)),
      h('span', { class: 'wb-now' }, waitIcon, waitText)));
  // Shown only while Settings → "Force check all channels now" runs.
  const status = h('p', { class: 'feed-status', hidden: true });
  // Sorts only the videos already kept (your per-channel and age limits); nothing extra is fetched.
  // Popular uses the view count seen at the channel's last check.
  const sortBar = h('div', { class: 'seg pill', role: 'group', 'aria-label': 'Sort videos' });
  const drawSort = () => sortBar.replaceChildren(...[['latest', 'Latest'], ['popular', 'Popular'], ['oldest', 'Oldest']].map(([v, t]) =>
    h('button', { 'aria-pressed': String((S.settings.subsSort || 'latest') === v), onclick: async () => {
      if ((S.settings.subsSort || 'latest') === v) return;
      S.settings.subsSort = v; drawSort(); paint();
      saveSetting({ subsSort: v }).catch(() => toast('The sort order could not be saved.'));
    } }, t)));
  drawSort();
  const sorted = items => {
    const k = S.settings.subsSort || 'latest';
    if (k === 'popular') return [...items].sort((a, b) => viewCount(b.views) - viewCount(a.views));
    if (k === 'oldest') return [...items].sort((a, b) => (a.published || 0) - (b.published || 0));
    return [...items].sort((a, b) => (b.published || 0) - (a.published || 0));
  };
  // Site buttons on the title row (owner, Dec 1, 2026); they work together with the groups row below.
  const siteRow = siteButtons(subsSites, 'subsSiteSkip', () => onPick()).row;
  view.append(pageHeadSites('rss', 'Subscriptions', siteRow, waitBtn, sortBar), status);
  // Groups: the picker row and a quiet line about unassigned channels mixed in.
  const picker = groupsOn() ? groupPicker() : null;
  const mixLine = h('p', { class: 'gmix', hidden: true });
  const drawMix = () => {
    const n = unassignedCount();
    const show = groupsOn() && realPick().length > 0 && pickNow().includes('unassigned') && n > 0;
    mixLine.hidden = !show;
    if (show) put(mixLine, `Also showing ${n.toLocaleString('en-US')} channel${n === 1 ? '' : 's'} with no group · `, h('a', { href: '/channels?group=unassigned', 'data-link': true }, 'Sort them'));
  };
  if (picker) { view.append(picker, mixLine); drawMix(); }
  const body = h('div', {}, skeletonGrid());
  view.append(body);
  const onPick = () => { picker?.redraw(); drawMix(); paint(); drawPill(); tryAuto(); window.scrollTo({ top: 0 }); };
  const onChanged = e => { drawMix(); if (e.detail?.undo) paint(); };
  // After the group list closes, cards of a channel that no longer belongs here leave.
  const onClosed = e => { const id = e.detail?.channel; if (id && !channelShown(id)) body.querySelectorAll(`.card[data-feed][data-channel="${CSS.escape(id)}"]`).forEach(el => el.remove()); };
  const onList = () => { picker?.redraw(); drawMix(); };
  // Another tab changed subscriptions or groups: drop videos of channels no longer followed and
  // redraw the group row; new channels' videos arrive through the waiting button as usual.
  const onSynced = e => {
    items = items.filter(v => subscribed(v.channelId));
    if (pending) pending = pending.filter(v => subscribed(v.channelId));
    picker?.redraw(); drawMix(); paint(); drawPill();
    // A channel followed again keeps its videos on the VM (30 days), so nothing counts as newly
    // found: ask for the current list, and anything not shown yet goes to the waiting button.
    if (e.detail?.what?.includes('subs')) fetchNew();
  };
  document.addEventListener('tabs-synced', onSynced);
  onLeave(() => document.removeEventListener('tabs-synced', onSynced));
  document.addEventListener('groups-pick', onPick);
  document.addEventListener('groups-list', onList);
  document.addEventListener('groups-changed', onChanged);
  document.addEventListener('groups-menu-closed', onClosed);
  onLeave(() => { picker?.stop(); document.removeEventListener('groups-list', onList); document.removeEventListener('groups-pick', onPick); document.removeEventListener('groups-changed', onChanged); document.removeEventListener('groups-menu-closed', onClosed); });

  let items = [];
  let pending = null;   // the newer feed, waiting for the button or for a quiet moment
  let pendingSince = 0; // when videos first started waiting (the 3 minutes count from here)
  let seenNewAt = 0;    // the VM's "new video found" time the shown list already covers
  async function draw() {
    const r = await api('/feed');
    if (!alive()) return;
    S.feed = r.status;
    showStatus(r.status);
    items = r.items;
    seenNewAt = r.status.newAt || 0;
    pending = null; pendingSince = 0;
    paint();
    drawPill();
  }
  function paint(fresh) {
    const r = { items: sorted(items.filter(v => channelShown(v.channelId))), status: S.feed };
    if (groupsOn() && nothingPicked()) {
      body.replaceChildren(h('div', { class: 'empty' },
        h('h2', {}, 'No groups are picked'),
        h('p', {}, 'Tick a group above to see its videos, or show the videos from every group.'),
        h('button', { class: 'btn', onclick: () => savePick([]) }, 'Show all')));
    } else if (!r.items.length && items.length && groupsOn() && !showingAll()) {
      const shown = rowOrder().filter(keyOn), real = shown.filter(x => x !== 'unassigned');
      const names = shown.map(keyLabel);
      body.replaceChildren(h('div', { class: 'empty' },
        h('h2', {}, names.length <= 3 ? `Nothing to show in ${names.join(', ')}` : 'Nothing to show in the groups you picked'),
        h('p', {}, real.length && !S.subs.some(s => groupsOf(s.id).some(g => real.includes(g)))
          ? `There are no channels in ${real.length === 1 ? 'this group' : 'these groups'} yet. You can add some with the tag under any video or on the Channels page.`
          : 'These channels have no new videos right now.'),
        h('button', { class: 'btn', onclick: () => savePick([]) }, 'Show all')));
    } else if (!r.items.length) {
      body.replaceChildren(h('div', { class: 'empty' },
        h('h2', {}, S.subs.length ? (r.status.lastUpdated ? 'You’re all caught up' : 'Getting your videos…') : 'No subscriptions yet'),
        h('p', {}, S.subs.length ? (r.status.lastUpdated ? 'There are no new videos from your channels. Watched videos are hidden, which you can change in Settings.' : 'Your channels are being checked now. Their videos will appear here as they come in.') : 'Find a channel with the search box, then press Subscribe.')));
    } else {
      body.replaceChildren(videoGrid(r.items, { feed: true }));
      if (fresh?.size) body.querySelectorAll('.card[data-id]').forEach(el => { if (fresh.has(el.dataset.id)) el.classList.add('fresh'); });
    }
  }

  // Videos in the newer feed that the page doesn't show yet (in the groups picked now).
  const newOnes = () => {
    if (!pending) return [];
    const have = new Set(items.map(v => v.id));
    return pending.filter(v => !have.has(v.id) && channelShown(v.channelId));
  };
  function drawPill() {
    const n = newOnes().length;
    if (!n) pendingSince = 0;
    else if (!pendingSince) pendingSince = Date.now();
    waitBtn.classList.toggle('has-new', n > 0);
    if (!countdown) put(waitText, ...waitLabel(n));
    waitBtn.setAttribute('aria-label', n ? `${n} new video${n === 1 ? '' : 's'} waiting. Add them to the top of the list.` : 'No new videos waiting');
    waitBtn.title = n ? (S.settings.subsAutoRefresh ? 'Click to add them now. Otherwise they are added automatically in a few minutes.' : 'Click to add them to the top of the list.') : 'Your VM checks your channels in the background, and new videos are counted here.';
  }
  function showNew(clicked) {
    if (!pending || (clicked && countdown?.committed)) return;
    if (clicked) stopCountdown();
    const fresh = new Set(newOnes().map(v => v.id));
    items = pending; pending = null; pendingSince = 0;
    closeMenu(); stopPreview();
    paint(fresh); drawPill();
    if (clicked) window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  // A click with nothing waiting asks the VM once more (never YouTube) and adds anything it has;
  // otherwise nothing happens. Harmless however often it's clicked.
  async function clickWait() {
    if (countdown) return;
    if (newOnes().length) { showNew(true); return; }
    const st = await api('/feed/status').catch(() => null);
    if (!st || !alive()) return;
    S.feed = st; showStatus(st);
    if ((st.newAt || 0) > seenNewAt) { await fetchNew(); showNew(true); }
  }

  // Asks the VM for the newer feed when its "new video found" time moved past ours.
  async function fetchNew() {
    const r = await api('/feed').catch(() => null);
    if (!r || !alive()) return;
    S.feed = r.status;
    seenNewAt = r.status.newAt || 0;
    // Kept even when none of them are in the groups picked now: picking another group shows them.
    pending = r.items;
    drawPill();
    if (S.settings.subsAutoRefresh) tryAuto();
  }

  // Once a minute, while this tab is showing, a small status request.
  let watchTimer = null;
  function watch() {
    clearTimeout(watchTimer);
    watchTimer = setTimeout(async () => {
      if (!alive()) return;
      if (!document.hidden) {
        const st = await api('/feed/status').catch(() => null);
        if (!alive()) return;
        if (st) { S.feed = st; showStatus(st); }
        if (st && (st.newAt || 0) > seenNewAt) await fetchNew();
      }
      watch();
    }, S.feed?.running ? 5000 : 60000);
  }
  const onVisible = () => { if (!document.hidden && alive()) { clearTimeout(watchTimer); watchTimer = setTimeout(watch, 1000); } };
  document.addEventListener('visibilitychange', onVisible);

  // Automatic mode first leaves the videos waiting for about 3 minutes, so people can choose the
  // moment themselves (owner, Nov 28), then adds them only at a safe moment, so the grid doesn't
  // move just as someone clicks (owner, Nov 27): 2 still seconds, then the button turns red and
  // counts 3, 2, 1 in place of its icon (and can't be clicked meanwhile). Still means no mouse movement,
  // click, scroll or key press; also the list near the top and sorted by Latest, no menu open,
  // no hover preview playing and no Refresh running. Any of those during the countdown cancels
  // it, except in its last quarter second: then it is committed, and clicks on the videos are
  // ignored from that moment until a quarter second after they move. Until then the button shows
  // the count, and a click on it adds them at once.
  const WAIT_MS = 3 * 60 * 1000, STILL_MS = 2000, COUNT_FROM = 3, COMMIT_MS = 250, BLOCK_AFTER_MS = 250;
  let lastActive = Date.now();
  let countdown = null;   // { timers, committed }
  let blockUntil = 0;     // clicks on the videos are ignored until then
  const active = () => {
    lastActive = Date.now();
    if (countdown && !countdown.committed) { stopCountdown(); tryAuto(); }
  };
  const ACTIVITY = ['mousemove', 'pointerdown', 'wheel', 'scroll', 'keydown', 'touchstart'];
  for (const ev of ACTIVITY) window.addEventListener(ev, active, { passive: true, capture: true });
  const swallow = e => {
    if (Date.now() < blockUntil && body.contains(e.target)) { e.preventDefault(); e.stopPropagation(); }
  };
  for (const ev of ['click', 'auxclick', 'contextmenu']) window.addEventListener(ev, swallow, true);
  function stopCountdown() {
    if (!countdown) return;
    countdown.timers.forEach(clearTimeout);
    countdown = null;
    waitBtn.classList.remove('counting');
    waitBtn.removeAttribute('aria-disabled');
    waitIcon.replaceChildren(icon('refresh'));
    drawPill();
  }
  function startCountdown() {
    const n = h('span', { class: 'count-n', 'aria-hidden': 'true' });
    waitBtn.classList.add('counting');
    waitBtn.setAttribute('aria-disabled', 'true');
    waitBtn.title = 'New videos are about to be added. Move the mouse to wait.';
    waitIcon.replaceChildren(n);
    const timers = [];
    countdown = { timers, committed: false };
    for (let i = 0; i < COUNT_FROM; i++) timers.push(setTimeout(() => { n.textContent = String(COUNT_FROM - i); }, i * 1000));
    const end = COUNT_FROM * 1000;
    timers.push(setTimeout(() => { countdown.committed = true; blockUntil = Infinity; }, end - COMMIT_MS));
    timers.push(setTimeout(() => {
      stopCountdown();
      if (alive()) showNew(false);
      blockUntil = Date.now() + BLOCK_AFTER_MS;
    }, end));
  }
  let autoTimer = null;
  function tryAuto() {
    clearTimeout(autoTimer);
    if (countdown) return;
    if (!alive() || !newOnes().length || !S.settings.subsAutoRefresh) return;
    const stillFor = Date.now() - lastActive;
    const waited = Date.now() - (pendingSince || Date.now());
    if (waited < WAIT_MS) { autoTimer = setTimeout(tryAuto, WAIT_MS - waited + 50); return; }
    const ready = window.scrollY < 300 && (S.settings.subsSort || 'latest') === 'latest' && !openMenu && !pv.card;
    if (ready && stillFor >= STILL_MS) startCountdown();
    else autoTimer = setTimeout(tryAuto, ready ? STILL_MS - stillFor + 50 : 1000);
  }
  onLeave(() => {
    clearTimeout(watchTimer); clearTimeout(autoTimer); stopCountdown(); blockUntil = 0;
    document.removeEventListener('visibilitychange', onVisible);
    for (const ev of ACTIVITY) window.removeEventListener(ev, active, { capture: true });
    for (const ev of ['click', 'auxclick', 'contextmenu']) window.removeEventListener(ev, swallow, true);
  });

  // No "Updated … ago" line (owner, Nov 25: clutter). Only a quiet line while Settings →
  // "Force check all channels now" runs; new videos come in through the button as they are found.
  function showStatus(st) {
    status.hidden = !st.running;
    if (st.running) status.textContent = `Your VM is checking all your channels now: ${st.done.toLocaleString('en-US')} of ${st.total.toLocaleString('en-US')} done. New videos are counted on the button as they come in.`;
  }

  await draw();
  if (S.feed.running) { clearTimeout(watchTimer); watchTimer = setTimeout(watch, 0); }
  else watch();
}

// ---------------- Home ----------------
// Home (owner, Nov 30, 2026): each site's picks, with a row of site pills like the groups row on
// Subscriptions. A pill's box adds or takes away that site; its name shows only that site. One site
// always stays ticked. The row shows only when more than one site is on. Picks are mixed by taking
// turns, since suggestions have no order worth sorting by.
const HOME_SITES = [
  { key: 'youtube', label: 'YouTube', on: () => true, load: force => api(`/home${force ? '?force=1' : ''}`) },
  ...OTHER_SITES.map(key => ({ key, label: SITE_LABEL[key], on: () => siteOn(key), load: force => api(`/site/picks/${key}${force ? '?force=1' : ''}`) })),
];
async function viewHome(view, alive) {
  const resetBtn = h('button', { class: 'btn', onclick: () => confirmBox.hidden = false }, icon('sparkle'), 'Start fresh');
  const refreshBtn = h('button', { class: 'btn', onclick: () => load(true) }, icon('refresh'), 'Refresh');
  const confirmBox = h('div', { class: 'confirm', hidden: true },
    h('span', {}, 'Start fresh? YouTube will forget what this app has watched, and Home will stay empty until you watch a video.'),
    h('button', { class: 'btn primary', onclick: async () => { confirmBox.hidden = true; await api('/home/reset', {}); toast('Home will start fresh.'); load(true); } }, 'Start fresh'),
    h('button', { class: 'btn quiet', onclick: () => confirmBox.hidden = true }, 'Cancel'));
  // Site buttons on the title row (owner, Dec 1, 2026); Home remembers its own choice.
  const sites = HOME_SITES.filter(s => s.on());
  const siteBtns = siteButtons(() => sites.map(s => s.key), 'homeSkip', () => load(false));
  const picked = () => siteBtns.picked().map(k => sites.find(s => s.key === k));
  const note = h('p', { class: 'meta', hidden: true });
  const body = h('div', {}, skeletonGrid());
  view.append(pageHeadSites('home', 'Home', siteBtns.row, refreshBtn, resetBtn), confirmBox, note, body);

  let loadToken = 0;
  async function load(force) {
    const token = ++loadToken;
    body.replaceChildren(skeletonGrid());
    const want = picked();
    const got = await Promise.all(want.map(s => s.load(force).then(r => ({ s, items: r.items || [] }), err => ({ s, err }))));
    if (!alive() || token !== loadToken) return;
    const failed = got.filter(g => g.err);
    // One site failing loses only its part; all of them failing shows the error with Try again.
    if (failed.length === got.length) { body.replaceChildren(errorBox(failed[0].err, () => load(true))); note.hidden = true; return; }
    note.hidden = !failed.length;
    note.textContent = failed.length ? `${failed.map(g => g.s.label).join(' and ')} could not be reached just now, so only the others are shown. Refresh tries again.` : '';
    const lists = got.filter(g => !g.err).map(g => g.items);
    const items = [], seen = new Set();
    for (let i = 0; lists.some(l => i < l.length); i++) for (const l of lists) { const v = l[i]; if (v && !seen.has(v.id)) { seen.add(v.id); items.push(v); } }
    if (!items.length) {
      body.replaceChildren(h('div', { class: 'empty' }, h('h2', {}, 'Nothing here yet'),
        h('p', {}, want.some(s => s.key === 'youtube')
          ? 'Once you watch a video, YouTube starts suggesting more like it here, just as youtube.com does after you clear its data.'
          : 'These sites have no picks to show right now. Refresh tries again.')));
      return;
    }
    body.replaceChildren(videoGrid(items));
  }
  await load(false);
}

// ---------------- Explore ----------------
// YouTube's topic pages: the same for everyone in the chosen region, nothing personal.
const EXPLORE_TABS = [['news', 'News'], ['sports', 'Sports'], ['live', 'Live'], ['music', 'Music']];
async function viewExplore(view, alive, topic) {
  if (!EXPLORE_TABS.some(([k]) => k === topic)) topic = 'news';
  const refreshBtn = h('button', { class: 'btn', onclick: () => load(true) }, icon('refresh'), 'Refresh');
  view.append(pageHeadSites('compass', 'Explore', exploreSiteRow(), refreshBtn));
  const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Explore topics' },
    EXPLORE_TABS.map(([k, label]) => h('button', { role: 'tab', 'aria-selected': String(k === topic), onclick: () => { if (k !== topic) go(`/explore?t=${k}`, { replace: true }); } }, label)));
  const note = h('p', { class: 'meta explore-note' }, 'These are YouTube’s picks for everyone in your region. They are not based on what you watch.');
  const body = h('div', {}, skeletonGrid());
  view.append(tabs, note, body);
  async function load(force) {
    body.replaceChildren(skeletonGrid());
    let r;
    try { r = await api(`/explore/${topic}${force ? '?force=1' : ''}`); } catch (err) { if (alive()) body.replaceChildren(errorBox(err, () => load(true))); return; }
    if (!alive()) return;
    if (!r.sections.length) {
      body.replaceChildren(h('div', { class: 'empty' }, h('h2', {}, 'Nothing here right now'),
        h('p', {}, 'YouTube returned nothing for this topic, or your filters (blocked channels, blocked words and Shorts) hid all of it. Try Refresh again in a while.')));
      return;
    }
    body.replaceChildren(...r.sections.map(s => h('section', { class: 'explore-section' },
      s.title ? h('h2', {}, s.title) : null,
      s.videos.length ? videoGrid(s.videos) : null,
      s.playlists.length ? h('div', { class: 'grid' }, s.playlists.map(playlistTile)) : null)));
  }
  await load(false);
}

// ---------------- Watch ----------------
let ytApi = null;
function loadYouTubeApi() {
  if (ytApi) return ytApi;
  ytApi = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytApi = null; reject(new Error('The YouTube player could not be loaded. A browser extension may be blocking www.youtube.com/iframe_api.')); };
    document.head.append(s);
  });
  return ytApi;
}

// ----- fallback player (yt-dlp on the VM) -----
// hls.js joins the picture and sound pieces the VM passes through (server/ytdlp.js). It is
// loaded only when a video needs it. Returns the same few calls the page uses on YouTube's player.
let hlsLib = null;
function loadHls() {
  if (hlsLib) return hlsLib;
  hlsLib = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/assets/vendor/hls.min.js';
    s.onload = () => window.Hls ? resolve(window.Hls) : reject(new Error('The player library did not load.'));
    s.onerror = () => { hlsLib = null; reject(new Error('The player library could not be loaded from your VM.')); };
    document.head.append(s);
  });
  return hlsLib;
}

async function ytdlpPlayer(box, id, { start = 0, autoplay = false, alive, playing, paused, ended }) {
  const info = await api(`/stream/${id}`);   // a plain message if yt-dlp cannot find it
  const Hls = await loadHls();
  if (!alive()) throw new Error('');
  const video = h('video', { controls: true, playsinline: true, preload: 'auto' });
  const hls = new Hls({
    enableWorker: false,          // the page's security rules allow no extra scripts
    startPosition: start > 0 ? start : -1,
    capLevelToPlayerSize: true,   // no 1080p into a small player; full screen picks it up
    maxBufferLength: 30,          // about half a minute ahead, all in the browser's memory
    backBufferLength: 30,
  });
  return new Promise((resolve, reject) => {
    let ready = false;
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (S.settings.dataSaver) hls.autoLevelCapping = Math.max(0, hls.levels.findLastIndex(l => (l.height || 0) <= 480));
      ready = true;
      box.replaceChildren(video);
      if (autoplay) video.play().catch(() => { /* the browser blocks sound until a click: the play button is there */ });
      resolve({
        getCurrentTime: () => video.currentTime,
        getDuration: () => video.duration || info.duration || 0,
        destroy: () => { hls.destroy(); video.removeAttribute('src'); video.load(); },
        video,
      });
    });
    hls.on(Hls.Events.ERROR, (e, d) => {
      if (!d.fatal) return;
      if (!ready) { hls.destroy(); reject(new Error(d.response?.code === 403 ? 'YouTube refused the video pieces.' : 'The video could not be loaded.')); return; }
      // Mid-video: one try to pick up again, as players do after a network hiccup.
      if (d.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
      else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
    });
    video.addEventListener('playing', playing);
    video.addEventListener('pause', () => { if (!video.ended) paused(); });
    video.addEventListener('ended', ended);
    hls.loadSource(info.src);
    hls.attachMedia(video);
  });
}

async function viewWatch(view, alive, id, startAt, listId = '') {
  // Data saver keeps the player small (YouTube's Auto quality then tends to pick less),
  // without changing the saved Theater setting; the button still works for this video.
  let theaterNow = S.settings.dataSaver ? false : null;
  const theater = () => theaterNow ?? S.settings.theater;
  const layout = h('div', { class: `watch${theater() ? ' theater' : ''}` });
  const playerBox = h('div', { class: 'player' }, h('div', { id: 'yt-player' }));
  const info = h('div', { class: 'info' }, h('div', { class: 'skel', style: null }));
  const side = h('aside', { class: 'side', 'aria-label': 'Up next' });

  // Title line right under the player, as wide as the player (all the way
  // across in theater mode), with the theater and full-screen buttons at the right
  // (outside YouTube's frame: its embed rules don't allow covering the player).
  const theaterBtn = h('button', { class: 'icon-btn' });
  const fsBtn = h('button', { class: 'icon-btn' });
  const drawTheater = () => {
    const on = theater();
    theaterBtn.replaceChildren(icon(on ? 'normal' : 'theater'));
    theaterBtn.title = on ? 'Default view (t)' : 'Theater mode (t)';
    theaterBtn.setAttribute('aria-label', on ? 'Default view' : 'Theater mode');
  };
  const toggleTheater = () => {
    if (theaterNow !== null) theaterNow = !theaterNow;
    else saveSetting({ theater: !theater() });
    layout.classList.toggle('theater', theater());
    drawTheater();
  };
  const drawFs = () => {
    const on = document.fullscreenElement === playerBox;
    fsBtn.replaceChildren(icon(on ? 'fullscreenExit' : 'fullscreen'));
    fsBtn.title = on ? 'Exit full screen (f)' : 'Full screen (f)';
    fsBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
  };
  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else playerBox.requestFullscreen?.().catch(() => {});
  };
  const titleH = h('h1', {});
  const titleRow = h('div', { class: 'title-row' }, titleH, h('div', { class: 'player-tools' }, theaterBtn, fsBtn));
  theaterBtn.addEventListener('click', toggleTheater);
  fsBtn.addEventListener('click', toggleFs);
  drawTheater(); drawFs();
  document.addEventListener('fullscreenchange', drawFs);
  // t / f like youtube.com, when the page (not the player or a text box) has focus.
  const onKey = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === 't') { e.preventDefault(); toggleTheater(); }
    else if (e.key === 'f') { e.preventDefault(); toggleFs(); }
  };
  document.addEventListener('keydown', onKey);
  onLeave(() => {
    document.removeEventListener('fullscreenchange', drawFs);
    document.removeEventListener('keydown', onKey);
    if (document.fullscreenElement === playerBox) document.exitFullscreen().catch(() => {});
  });

  layout.append(h('div', { class: 'player-wrap' }, playerBox, titleRow), info, side);
  view.append(layout);
  info.firstChild.className = 'skel'; info.firstChild.style.height = '120px';

  let w;
  try { w = await api(`/watch/${id}`); } catch (err) {
    // A wrong link or a removed video: say so plainly, with a way back and a way to check on YouTube.
    if (!alive()) return;
    view.replaceChildren(h('div', { class: 'empty' }, h('h2', {}, 'This video could not be loaded'),
      h('p', {}, 'It may have been removed or made private, or the link may be wrong. If YouTube is having trouble, trying again in a moment can help.'),
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn', onclick: () => history.back() }, icon('back'), 'Back'),
        h('button', { class: 'btn', onclick: route }, icon('refresh'), 'Try again'),
        h('a', { class: 'btn', href: `https://www.youtube.com/watch?v=${id}`, target: '_blank', rel: 'noopener' }, icon('external'), 'Open on YouTube'))));
    return;
  }
  if (!alive()) return;
  document.title = `${title(w.title)} · YT`;
  titleH.textContent = title(w.title);

  // ----- player -----
  const resumeAt = startAt || (S.settings.resume && w.progress > 5 && (!w.lengthSeconds || w.progress < w.lengthSeconds - 15) ? Math.floor(w.progress) : 0);
  let player = null, saveTimer = null, lastSent = -1, started = false;
  const send = (finished = false, beacon = false) => {
    if (!player?.getCurrentTime) return;
    const t = Math.floor(player.getCurrentTime() || 0);
    if (!finished && Math.abs(t - lastSent) < 3) return;
    lastSent = t;
    const body = { id, t, finished, title: w.title, channelId: w.channelId, channelName: w.channelName, lengthSeconds: w.lengthSeconds || Math.floor(player.getDuration?.() || 0) };
    if (beacon) navigator.sendBeacon('/api/progress', new Blob([JSON.stringify(body)], { type: 'application/json' }));
    else api('/progress', body).catch(() => {});
  };
  const fallback = msg => playerBox.replaceChildren(h('div', { class: 'fallback' }, h('p', {}, msg),
    h('div', {}, h('a', { class: 'btn primary', href: `https://www.youtube.com/watch?v=${id}${resumeAt ? `&t=${resumeAt}s` : ''}`, target: '_blank', rel: 'noopener' }, icon('external'), 'Watch on YouTube'))));

  // What happens when the video plays, pauses or ends; the same for YouTube's player and the
  // fallback player.
  const playing = () => {
    if (!started) { started = true; send(false); }
    clearInterval(saveTimer); saveTimer = setInterval(() => send(false), 10000);
  };
  const paused = () => { clearInterval(saveTimer); send(false); };
  const ended = () => {
    clearInterval(saveTimer); send(true);
    if (S.settings.dataSaver) return;
    if (listId === QUICK) { quickAdvance(id); return; }
    if (listId) { playlistNext(listId, id).then(n => { if (n && alive()) go(`/watch?v=${n.id}&list=${encodeURIComponent(listId)}`); }); return; }
    if (S.settings.autoplayNext && nextUp) go(`/watch?v=${nextUp.id}`);
  };
  const autoplay = !!(S.settings.autoplay || listId === QUICK);
  // The uploader does not allow YouTube's player outside youtube.com: play it through yt-dlp
  // on the VM instead (owner, Dec 4, 2026). If that fails too, the Watch on YouTube button.
  const useFallback = async why => {
    try { player?.destroy(); } catch { /* gone */ }
    player = null;
    // Two lines that explain the few seconds' wait (owner, Dec 4): why, then what happens now.
    playerBox.replaceChildren(h('div', { class: 'fallback' }, h('p', { class: 'why' }, why),
      h('p', { class: 'how' }, 'Falling back to yt-dlp on your VM to stream it\u2026')));
    try {
      const p = await ytdlpPlayer(playerBox, id, { start: resumeAt, autoplay, alive, playing, paused, ended });
      if (!alive()) { p.destroy(); return; }   // left the page while it loaded: no sound from nowhere
      player = p;
      titleRow.querySelector('.player-tools').prepend(h('span', { class: 'via-ytdlp', title: `${why} It is streaming through yt-dlp on your VM instead.` }, 'yt-dlp'));
    } catch (err) {
      if (!alive()) return;
      fallback(`${why} The fallback player could not play it either. ${err.message}`);
    }
  };

  if (w.upcoming) fallback('This video has not premiered yet.');
  // Not marked watched, so it shows normally once the channel opens it to everyone.
  else if (w.membersOnly) fallback('This video is for channel members only right now. Many channels open such videos to everyone after a day or so, and it will show up then.');
  else {
    try {
      const YT = await loadYouTubeApi();
      if (!alive()) return;
      player = new YT.Player('yt-player', {
        videoId: id,
        host: 'https://www.youtube.com',
        playerVars: { autoplay: autoplay ? 1 : 0, start: resumeAt, rel: 0, playsinline: 1, origin: location.origin, enablejsapi: 1 },
        events: {
          onStateChange: e => {
            if (e.data === YT.PlayerState.PLAYING) playing();
            else if (e.data === YT.PlayerState.PAUSED) paused();
            else if (e.data === YT.PlayerState.ENDED) ended();
          },
          onError: e => {
            const why = { 2: 'YouTube says this video link is not valid.', 5: 'This video cannot play in this player.', 100: 'This video was removed or made private.',
              101: 'The uploader does not allow YouTube\u2019s embedded player for this video.', 150: 'The uploader does not allow YouTube\u2019s embedded player for this video.',
              152: 'YouTube refused to play this video here.', 153: 'YouTube refused to play this video here.' }[e.data] || 'This video could not play here.';
            if ([101, 150, 152, 153].includes(e.data)) useFallback(why);
            else fallback(why);
          },
        },
      });
      // Mark it watched the moment it opens (like FreeTube), even before playing.
      api('/progress', { id, t: resumeAt, title: w.title, channelId: w.channelId, channelName: w.channelName, lengthSeconds: w.lengthSeconds }).catch(() => {});
    } catch (err) { fallback(err.message); }
  }
  const onHide = () => { if (document.visibilityState === 'hidden') send(false, true); };
  document.addEventListener('visibilitychange', onHide);
  const onUnload = () => send(false, true);
  window.addEventListener('pagehide', onUnload);
  onLeave(() => {
    send(false); clearInterval(saveTimer);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onUnload);
    try { player?.destroy(); } catch { /* gone */ }
  });

  // ----- info -----
  const chan = { id: w.channelId, name: w.channelName, avatar: w.avatar, subscribers: w.subscribers };
  const subBtn = h('button', { class: 'btn', onclick: () => toggleSubscribe(chan, subBtn) });
  subBtn.dataset.keep = 'fixed-w';
  setSubBtn(subBtn, chan);
  lockSubWidth(subBtn, chan);
  const saveBtn = h('button', { class: 'btn fixed-w', onclick: () => toggleSave(w) });
  lockWidth(saveBtn, [() => saveBtn.replaceChildren(icon('bookmarkFill'), 'Saved'), () => saveBtn.replaceChildren(icon('bookmark'), 'Save')]);
  const drawSave = () => { saveBtn.replaceChildren(icon(S.saved.has(id) ? 'bookmarkFill' : 'bookmark'), S.saved.has(id) ? 'Saved' : 'Save'); };
  drawSave();
  const onSaved = e => { if (e.detail === id) drawSave(); };
  document.addEventListener('saved-changed', onSaved);
  onLeave(() => document.removeEventListener('saved-changed', onSaved));
  const moreBtn = h('button', { class: 'icon-btn', 'aria-label': 'More actions' }, icon('more'));
  moreBtn.addEventListener('click', e => { e.stopPropagation(); if (openMenu?.btn === moreBtn) { closeMenu(); return; } const r = moreBtn.getBoundingClientRect(); showMenu(videoMenu({ ...w, watched: true }, null), { x: r.right - 240, y: r.bottom + 4 }, moreBtn); });

  const stats = [];
  if (S.settings.showViews && w.views) stats.push(w.views);
  if (w.published) stats.push(`Published ${w.published}`);
  if (S.settings.showLikes && w.likes != null) stats.push(`${w.likes.toLocaleString('en-US')} likes`);

  // With groups on, the channel's groups right after Subscribed, so it can be sorted while the
  // video plays (owner, Nov 26). Shown whenever groups are on, even if tags on cards are off.
  const tag = groupsOn() ? groupTag(w.channelId, w.channelName) : null;
  if (tag) { tag.classList.add('big'); tag.classList.toggle('keep-space', !subscribed(w.channelId)); }   // its place is kept, so nothing moves when it appears
  // Subscribe or Unsubscribe from anywhere (the button, the ⋮ menu) updates both.
  const onSubs = e => { if (e.detail !== w.channelId) return; setSubBtn(subBtn, chan); if (tag) { tag.classList.toggle('keep-space', !subscribed(w.channelId)); fillTag(tag); if (!subscribed(w.channelId) && openMenu?.btn === tag) closeMenu(); } };
  document.addEventListener('subs-changed', onSubs);
  onLeave(() => document.removeEventListener('subs-changed', onSubs));
  // The group button left of Subscribe, the row lined up on the right (owner, Nov 28): it appears
  // after subscribing without moving anything. Block beside Subscribe, Save beside YouTube (owner, Dec 3).
  const actions = [tag, subBtn, w.channelId ? blockButton(chan, true) : null, saveBtn].filter(Boolean);
  // No Copy link button (owner, Dec 3): right-click the site button to copy its link.
  if (S.settings.showShareActions) actions.push(
    h('a', { class: 'btn', href: `https://www.youtube.com/watch?v=${id}`, target: '_blank', rel: 'noopener' }, icon('external'), 'YouTube'));
  actions.push(moreBtn);

  const parts = [
    stats.length ? h('div', { class: 'stats' }, stats.join(' • ')) : null,
    h('div', { class: 'owner-row' },
      h('a', { class: 'owner', href: `/channel/${w.channelId}`, 'data-link': true }, img(w.avatar), h('div', {}, h('div', { class: 'n' }, w.channelName), S.settings.showSubscribers && w.subscribers ? h('div', { class: 'c' }, w.subscribers) : null)),
      h('div', { class: 'actions' }, actions)),
  ];
  if (S.settings.showDescription && w.description?.length) {
    const d = richText(w.description);
    const box = h('div', { class: 'desc clamped' }, d);
    const tog = h('button', { class: 'toggle' }, 'Show more');
    tog.addEventListener('click', () => { const c = box.classList.toggle('clamped'); tog.textContent = c ? 'Show more' : 'Show less'; });
    parts.push(h('div', {}, box, tog));
  }
  info.replaceChildren(...parts.filter(Boolean));
  if (S.settings.showComments) info.append(comments(id));

  // ----- Up Next -----
  const nextUp = (w.related || []).find(v => !v.watched) || null;
  // Live chat: YouTube's own chat window (read-only unless signed in to YouTube in this browser).
  if (S.settings.showLiveChat && w.live) {
    const dark = document.documentElement.getAttribute('data-theme') !== 'light';
    side.append(h('h2', {}, 'Live chat'), h('iframe', { class: 'live-chat', title: 'Live chat', loading: 'lazy',
      src: `https://www.youtube.com/live_chat?v=${encodeURIComponent(id)}&embed_domain=${encodeURIComponent(location.hostname)}${dark ? '&dark_theme=1' : ''}` }));
  }
  // Playing from a playlist: its list comes first, with this video marked.
  if (listId === QUICK) quickPanel(side, id, alive);
  else if (listId) {
    side.hidden = false;
    const box = h('div', { class: 'pl-panel' }, h('div', { class: 'skel', style: null }));
    side.prepend(box);
    loadPlaylist(listId).then(pl => {
      if (!alive()) return;
      const at = pl.videos.findIndex(v => v.id === id);
      const grid = videoGrid(pl.videos, { compact: true, batch: 300, list: listId });
      box.replaceChildren(h('h2', {}, h('a', { href: `/playlist?list=${encodeURIComponent(listId)}`, 'data-link': true }, pl.title || 'Playlist'),
        h('span', { class: 'meta' }, ` · ${at >= 0 ? `${at + 1} / ` : ''}${pl.count || pl.videos.length}`)), h('div', { class: 'pl-scroll' }, grid));
      const cur = grid.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
      if (cur) { cur.classList.add('current'); requestAnimationFrame(() => { const sc = box.querySelector('.pl-scroll'); sc.scrollTop = cur.offsetTop - sc.offsetTop - 8; }); }
    }).catch(() => box.replaceChildren(h('p', { class: 'meta' }, 'This playlist could not be loaded. The video still plays.')));
  }
  if (S.settings.showUpNext && w.related?.length) {
    side.append(h('h2', {}, 'Up Next'), videoGrid(w.related, { compact: true, batch: 40 }));
  }
  if (!side.children.length) side.hidden = true;
}

// ---------------- Watch page for Rumble, Odysee and BitChute (owner, Nov 30, 2026) ----------------
// The site's own embedded player, the title, the channel and the same buttons as a YouTube video.
// Those players can't tell the page how far they got, so there is no resume and no progress bar:
// opening the video marks it watched. Comments stay on the site (it doesn't let the app read them).
async function viewWatchSite(view, alive, id, listId = '') {
  const label = SITE_LABEL[siteOf(id)];
  let theaterNow = S.settings.dataSaver ? false : null;
  const theater = () => theaterNow ?? S.settings.theater;
  const layout = h('div', { class: `watch${theater() ? ' theater' : ''}` });
  const playerBox = h('div', { class: 'player' });
  const info = h('div', { class: 'info' }, h('div', { class: 'skel', style: null }));
  const side = h('aside', { class: 'side', 'aria-label': 'Up next' });
  const theaterBtn = h('button', { class: 'icon-btn' });
  const fsBtn = h('button', { class: 'icon-btn' });
  const drawTheater = () => {
    const on = theater();
    theaterBtn.replaceChildren(icon(on ? 'normal' : 'theater'));
    theaterBtn.title = on ? 'Default view (t)' : 'Theater mode (t)';
    theaterBtn.setAttribute('aria-label', on ? 'Default view' : 'Theater mode');
  };
  const toggleTheater = () => {
    if (theaterNow !== null) theaterNow = !theaterNow;
    else saveSetting({ theater: !theater() });
    layout.classList.toggle('theater', theater());
    drawTheater();
  };
  const drawFs = () => {
    const on = document.fullscreenElement === playerBox;
    fsBtn.replaceChildren(icon(on ? 'fullscreenExit' : 'fullscreen'));
    fsBtn.title = on ? 'Exit full screen (f)' : 'Full screen (f)';
    fsBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
  };
  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else playerBox.requestFullscreen?.().catch(() => {});
  };
  const titleH = h('h1', {});
  theaterBtn.addEventListener('click', toggleTheater);
  fsBtn.addEventListener('click', toggleFs);
  drawTheater(); drawFs();
  document.addEventListener('fullscreenchange', drawFs);
  const onKey = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === 't') { e.preventDefault(); toggleTheater(); }
    else if (e.key === 'f') { e.preventDefault(); toggleFs(); }
  };
  document.addEventListener('keydown', onKey);
  onLeave(() => {
    document.removeEventListener('fullscreenchange', drawFs);
    document.removeEventListener('keydown', onKey);
    if (document.fullscreenElement === playerBox) document.exitFullscreen().catch(() => {});
  });
  layout.append(h('div', { class: 'player-wrap' }, playerBox, h('div', { class: 'title-row' }, titleH, h('div', { class: 'player-tools' }, theaterBtn, fsBtn))), info, side);
  view.append(layout);
  info.firstChild.style.height = '120px';

  let w;
  try { w = await api(`/site/watch?id=${encodeURIComponent(id)}`); } catch (err) {
    if (!alive()) return;
    view.replaceChildren(h('div', { class: 'empty' }, h('h2', {}, `This ${label} video could not be loaded`),
      h('p', {}, err.message),
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn', onclick: () => history.back() }, icon('back'), 'Back'),
        h('button', { class: 'btn', onclick: route }, icon('refresh'), 'Try again'))));
    return;
  }
  if (!alive()) return;
  document.title = `${title(w.title)} · YT`;
  titleH.textContent = title(w.title);

  if (w.upcoming) playerBox.append(h('div', { class: 'fallback' }, h('p', {}, 'This stream has not started yet.'),
    w.url ? h('div', {}, h('a', { class: 'btn primary', href: w.url, target: '_blank', rel: 'noopener' }, icon('external'), `Watch on ${label}`)) : null));
  else {
    playerBox.append(h('iframe', { src: w.player, title: w.title,
      allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media', allowfullscreen: true }));
    // Marked watched the moment it opens, as YouTube videos are.
    api('/progress', { id, t: 0, title: w.title, channelId: w.channelId, channelName: w.channelName, lengthSeconds: w.lengthSeconds,
      thumb: w.thumb, url: w.url, embed: w.embed }).catch(() => {});
  }

  const chan = { id: w.channelId, name: w.channelName, avatar: w.avatar };
  const actions = [];
  const tag = w.channelId && groupsOn() ? groupTag(w.channelId, w.channelName) : null;
  if (tag) { tag.classList.add('big'); tag.classList.toggle('keep-space', !subscribed(w.channelId)); actions.push(tag); }
  if (w.channelId) {
    const subBtn = h('button', { class: 'btn', onclick: () => toggleSubscribe(chan, subBtn) });
    subBtn.dataset.keep = 'fixed-w';
    setSubBtn(subBtn, chan);
    lockSubWidth(subBtn, chan);
    const onSubs = e => { if (e.detail !== w.channelId) return; setSubBtn(subBtn, chan); if (tag) { tag.classList.toggle('keep-space', !subscribed(w.channelId)); fillTag(tag); } };
    document.addEventListener('subs-changed', onSubs);
    onLeave(() => document.removeEventListener('subs-changed', onSubs));
    actions.push(subBtn);
  }
  const saveBtn = h('button', { class: 'btn fixed-w', onclick: () => toggleSave(w) });
  lockWidth(saveBtn, [() => saveBtn.replaceChildren(icon('bookmarkFill'), 'Saved'), () => saveBtn.replaceChildren(icon('bookmark'), 'Save')]);
  const drawSave = () => { saveBtn.replaceChildren(icon(S.saved.has(id) ? 'bookmarkFill' : 'bookmark'), S.saved.has(id) ? 'Saved' : 'Save'); };
  drawSave();
  const onSaved = e => { if (e.detail === id) drawSave(); };
  document.addEventListener('saved-changed', onSaved);
  onLeave(() => document.removeEventListener('saved-changed', onSaved));
  // Block beside Subscribe, Save beside the site button (owner, Dec 3).
  if (w.channelId) actions.push(blockButton({ id: w.channelId, name: w.channelName, avatar: w.avatar }, true));
  actions.push(saveBtn);
  if (S.settings.showShareActions && w.url) actions.push(
    h('a', { class: 'btn', href: w.url, target: '_blank', rel: 'noopener' }, icon('external'), label));
  const moreBtn = h('button', { class: 'icon-btn', 'aria-label': 'More actions' }, icon('more'));
  moreBtn.addEventListener('click', e => { e.stopPropagation(); if (openMenu?.btn === moreBtn) { closeMenu(); return; } const r = moreBtn.getBoundingClientRect(); showMenu(videoMenu({ ...w, watched: true }, null), { x: r.right - 240, y: r.bottom + 4 }, moreBtn); });
  actions.push(moreBtn);

  const stats = [];
  if (S.settings.showViews && w.views) stats.push(views(w.views));
  if (w.published) stats.push(`Published ${new Date(w.published).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', ...zoneOpt() })}`);
  const owner = w.channelId
    ? chanLink(w.channelId, { class: 'owner' }, img(w.avatar), h('div', {}, h('div', { class: 'n' }, w.channelName, sourceMark(id))))
    : h('div', { class: 'owner' }, img(w.avatar), h('div', {}, h('div', { class: 'n' }, w.channelName, sourceMark(id))));
  const parts = [
    stats.length ? h('div', { class: 'stats' }, stats.join(' • ')) : null,
    h('div', { class: 'owner-row' }, owner, h('div', { class: 'actions' }, actions)),
  ];
  // The description, as on YouTube videos (from the video's own site).
  if (S.settings.showDescription && w.description?.length) {
    const box = h('div', { class: 'desc clamped' }, richText(w.description));
    const tog = h('button', { class: 'toggle' }, 'Show more');
    tog.addEventListener('click', () => { const c = box.classList.toggle('clamped'); tog.textContent = c ? 'Show more' : 'Show less'; });
    parts.push(h('div', {}, box, tog));
  }
  // The other sites' comments stay on the site: Rumble's are behind a bot check the VM doesn't pass,
  // and Odysee's and BitChute's need their own sign-in or scripts.
  if (S.settings.showComments && w.url) parts.push(h('div', { class: 'rumble-comments' },
    h('h2', {}, 'Comments'),
    h('p', { class: 'meta' }, `${label} doesn’t let this app read its comments, so they can only be read on ${label}.`),
    h('a', { class: 'btn', href: w.url, target: '_blank', rel: 'noopener' }, icon('external'), `Read the comments on ${label}`)));
  info.replaceChildren(...parts.filter(Boolean));

  // Up Next: this channel's other recent videos, then your other channels' newest on the same site
  // (from what the VM already keeps). These players don't say when a video ends, so nothing plays
  // by itself; click the next one.
  if (listId === QUICK) quickPanel(side, id, alive);
  if (S.settings.showUpNext && w.related?.length) side.append(h('h2', {}, 'Up Next'), videoGrid(w.related, { compact: true, batch: 40 }));
  if (!side.children.length) side.hidden = true;
}

const listWords = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} or ${a[a.length - 1]}`);

// ---------------- Channel page for Rumble, Odysee and BitChute (owner, Nov 30, 2026) ----------------
// Like a YouTube channel page: banner, picture, name, followers, description, Subscribe, the group
// tag and Block, then the channel's videos, newest first, with More videos for older ones. No extra
// tabs (those sites don't offer them to the app); a button opens the channel on its own site.
async function viewSiteChannel(view, alive, id) {
  view.append(skeletonGrid(8));
  const label = SITE_LABEL[siteOf(id)];
  let c;
  try { c = await api(`/site/channel?id=${encodeURIComponent(id)}`); } catch (err) {
    if (!alive()) return;
    view.replaceChildren(h('div', { class: 'empty' }, h('h2', {}, 'This channel could not be opened'), h('p', {}, err.message),
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn', onclick: route }, icon('refresh'), 'Try again'),
        siteChannelUrl(id) ? h('a', { class: 'btn', href: siteChannelUrl(id), target: '_blank', rel: 'noopener' }, icon('external'), `Open on ${label}`) : null)));
    return;
  }
  if (!alive()) return;
  document.title = `${c.name} · YT`;
  const chan = { id: c.id, name: c.name, avatar: c.avatar };
  const subBtn = h('button', { class: 'btn', onclick: () => toggleSubscribe(chan, subBtn) });
  subBtn.dataset.keep = 'fixed-w';
  setSubBtn(subBtn, chan);
  lockSubWidth(subBtn, chan);
  const blockBtn = blockButton(chan, false);
  const tag = groupsOn() ? groupTag(c.id, c.name) : null;
  if (tag) { tag.classList.add('big'); tag.classList.toggle('keep-space', !subscribed(c.id)); }
  const onSubs = e => { if (e.detail !== c.id) return; setSubBtn(subBtn, chan); if (tag) { tag.classList.toggle('keep-space', !subscribed(c.id)); fillTag(tag); if (!subscribed(c.id) && openMenu?.btn === tag) closeMenu(); } };
  document.addEventListener('subs-changed', onSubs);
  onLeave(() => document.removeEventListener('subs-changed', onSubs));
  const siteBtn = c.url ? h('a', { class: 'btn', href: c.url, target: '_blank', rel: 'noopener' }, icon('external'), label) : null;

  const seen = new Set();
  const prep = list => list.filter(v => !seen.has(v.id) && seen.add(v.id)).map(v => ({ ...v, channelId: c.id, channelName: c.name, avatar: '' }));
  const grid = videoGrid(prep(c.videos));
  const moreRow = h('div', { class: 'more-row' });
  let page = 1, more = c.more;
  const drawMore = () => {
    if (!more) { moreRow.replaceChildren(); return; }
    const btn = h('button', { class: 'btn' }, 'More videos');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const r = await api(`/site/channel?id=${encodeURIComponent(id)}&page=${page + 1}`);
        page += 1; more = r.more;
        grid.add(prep(r.videos));
      } catch { toast('More videos could not be loaded. Try again in a moment.'); }
      drawMore();
    });
    moreRow.replaceChildren(btn);
  };
  drawMore();

  let about = null;
  if (c.description?.length) {
    const box = h('div', { class: 'd clamped' }, richText(c.description));
    const tog = h('button', { class: 'toggle' }, 'Show more');
    tog.addEventListener('click', () => { const cl = box.classList.toggle('clamped'); tog.textContent = cl ? 'Show more' : 'Show less'; });
    // Show more only when there is more than about two lines.
    const long = c.description.reduce((n, r) => n + r.text.length, 0) > 180 || c.description.some(r => /\n/.test(r.text));
    about = h('div', {}, box, long ? tog : null);
  }
  put(view,
    c.banner && !S.settings.dataSaver ? h('div', { class: 'banner' }, img(c.banner)) : null,
    h('div', { class: 'chan-head' }, img(c.avatar),
      h('div', { class: 't' }, h('h1', {}, c.name, sitePill(c.id)), S.settings.showSubscribers && c.followers ? h('div', { class: 'm' }, c.followers) : null, about),
      h('div', { class: 'toolbar fixed-row' }, tag, subBtn, blockBtn, siteBtn)),
    S.blocked.some(b => b.id === id) ? h('div', { class: 'notice' }, 'You blocked this channel, so its videos are hidden everywhere else.') : null,
    c.videos.length ? grid : h('div', { class: 'empty' }, h('h2', {}, 'No videos here yet'), h('p', {}, `${label} lists no videos for this channel.`)),
    moreRow);
}

// Playlists: the first page is kept for this visit, so moving through one doesn't
// ask YouTube again for every video. More pages load only when needed.
const playlists = new Map();
async function loadPlaylist(listId) {
  let pl = playlists.get(listId);
  if (!pl) { pl = await api(`/playlist?list=${encodeURIComponent(listId)}`); playlists.set(listId, pl); if (playlists.size > 10) playlists.delete(playlists.keys().next().value); }
  return pl;
}
async function playlistNext(listId, id) {
  const pl = await loadPlaylist(listId);
  let at = pl.videos.findIndex(v => v.id === id);
  if (at >= 0 && at === pl.videos.length - 1 && pl.more) {
    const r = await api(`/playlist-more?h=${encodeURIComponent(pl.more)}`).catch(() => null);
    if (r) { pl.videos.push(...r.videos); pl.more = r.more; }
  }
  return at >= 0 ? pl.videos[at + 1] || null : null;
}

// A channel post, read-only (like comments): text, pictures, an attached video, poll choices.
function postCard(p) {
  return h('article', { class: 'post' },
    h('div', { class: 'who' }, img(p.avatar, 'av'), h('b', {}, p.author), h('span', { class: 'meta' }, p.age)),
    p.content?.length ? h('div', { class: 'text' }, richText(p.content)) : null,
    p.images?.length ? h('div', { class: `pics n${Math.min(p.images.length, 4)}` }, p.images.map(u => h('img', { src: viaVm(u), alt: '', loading: 'lazy', decoding: 'async' }))) : null,
    p.poll?.length ? h('ul', { class: 'poll' }, p.poll.map(c => h('li', {}, c))) : null,
    p.videos?.length ? h('div', { class: 'grid compact' }, p.videos.map(v => card(v))) : null,
    S.settings.showLikes && p.votes ? h('div', { class: 'meta likes' }, icon('thumbUp'), p.votes) : null);
}

function playlistTile(p) {
  const href = `/playlist?list=${encodeURIComponent(p.id)}`;
  return h('article', { class: 'card pl-card' },
    h('a', { class: 'thumb', href, 'data-link': true, 'aria-label': p.title },
      h('img', { src: viaVm(p.thumb), alt: '', loading: 'lazy', decoding: 'async' }),
      p.count ? h('span', { class: 'badge' }, icon(p.podcast ? 'mic' : 'list'), p.count) : null),
    h('div', { class: 'body' }, h('span'), h('div', {}, h('a', { class: 'title', href, 'data-link': true }, title(p.title)),
      h('div', { class: 'sub' }, h('a', { href, 'data-link': true }, p.podcast ? 'View podcast' : 'View full playlist')))));
}

async function viewPlaylist(view, alive, listId) {
  view.append(skeletonGrid(8));
  const pl = await loadPlaylist(listId);
  if (!alive()) return;
  document.title = `${pl.title || 'Playlist'} · YT`;
  const grid = videoGrid(pl.videos, { list: listId });
  let handle = pl.more;
  const moreRow = h('div', { class: 'more-row' });
  const drawMore = () => {
    if (!handle) { moreRow.replaceChildren(); return; }
    const btn = h('button', { class: 'btn' }, 'More videos');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try { const r = await api(`/playlist-more?h=${encodeURIComponent(handle)}`); grid.add(r.videos); pl.videos.push(...r.videos); handle = pl.more = r.more; }
      catch { toast('More videos could not be loaded. Try again in a moment.'); }
      drawMore();
    });
    moreRow.replaceChildren(btn);
  };
  drawMore();
  const first = pl.videos[0];
  put(view,
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, icon('list'), pl.title || 'Playlist'),
        h('div', { class: 'meta' }, [pl.channelId ? h('a', { href: `/channel/${pl.channelId}`, 'data-link': true }, pl.channelName) : pl.channelName, pl.count, pl.views].filter(Boolean).flatMap((x, i) => i ? [' · ', x] : [x]))),
      first ? h('div', { class: 'toolbar' }, h('a', { class: 'btn primary', href: `/watch?v=${first.id}&list=${encodeURIComponent(listId)}`, 'data-link': true }, icon('play'), 'Play all')) : null),
    pl.description && S.settings.showDescription ? h('p', { class: 'pl-desc' }, pl.description) : null,
    pl.videos.length ? grid : h('div', { class: 'empty' }, h('h2', {}, 'This playlist is empty')),
    moreRow);
}

function comments(id) {
  const box = h('section', { class: 'comments', 'aria-label': 'Comments' });
  const headTitle = h('h2', {}, 'Comments');
  const sort = h('select', { class: 'input', 'aria-label': 'Sort comments' },
    h('option', { value: 'top' }, 'Top comments'), h('option', { value: 'new' }, 'Newest first'));
  sort.value = S.settings.commentsSort || 'top';
  const hideBtn = h('button', { class: 'link-btn' }, 'Hide');
  const list = h('div', {});
  const moreRow = h('div', {});
  box.append(h('div', { class: 'comments-head' }, h('div', { class: 'toolbar' }, headTitle, hideBtn), sort), list, moreRow);
  hideBtn.addEventListener('click', () => { const hid = list.hidden = !list.hidden; moreRow.hidden = hid; hideBtn.textContent = hid ? 'Show' : 'Hide'; });
  sort.addEventListener('change', () => { saveSetting({ commentsSort: sort.value }); load(); });

  function one(c) {
    const el = h('div', { class: 'comment' }, img(c.avatar),
      h('div', {},
        c.pinned ? h('div', { class: 'pin' }, 'Pinned') : null,
        h('div', { class: 'who' }, h('b', { class: c.owner ? 'owner-tag' : '' }, c.author), h('span', {}, c.age)),
        h('div', { class: 'text' }, richText(c.content)),
        h('div', { class: 'foot' }, c.likes && S.settings.showLikes ? h('span', { class: 'likes', title: 'Likes' }, icon('thumbUp'), c.likes) : null, c.hearted ? h('span', { class: 'hearted', title: 'Hearted by the creator', 'aria-label': 'Hearted by the creator', role: 'img' }, icon('heart')) : null)));
    if (c.replies && c.replyCount) {
      const rbox = h('div', { class: 'replies' });
      let handle = c.replies;
      const btn = h('button', { class: 'link-btn' }, `Show ${c.replyCount} ${c.replyCount === 1 ? 'reply' : 'replies'}`);
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const r = await api(`/replies?h=${encodeURIComponent(handle)}`);
          r.items.forEach(x => rbox.append(one(x)));
          handle = r.more;
          if (handle) { btn.disabled = false; btn.textContent = 'Show more replies'; } else btn.remove();
        } catch (err) { btn.textContent = err.message; }
      });
      el.lastChild.append(rbox, btn);
    }
    return el;
  }
  async function load() {
    list.replaceChildren(h('p', { class: 'meta' }, 'Loading comments…'));
    moreRow.replaceChildren();
    try {
      const r = await api(`/comments/${id}?sort=${sort.value}`);
      headTitle.textContent = r.count ? `${r.count} Comments` : 'Comments';
      list.replaceChildren(...(r.items.length ? r.items.map(one) : [h('p', { class: 'meta' }, 'This video has no comments yet.')]));
      addMore(r.more);
    } catch (err) { list.replaceChildren(h('p', { class: 'meta' }, `The comments could not be loaded: ${err.message}`)); }
  }
  function addMore(handle) {
    moreRow.replaceChildren();
    if (!handle) return;
    const btn = h('button', { class: 'btn' }, 'More comments');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const r = await api(`/comments-more?h=${encodeURIComponent(handle)}`).catch(err => ({ items: [], more: null, err }));
      r.items.forEach(c => list.append(one(c)));
      addMore(r.more);
    });
    moreRow.append(h('div', { class: 'more-row' }, btn));
  }
  load();
  return box;
}

// ---------------- Channel ----------------
async function viewChannel(view, alive, id) {
  view.append(skeletonGrid(8));
  const c = await api(`/channel/${id}`);
  if (!alive()) return;
  document.title = `${c.name} · YT`;
  const isBlocked = S.blocked.some(b => b.id === id);
  const chan = { id: c.id, name: c.name, avatar: c.avatar, subscribers: c.subscribers };
  const subBtn = h('button', { class: 'btn', onclick: () => toggleSubscribe(chan, subBtn) });
  subBtn.dataset.keep = 'fixed-w';
  setSubBtn(subBtn, chan);
  lockSubWidth(subBtn, chan);
  const blockBtn = blockButton(chan, false);
  // With groups on, the channel's groups right after Subscribed, as on the watch page, so a
  // channel can be subscribed and sorted into a group without leaving its page (owner, Nov 27).
  const tag = groupsOn() ? groupTag(c.id, c.name) : null;
  if (tag) { tag.classList.add('big'); tag.classList.toggle('keep-space', !subscribed(c.id)); }   // its place is kept, so nothing moves when it appears
  const onSubs = e => { if (e.detail !== c.id) return; setSubBtn(subBtn, chan); if (tag) { tag.classList.toggle('keep-space', !subscribed(c.id)); fillTag(tag); if (!subscribed(c.id) && openMenu?.btn === tag) closeMenu(); } };
  document.addEventListener('subs-changed', onSubs);
  onLeave(() => document.removeEventListener('subs-changed', onSubs));
  const meta = [c.handle, S.settings.showSubscribers ? c.subscribers : ''].filter(Boolean).join(' • ');
  const prep = list => list.map(v => ({ ...v, channelId: c.id, channelName: c.name, avatar: '' }));
  let grid = videoGrid(prep(c.videos));
  const gridSlot = h('div', {}, grid);
  const moreRow = h('div', { class: 'more-row' });
  let handle = c.more;
  const drawMore = () => {
    if (!handle) { moreRow.replaceChildren(); return; }
    const btn = h('button', { class: 'btn' }, 'More videos');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const r = await api(`/channel-more?h=${encodeURIComponent(handle)}`);
        grid.add(prep(r.videos), r.playlists, r.posts);
        handle = r.more;
      } catch { toast('More videos could not be loaded. Try again in a moment.'); }
      drawMore();
    });
    moreRow.replaceChildren(btn);
  };
  drawMore();

  // YouTube's own sort for the channel's videos; it decides the order and the page size.
  const SORT_NAMES = { latest: 'Latest', popular: 'Popular', oldest: 'Oldest' };
  let sort = 'latest';
  const sortBar = h('div', { class: 'seg pill', role: 'group', 'aria-label': 'Sort videos' });
  const drawSort = () => sortBar.replaceChildren(...(c.sorts || []).map(k => h('button', { 'aria-pressed': String(sort === k), onclick: () => pickSort(k) }, SORT_NAMES[k])));
  const pickSort = async k => {
    if (k === sort) return;
    const was = sort;
    sort = k; drawSort();
    gridSlot.style.opacity = '.5';
    try {
      const r = await api(`/channel-sorted?id=${encodeURIComponent(c.id)}&sort=${k}&from=${encodeURIComponent(c.sortFrom || '')}`);
      if (!alive() || sort !== k) return;
      grid = videoGrid(prep(r.videos));
      gridSlot.replaceChildren(grid);
      handle = r.more; drawMore();
    } catch {
      if (sort === k) { sort = was; drawSort(); }
      toast(`This channel could not be sorted by ${SORT_NAMES[k].toLowerCase()}. Try again in a moment.`);
    } finally { gridSlot.style.opacity = ''; }
  };
  drawSort();

  // Other tabs (each optional in Settings; Videos is always there). Each loads only when
  // clicked, and a failure loses only that tab.
  const TAB_NAMES = { videos: 'Videos', shorts: 'Shorts', live: 'Live', playlists: 'Playlists', podcasts: 'Podcasts', posts: 'Posts', channels: 'Channels' };
  const t = c.tabs || {};
  const tabs = ['videos', ...(t.shorts && S.settings.showShorts ? ['shorts'] : []), ...(t.live && S.settings.tabLive ? ['live'] : []),
    ...(t.playlists && S.settings.tabPlaylists ? ['playlists'] : []), ...(t.podcasts && S.settings.tabPlaylists ? ['podcasts'] : []),
    ...(t.posts && S.settings.tabPosts ? ['posts'] : []), ...(t.channels && S.settings.tabChannels ? ['channels'] : [])];
  let current = 'videos';
  let videosState = null;
  const tabBar = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Channel sections' });
  const drawTabs = () => tabBar.replaceChildren(...tabs.map(k => h('button', { role: 'tab', 'aria-selected': String(current === k), onclick: () => pickTab(k) }, TAB_NAMES[k])));
  const channelTiles = list => list.length ? h('div', { class: 'chan-grid' }, list.map(x => h('div', { class: 'chan-tile' },
    h('a', { class: 'pic', href: `/channel/${x.id}`, 'data-link': true, 'aria-label': x.name }, img(x.avatar)),
    h('a', { class: 'n', href: `/channel/${x.id}`, 'data-link': true }, x.name, x.id && subscribed(x.id) ? subMark(x.id, x.name) : null),
    S.settings.showSubscribers && x.subscribers ? h('div', { class: 'meta' }, x.subscribers) : null)))
    : h('div', { class: 'empty' }, h('h2', {}, 'No featured channels'), h('p', {}, 'This channel does not list any other channels.'));
  const pickTab = async k => {
    if (k === current) return;
    if (current === 'videos') videosState = { grid, handle };
    current = k; drawTabs();
    sortBar.classList.toggle('keep-space', k !== 'videos');   // hidden but keeps its place, so nothing shifts
    if (k === 'videos' && videosState) { grid = videosState.grid; handle = videosState.handle; gridSlot.replaceChildren(grid); drawMore(); return; }
    gridSlot.replaceChildren(skeletonGrid(8)); handle = null; drawMore();
    try {
      const r = await api(`/channel-tab?id=${encodeURIComponent(c.id)}&tab=${k}&from=${encodeURIComponent(c.chFrom || '')}`);
      if (!alive() || current !== k) return;
      if (k === 'channels') { gridSlot.replaceChildren(channelTiles(r.channels)); return; }
      if (k === 'posts') {
        const g = h('div', { class: 'posts' }, r.posts.map(postCard));
        grid = { add: (_, __, more) => g.append(...(more || []).map(postCard)) };
        gridSlot.replaceChildren(r.posts.length ? g : h('div', { class: 'empty' }, h('h2', {}, 'No posts here')));
        handle = r.more; drawMore(); return;
      }
      if (k === 'playlists' || k === 'podcasts') {
        const g = h('div', { class: 'grid' }, r.playlists.map(playlistTile));
        grid = { add: (_, more) => g.append(...(more || []).map(playlistTile)) };
        gridSlot.replaceChildren(r.playlists.length ? g : h('div', { class: 'empty' }, h('h2', {}, `No ${TAB_NAMES[k].toLowerCase()} here`)));
        handle = r.more; drawMore(); return;
      }
      grid = videoGrid(prep(r.videos));
      gridSlot.replaceChildren(r.videos.length ? grid : h('div', { class: 'empty' }, h('h2', {}, `No ${TAB_NAMES[k].toLowerCase()} here`)));
      handle = r.more; drawMore();
    } catch {
      if (current === k) gridSlot.replaceChildren(h('div', { class: 'empty' }, h('h2', {}, `${TAB_NAMES[k]} could not be loaded`), h('p', {}, 'YouTube did not answer as expected. The other tabs still work.')));
    }
  };
  drawTabs();

  put(view,
    c.banner && !S.settings.dataSaver ? h('div', { class: 'banner' }, img(c.banner)) : null,
    h('div', { class: 'chan-head' }, img(c.avatar), h('div', { class: 't' }, h('h1', {}, c.name), meta ? h('div', { class: 'm' }, meta) : null, c.description ? h('div', { class: 'd' }, c.description) : null),
      // Right to left (owner, Nov 28): sort, Block, Subscribe, then the group button, which appears
      // only when subscribed. The row is lined up on the right and Subscribe/Block have fixed
      // widths, so nothing moves when a button appears or changes its word.
      h('div', { class: 'toolbar fixed-row' }, tag, subBtn, blockBtn, (c.sorts || []).length > 1 ? sortBar : null)),
    isBlocked ? h('div', { class: 'notice' }, 'You blocked this channel, so its videos are hidden everywhere else.') : null,
    tabs.length > 1 ? tabBar : null,
    gridSlot, moreRow);
}

// ---------------- Channels ----------------
function viewChannels(view) {
  // The Channels page (owner, Dec 1, 2026): the site buttons on the title row, then one search
  // bar centered under it. With groups on, a section at the bar's left picks the group ("All
  // groups" first). The bar searches only the cards on screen (the ticked sites and the picked
  // group), and the empty bar says how many those are. Channels are added by using the app
  // (Subscribe on a channel page, or a link pasted into the top bar), so there is no add box here.
  const filter = h('input', { type: 'search', 'aria-label': 'Search your channels', autocomplete: 'off' });
  const count = h('span', { class: 'cbar-count', 'aria-live': 'polite' });
  const grid = h('div', { class: 'chan-grid' });
  // With groups on: the group section, checkboxes on the tiles, and Add to / Remove from group.
  const on = groupsOn();
  let which = new URLSearchParams(location.search).get('group') || 'all';
  const chosen = new Set();
  const groupSel = h('select', { 'aria-label': 'Search in' });
  const sizer = h('span', { class: 'bs-sizer', 'aria-hidden': 'true' });
  const bulk = h('div', { class: 'gbulk', hidden: true });
  const sites = siteButtons(subsSites, 'chanSiteSkip', () => { freshList(); draw(); });
  // A click anywhere in the bar outside the group section goes to the text box (a <label> would
  // send it to the first control inside, the group menu).
  const bar = h('div', { class: 'cbar', onclick: e => { if (!e.target.closest('.bar-sec') && e.target !== filter) filter.focus(); } },
    on ? h('span', { class: 'bar-sec' }, groupSel, icon('chevronDown'), sizer) : null,
    icon('search'), filter, count);
  // The bar sits on the title row, on the right like the other pages' tools (owner, Dec 1, 2026).
  view.append(pageHeadSites('users', 'Channels', sites.row, bar), bulk, grid);
  const siteShown = id => sites.picked().includes(siteOf(id));
  // Cards stay where they are until you pick another list (owner, Nov 29, 2026): a channel
  // unsubscribed here keeps its card, dimmed, with a Subscribe button, and a channel moved out of
  // the group being viewed stays too. Leaving the page, reloading, typing in the filter or picking
  // another group starts a fresh list. `gone` holds the channels unsubscribed here (with their
  // groups); `shown` the cards on screen.
  const gone = new Map();
  const shown = new Set();
  const freshList = () => { gone.clear(); shown.clear(); };
  const isGone = id => gone.has(id) && !subscribed(id);
  const groupsHere = id => (isGone(id) ? (gone.get(id).groups || []).filter(g => groupById(g)) : groupsOf(id));
  const visible = () => {
    const q = filter.value.trim().toLowerCase();
    const pool = [...shownSubs(), ...[...gone.values()].filter(g => !subscribed(g.id))]
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    const list = pool.filter(s => shown.has(s.id) || ((!q || s.name.toLowerCase().includes(q)) && siteShown(s.id)
      && (!on || which === 'all' || (which === 'unassigned' ? !groupsHere(s.id).length : groupsHere(s.id).includes(which)))));
    for (const s of list) shown.add(s.id);
    return list;
  };
  const drawSel = () => {
    if (!on) return;
    if (which !== 'all' && which !== 'unassigned' && !groupById(which)) which = 'all';
    const here = shownSubs().filter(s => siteShown(s.id));
    put(groupSel, h('option', { value: 'all' }, 'All groups'),
      S.groups.map(g => h('option', { value: g.id }, `${g.name} (${here.filter(s => groupsOf(s.id).includes(g.id)).length})`)),
      h('option', { value: 'unassigned' }, `Unassigned (${here.filter(s => !groupsOf(s.id).length).length})`));
    groupSel.value = which;
    // A menu is as wide as its longest choice; this one is as wide as the choice shown.
    sizer.textContent = groupSel.selectedOptions[0]?.textContent || '';
    requestAnimationFrame(() => { groupSel.style.width = `${Math.ceil(sizer.getBoundingClientRect().width) + 22}px`; });
  };
  // The selection row (owner, Nov 28): Select all / Clear selection, then one action per thing a
  // card has: Group (puts the ticked channels in exactly that group, or none), Level, Unsubscribe.
  const placeAt = btn => { const r = btn.getBoundingClientRect(); return { x: r.left, y: r.bottom + 4, top: r.top }; };
  // Group and Level act on the ticked channels that are still subscribed; the ticks stay, so
  // several changes can be made to the same channels in a row.
  const chosenSubs = () => [...chosen].filter(id => subscribed(id));
  const groupMenu = btn => {
    const ids = chosenSubs();
    const apply = async (gid, name) => {
      const before = new Map(ids.map(id => [id, groupsOf(id)]));
      S.subs = (await api('/groups/assign', { channels: ids, mode: 'set', groups: gid ? [gid] : [] })).subscriptions;
      const n = ids.length;
      toast(gid ? `${n} channel${n === 1 ? '' : 's'} put in ${name}` : `${n} channel${n === 1 ? '' : 's'} taken out of their groups`, { label: 'Undo', run: async () => {
        for (const [id, g] of before) S.subs = (await api('/groups/assign', { channels: [id], mode: 'set', groups: g })).subscriptions;
        draw();
      } });
      draw();
    };
    const n = ids.length, chans = `${n} channel${n === 1 ? '' : 's'}`;
    const putIn = (gid, name) => askFirst(ids,
      gid ? `Put ${chans} in ${name}? They will leave the groups they are in now.` : `Take ${chans} out of all their groups?`,
      gid ? `Put ${n} in ${name}` : `Take ${n} out of their groups`,
      () => apply(gid, name).catch(err => toast(err.message)));
    const items = S.groups.map(g => ({ icon: 'tag', label: g.name, oneLine: true, run: () => putIn(g.id, g.name) }));
    items.push('-', { icon: 'x', label: 'No group', run: () => putIn('', '') });
    items.push({ icon: 'plus', label: 'New group…', run: () => {
      const inp = h('input', { class: 'input', maxlength: 50, placeholder: 'New group name', 'aria-label': 'New group name' });
      const box = h('div', { class: 'menu gmenu' }, h('form', { class: 'gm-new', onsubmit: async e => {
        e.preventDefault(); const name = inp.value.trim(); if (!name) return;
        try { const res = await api('/groups/add', { name }); S.groups = res.groups; groupsListChanged(); closeMenu(); putIn(res.group.id, res.group.name); } catch (err) { toast(err.message); }
      } }, inp, h('button', { class: 'btn', type: 'submit' }, 'Add')));
      placeMenu(box, placeAt(btn));
      openMenu = { el: box, btn };
      inp.focus();
    } });
    showMenu(items, placeAt(btn), btn);
  };
  const levelMenu = btn => {
    if (!LV) return;
    const ids = chosenSubs();
    const set = async key => {
      try {
        const r = await api('/levels/pin', { ids, level: key });
        Object.assign(LV.items, r.items);
        const n = ids.length;
        toast(key ? `${n} channel${n === 1 ? '' : 's'} pinned to ${levelName(key)}` : `${n} channel${n === 1 ? '' : 's'} set back to Automatic`);
        draw();
      } catch (err) { toast(err.message); }
    };
    const n = ids.length;
    const ask = key => askFirst(ids,
      key ? `Pin ${n} channels to ${levelName(key)}, checked ${EVERY[key]}?` : `Set ${n} channels back to Automatic?`,
      key ? `Pin ${n} to ${levelName(key)}` : `Set ${n} to Automatic`, () => set(key));
    showMenu([{ icon: 'refresh', label: 'Automatic', run: () => ask('') }, '-',
      ...LV.levels.map(l => ({ icon: null, label: `${l.name} · ${EVERY[l.key]}`, run: () => ask(l.key) }))], placeAt(btn), btn);
  };
  // Unsubscribing from the ticked channels asks first only for a big change, more than 20
  // channels (owner, Nov 29): the cards stay on screen with their ticks, so the same button,
  // now Subscribe, takes it back.
  const BIG_CHANGE = 20;
  let confirmUnsub = false;
  // Group and Level on more than one ticked channel ask first, in the selection row (owner, Dec 1,
  // 2026, after putting every channel in one group by mistake): { text, label, run }.
  let asking = null;
  const askFirst = (ids, text, label, run) => {
    if (ids.length < 2) { run(); return; }
    confirmUnsub = false; asking = { text, label, run }; drawBulk(visible());
  };
  const unsubscribeChosen = async () => {
    const chans = S.subs.filter(x => chosen.has(x.id));
    try {
      S.subs = (await api('/unsubscribe-many', { ids: chans.map(x => x.id) })).subscriptions;
      for (const c of chans) gone.set(c.id, { ...c });
      confirmUnsub = false; drawRail(); markSubscribed(); draw();
    } catch (err) { toast(err.message); }
  };
  const resubscribeChosen = async () => {
    const chans = [...chosen].filter(isGone).map(id => gone.get(id));
    try {
      S.subs = (await api('/subscribe-many', { channels: chans })).subscriptions;
      drawRail(); markSubscribed(); draw();
    } catch (err) { toast(`Could not subscribe again: ${err.message}`); }
  };
  const clearChosen = () => { chosen.clear(); confirmUnsub = false; asking = null; draw(); };
  function drawBulk(list) {
    bulk.hidden = false;
    const none = !chosen.size;
    const subsOn = chosenSubs().length;
    // Every ticked channel is unsubscribed already: the button offers to take that back.
    const allGone = !none && !subsOn;
    const allOn = list.length > 0 && list.every(x => chosen.has(x.id));
    const groupBtn = on ? h('button', { class: 'btn', disabled: !subsOn, onclick: e => { e.stopPropagation(); groupMenu(groupBtn); } }, icon('tag'), 'Group', icon('chevronDown')) : null;
    const levelBtn = h('button', { class: 'btn', disabled: !subsOn || !LV, onclick: e => { e.stopPropagation(); levelMenu(levelBtn); } }, icon('clock'), 'Level', icon('chevronDown'));
    const unsubBtn = allGone
      ? h('button', { class: 'btn primary swap', onclick: resubscribeChosen }, ...swapWords('Subscribe', 'Unsubscribe'))
      : h('button', { class: 'btn swap', disabled: none, onclick: () => {
        if (subsOn > BIG_CHANGE) { asking = null; confirmUnsub = true; drawBulk(list); } else unsubscribeChosen();
      } }, ...swapWords('Unsubscribe', 'Subscribe'));
    put(bulk,
      h('span', { class: 'meta' }, none ? 'Tick channels to change several at once' : `${chosen.size} selected`),
      // Clear selection shows as soon as one channel is ticked (owner, Nov 29). The row is lined up
      // on the right, so it sits after Select all: when Select all goes away, Clear selection and
      // the buttons after it stay where they are. Esc does the same.
      allOn ? null : h('button', { class: 'btn quiet', onclick: () => { list.forEach(x => chosen.add(x.id)); confirmUnsub = false; asking = null; draw(); } }, 'Select all'),
      !none ? h('button', { class: 'btn quiet', title: 'Clear selection (Esc)', onclick: clearChosen }, 'Clear selection') : null,
      groupBtn, levelBtn, unsubBtn,
      asking && subsOn ? h('div', { class: 'confirm' },
        h('span', {}, asking.text),
        h('button', { class: 'btn primary', onclick: () => { const go = asking.run; asking = null; drawBulk(list); go(); } }, asking.label),
        h('button', { class: 'btn quiet', onclick: () => { asking = null; drawBulk(list); } }, 'Cancel')) : null,
      confirmUnsub && subsOn ? h('div', { class: 'confirm' },
        h('span', {}, `Unsubscribe from ${subsOn} channels? That is a big change. The cards stay on this page until you leave it, so you can still subscribe again, and their videos are kept for 30 days.`),
        h('button', { class: 'btn danger', onclick: unsubscribeChosen }, `Unsubscribe from ${subsOn}`),
        h('button', { class: 'btn quiet', onclick: () => { confirmUnsub = false; drawBulk(list); } }, 'Cancel')) : null);
  }
  // Esc clears the ticks (a stray click never does). An open menu, the confirm box or a text
  // field takes Esc first.
  const onEsc = e => {
    if (e.key !== 'Escape' || openMenu || !chosen.size || e.target.closest?.('input, textarea, select')) return;
    if (confirmUnsub || asking) { confirmUnsub = false; asking = null; drawBulk(visible()); return; }
    clearChosen();
  };
  document.addEventListener('keydown', onEsc, true);
  onLeave(() => document.removeEventListener('keydown', onEsc, true));

  // How busy each channel is, which decides how often the VM checks it (0.7.0, owner Nov 28).
  // Always shows the real level; "Automatic" (the app's choice, which follows the channel) or
  // "Pinned" (chosen here, stays). The menu changes it.
  let LV = null;
  api('/levels').then(r => { LV = r; draw(); }).catch(() => {});
  const EVERY = { verybusy: 'every 20 minutes', busy: 'every hour', regular: 'every 3 hours', slow: 'every 12 hours', quiet: 'once a day' };
  const levelName = k => LV?.levels.find(l => l.key === k)?.name || k;
  const levelLine = s => {
    const lv = LV?.items[s.id];
    if (!lv) return LV ? h('div', { class: 'lvl' }, h('span', { class: 'lvl-txt' }, 'Checking…')) : null;
    const btn = h('button', { class: `lvl${lv.pinned ? ' pinned' : ''}`, 'aria-haspopup': 'menu',
      title: 'How often your VM checks this channel. Click to change it.',
      'aria-label': `${lv.name}, checked ${EVERY[lv.key]}, ${lv.pinned ? 'pinned' : 'automatic'}. Change how often it is checked.` },
      h('span', { class: 'lvl-txt' }, `${lv.name} · ${EVERY[lv.key]}`),
      h('span', { class: 'lvl-how' }, lv.pinned ? [icon('pin'), 'Pinned'] : 'Automatic'));
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const r = btn.getBoundingClientRect();
      const set = async key => {
        try { LV.items[s.id] = await api('/levels/pin', { id: s.id, level: key }); draw(); }
        catch (err) { toast(err.message); }
      };
      const items = [{ icon: lv.pinned ? null : 'check', label: `Automatic (now ${levelName(lv.auto || lv.key)})`, run: () => set('') }, '-',
        ...LV.levels.map(l => ({ icon: lv.pinned && lv.key === l.key ? 'check' : null, label: `${l.name} · ${EVERY[l.key]}`, run: () => set(l.key) }))];
      showMenu(items, { x: r.left, y: r.bottom + 4, top: r.top }, btn);
    });
    return btn;
  };
  function draw() {
    drawSel();
    const list = visible();
    for (const id of [...chosen]) if (!subscribed(id) && !isGone(id)) chosen.delete(id);
    // The empty bar says how many channels it searches; while typing, the bar's end shows how many match.
    const pool = shownSubs().filter(s => siteShown(s.id) && (!on || which === 'all' || (which === 'unassigned' ? !groupsOf(s.id).length : groupsOf(s.id).includes(which)))).length;
    const where = on && which !== 'all' ? ` in ${which === 'unassigned' ? 'Unassigned' : groupById(which)?.name || 'this group'}` : '';
    filter.placeholder = `Search ${pool.toLocaleString('en-US')} channel${pool === 1 ? '' : 's'}${where}`;
    count.textContent = filter.value.trim() ? `${list.filter(s => subscribed(s.id)).length} of ${pool.toLocaleString('en-US')}` : '';
    drawBulk(list);
    grid.replaceChildren(...list.map(s => {
      const out = isGone(s.id);
      // One card needs no confirm: its button turns into Subscribe, which takes it back.
      const btn = out
        ? h('button', { class: 'btn primary swap' }, ...swapWords('Subscribe', 'Unsubscribe'))
        : h('button', { class: 'btn subscribed swap' }, ...swapWords('Unsubscribe', 'Subscribe'));
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          if (out) S.subs = (await api('/subscribe', { id: s.id, name: s.name, avatar: s.avatar, groups: gone.get(s.id).groups || [] })).subscriptions;
          else { S.subs = (await api('/unsubscribe', { id: s.id })).subscriptions; gone.set(s.id, { ...s }); }
          drawRail(); markSubscribed();
          document.dispatchEvent(new CustomEvent('subs-changed', { detail: s.id }));
        } catch (err) { toast(out ? `Could not subscribe again: ${err.message}` : err.message); }
        draw();
      });
      const tick = h('button', { class: 'tick', role: 'checkbox', 'aria-checked': String(chosen.has(s.id)), 'aria-label': `Select ${s.name}`,
        onclick: () => { if (chosen.has(s.id)) chosen.delete(s.id); else chosen.add(s.id); confirmUnsub = false; asking = null; draw(); } }, chosen.has(s.id) ? icon('check') : null);
      // An unsubscribed card keeps its group and level in view, greyed and fixed, so nothing moves.
      const names = out ? groupsHere(s.id).map(g => groupById(g).name) : [];
      const tag = !on ? null : out
        ? h('span', { class: `gtag${names.length ? '' : ' none'}`, 'aria-disabled': 'true' }, h('span', { class: 'gname' }, names[0] || 'Unassigned'), names.length > 1 ? h('span', { class: 'gmore' }, `+${names.length - 1}`) : null)
        : groupTag(s.id, s.name);
      let lvl = levelLine(s);
      if (out && lvl) { lvl.disabled = true; lvl.removeAttribute('title'); }
      return h('div', { class: `chan-tile${chosen.has(s.id) ? ' chosen' : ''}${out ? ' gone' : ''}` }, tick,
        chanLink(s.id, { class: 'pic', 'aria-label': s.name }, img(s.avatar)),
        chanLink(s.id, { class: 'n' }, s.name),
        moreThanOneSite() ? sitePill(s.id) : null,
        tag, lvl, btn);
    }));
  }
  filter.addEventListener('input', () => { freshList(); draw(); });
  groupSel.addEventListener('change', () => { which = groupSel.value; freshList(); draw(); });
  // Another tab changed subscriptions, groups or levels: redraw the cards (and reload the levels).
  const onSynced = e => {
    for (const id of [...chosen]) if (!subscribed(id) && !isGone(id)) chosen.delete(id);
    // The levels list only has subscribed channels; unsubscribed cards keep the level they showed.
    if (e.detail?.what?.some(w => w === 'levels' || w === 'subs')) api('/levels').then(r => {
      const keep = LV ? Object.fromEntries([...gone.keys()].filter(isGone).filter(id => LV.items[id]).map(id => [id, LV.items[id]])) : {};
      LV = { ...r, items: { ...keep, ...r.items } }; draw();
    }).catch(() => {});
    draw();
  };
  document.addEventListener('tabs-synced', onSynced);
  onLeave(() => document.removeEventListener('tabs-synced', onSynced));
  // A tag's list changes one channel; redraw when it closes, so filters and counts follow.
  const onClosed = () => draw();
  const onChanged = e => { if (e.detail?.undo) draw(); };
  document.addEventListener('groups-menu-closed', onClosed);
  document.addEventListener('groups-changed', onChanged);
  onLeave(() => { document.removeEventListener('groups-menu-closed', onClosed); document.removeEventListener('groups-changed', onChanged); });
  draw();
}

// ---------------- History ----------------
async function viewHistory(view, alive) {
  // History looks like the Channels page (owner, Dec 1, 2026): the site buttons after the title and
  // the same search bar on the right, with a group menu inside it; below, a line about the page on
  // the left and the page's own tools on the right. Videos from channels you don't follow have no
  // group, so they count as Unassigned (they are not put in it).
  const on = groupsOn();
  let which = 'all';
  const filter = h('input', { type: 'search', 'aria-label': 'Search your history', autocomplete: 'off' });
  const count = h('span', { class: 'cbar-count', 'aria-live': 'polite' });
  const groupSel = h('select', { 'aria-label': 'Search in' });
  const sizer = h('span', { class: 'bs-sizer', 'aria-hidden': 'true' });
  const bar = h('div', { class: 'cbar', onclick: e => { if (!e.target.closest('.bar-sec') && e.target !== filter) filter.focus(); } },
    on ? h('span', { class: 'bar-sec' }, groupSel, icon('chevronDown'), sizer) : null,
    icon('search'), filter, count);
  const sites = siteButtons(() => ['youtube', ...otherSitesOn()], 'histSiteSkip', () => draw());
  // Newest | Oldest, by when you watched (a split pill like the channel page's sort).
  let order = 'new';
  const sort = h('div', { class: 'seg pill', role: 'group', 'aria-label': 'Sort by when you watched', title: 'By when you watched' });
  const drawSort = () => sort.replaceChildren(...[['new', 'Newest'], ['old', 'Oldest']].map(([v, t]) =>
    h('button', { 'aria-pressed': String(order === v), onclick: () => { if (order === v) return; order = v; drawSort(); draw(); } }, t)));
  drawSort();
  const clearBox = h('div', { class: 'confirm', hidden: true }, h('span', {}, 'Remove every video from your history? Watched videos will show in Subscriptions again.'),
    h('button', { class: 'btn danger', onclick: async () => { await api('/history/clear', {}); toast('History cleared'); route(); } }, 'Clear history'),
    h('button', { class: 'btn quiet', onclick: () => clearBox.hidden = true }, 'Cancel'));
  // While a search, a group or the site buttons narrow the list, a button removes just the videos
  // shown, asking first, so a channel's, a topic's or a group's videos can go in one step.
  let shown = [];
  const removeBtn = h('button', { class: 'btn quiet', hidden: true, onclick: () => { removeBox.hidden = false; clearBox.hidden = true; drawRemoveBox(); } });
  const removeBox = h('div', { class: 'confirm', hidden: true });
  const drawRemoveBox = () => {
    const n = shown.length;
    put(removeBox, h('span', {}, `Remove the ${n.toLocaleString('en-US')} video${n === 1 ? '' : 's'} shown from your history? They will show in Subscriptions again if they are still there.`),
      h('button', { class: 'btn danger', onclick: async () => {
        const ids = shown.map(v => v.id);
        try { await api('/history/forget-many', { ids }); } catch (err) { toast(err.message); return; }
        const gone = new Set(ids);
        for (let i = all.length - 1; i >= 0; i--) if (gone.has(all[i].id)) all.splice(i, 1);
        removeBox.hidden = true; toast(`${n.toLocaleString('en-US')} video${n === 1 ? '' : 's'} removed from your history`); draw();
      } }, `Remove ${n.toLocaleString('en-US')}`),
      h('button', { class: 'btn quiet', onclick: () => { removeBox.hidden = true; } }, 'Cancel'));
  };
  // "Clear all history" in full, so it is never taken for clearing the ticked boxes (owner, Dec 1, 2026).
  const clearBtn = h('button', { class: 'btn quiet', onclick: () => { clearBox.hidden = false; removeBox.hidden = true; } }, icon('trash'), 'Clear all history');
  const row = h('div', { class: 'gbulk' }, h('span', { class: 'meta' }, 'Videos you have watched in this app. Search, pick a group or a site to narrow the list.'),
    removeBtn, clearBtn, sort, clearBox, removeBox);
  view.append(pageHeadSites('clock', 'History', sites.row, bar), row);
  const body = h('div', {}, skeletonGrid());
  view.append(body);
  // Until the list arrives, the site buttons and the search wait for it.
  let all = [], loaded = false;
  const r = await api('/history');
  if (!alive()) return;
  all = r.items.map(x => ({ ...x, watched: true, duration: x.lengthSeconds ? duration(x.lengthSeconds) : '', age: '', published: 0 }));
  loaded = true;
  const inGroup = v => !on || which === 'all' || (which === 'unassigned' ? !groupsOf(v.channelId).length : groupsOf(v.channelId).includes(which));
  const drawSel = () => {
    if (!on) return;
    if (which !== 'all' && which !== 'unassigned' && !groupById(which)) which = 'all';
    const here = all.filter(v => sites.picked().includes(siteOf(v.id)));
    put(groupSel, h('option', { value: 'all' }, 'All groups'),
      S.groups.map(g => h('option', { value: g.id }, `${g.name} (${here.filter(v => groupsOf(v.channelId).includes(g.id)).length.toLocaleString('en-US')})`)),
      h('option', { value: 'unassigned' }, `Unassigned (${here.filter(v => !groupsOf(v.channelId).length).length.toLocaleString('en-US')})`));
    groupSel.value = which;
    sizer.textContent = groupSel.selectedOptions[0]?.textContent || '';
    requestAnimationFrame(() => { groupSel.style.width = `${Math.ceil(sizer.getBoundingClientRect().width) + 22}px`; });
  };
  function draw() {
    if (!loaded) return;
    drawSel();
    const q = filter.value.trim().toLowerCase();
    const picked = sites.picked();
    const pool = all.filter(v => picked.includes(siteOf(v.id)) && inGroup(v));
    let list = pool.filter(v => !q || (v.title || '').toLowerCase().includes(q) || (v.channelName || '').toLowerCase().includes(q));
    if (order === 'old') list = [...list].reverse();
    const where = on && which !== 'all' ? ` in ${which === 'unassigned' ? 'Unassigned' : groupById(which)?.name || 'this group'}` : '';
    filter.placeholder = `Search ${pool.length.toLocaleString('en-US')} video${pool.length === 1 ? '' : 's'}${where}`;
    count.textContent = q ? `${list.length.toLocaleString('en-US')} of ${pool.length.toLocaleString('en-US')}` : '';
    shown = list.length < all.length ? list : [];
    removeBtn.hidden = !shown.length;
    removeBtn.replaceChildren(icon('trash'), `Remove these ${shown.length.toLocaleString('en-US')}`);
    if (!shown.length) removeBox.hidden = true; else if (!removeBox.hidden) drawRemoveBox();
    body.replaceChildren(list.length ? videoGrid(list) : h('div', { class: 'empty' }, h('h2', {}, all.length ? 'No matches' : 'No history yet')));
    body.querySelectorAll('.card').forEach(el => decorateHistory(el));
  }
  // History cards: "Remove from history" in the menu, and dim style off.
  function decorateHistory(el) { el.classList.remove('watched'); }
  const obs = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.classList?.contains('card') && decorateHistory(n))));
  obs.observe(body, { childList: true, subtree: true });
  onLeave(() => obs.disconnect());
  let t; filter.addEventListener('input', () => { clearTimeout(t); t = setTimeout(draw, 150); });
  groupSel.addEventListener('change', () => { which = groupSel.value; draw(); });
  draw();
}

// ---------------- Saved ----------------
async function viewSaved(view, alive) {
  view.append(pageHead('bookmark', 'Saved'));
  const r = await api('/saved');
  if (!alive()) return;
  view.append(r.items.length ? videoGrid(r.items.map(v => ({ ...v, published: v.at, age: '' })))
    : h('div', { class: 'empty' }, h('h2', {}, 'Nothing saved yet'), h('p', {}, 'Use “Save for later” in a video’s ⋮ menu, or Save on the watch page.')));
}

// ---------------- Search ----------------
async function viewSearch(view, alive, q) {
  view.append(pageHead('search', q ? `Results for “${q}”` : 'Search'));
  if (!q) return;
  const body = h('div', {}, skeletonGrid());
  view.append(body);
  const r = await api(`/search?q=${encodeURIComponent(q)}`);
  if (!alive()) return;
  if (!r.items.length) { body.replaceChildren(h('div', { class: 'empty' }, h('h2', {}, 'No results'))); return; }
  const grid = videoGrid(r.items);
  body.replaceChildren(grid);
  let handle = r.more;
  if (handle) {
    const btn = h('button', { class: 'btn' }, 'More results');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const m = await api(`/search-more?h=${encodeURIComponent(handle)}`);
      grid.add(m.items); handle = m.more; btn.disabled = !handle; if (!handle) btn.remove();
    });
    view.append(h('div', { class: 'more-row' }, btn));
  }
}

// ---------------- Settings ----------------
function viewSettings(view) {
  const s = () => S.settings;
  const sw = (key, label, desc, onChange) => {
    const b = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!!s()[key]), 'aria-label': label });
    b.addEventListener('click', async () => { const v = !s()[key]; b.setAttribute('aria-checked', String(v)); onChange?.(v); await saveSetting({ [key]: v }); });
    const row = h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, label), desc ? h('div', { class: 'd' }, desc) : null), b);
    row.switchEl = b;
    return row;
  };
  const seg = (key, label, options, desc) => {
    const wrap = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    const draw = () => wrap.replaceChildren(...options.map(([v, t]) => h('button', { 'aria-pressed': String(s()[key] === v), onclick: async () => { await saveSetting({ [key]: v }); draw(); } }, t)));
    draw();
    return h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, label), desc ? h('div', { class: 'd' }, desc) : null), wrap);
  };
  // A slider whose track fills in the accent color up to the handle, with the number floating
  // above the handle while it is dragged, so you can see where it will stop (owner, Nov 28).
  const range = (key, label, min, max, desc) => {
    const out = h('output', {}, String(s()[key]));
    const inp = h('input', { type: 'range', min, max, value: s()[key], 'aria-label': label });
    const bubble = h('span', { class: 'bubble', 'aria-hidden': 'true' });
    const fill = () => {
      const f = (Number(inp.value) - min) / (max - min);
      inp.style.setProperty('--fill', `${f * 100}%`);
      bubble.style.setProperty('--at', String(f));
      bubble.textContent = inp.value; out.textContent = inp.value;
    };
    fill();
    inp.addEventListener('input', fill);
    const drag = on => () => bubble.classList.toggle('on', on);
    inp.addEventListener('pointerdown', drag(true));
    for (const ev of ['pointerup', 'pointercancel', 'blur']) inp.addEventListener(ev, drag(false));
    inp.addEventListener('change', () => { drag(false)(); saveSetting({ [key]: Number(inp.value) }); });
    return h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, label), desc ? h('div', { class: 'd' }, desc) : null), h('div', { class: 'range' }, h('span', { class: 'track' }, inp, bubble), out));
  };
  const select = (key, label, options, desc) => {
    const sel = h('select', { class: 'input', 'aria-label': label }, options.map(([v, t]) => h('option', { value: v }, t)));
    sel.value = String(s()[key]);
    sel.addEventListener('change', () => saveSetting({ [key]: isNaN(Number(sel.value)) ? sel.value : Number(sel.value) }));
    return h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, label), desc ? h('div', { class: 'd' }, desc) : null), sel);
  };
  // The growing preview (owner, Nov 29): only means something while hover play is on.
  const growRow = sw('hoverGrow', 'Let the preview grow', 'When a preview keeps playing, it grows to theater size in front of the page, which is blurred behind it, and it counts as watched. Click the video to pause it, press F for full screen, and press Esc or click outside the video to close it.');
  const growAfterRow = select('hoverGrowAfter', 'Grow after', [[15, '15 seconds'], [30, '30 seconds'], [45, '45 seconds'], [60, '1 minute']]);
  const growRows = on => {
    for (const r of [growRow, growAfterRow]) {
      r.classList.toggle('dim', !on);
      r.querySelectorAll('button, select').forEach(x => { x.disabled = !on; });
    }
  };
  growRows(!!s().hoverPreview);
  // Region: which country's YouTube the VM asks for Home, search and suggestions.
  // Names come from the browser in its own language; sorted by name.
  const regionRow = () => {
    const names = (() => { try { return new Intl.DisplayNames([navigator.language || 'en'], { type: 'region' }); } catch { return null; } })();
    const name = c => { try { return names?.of(c) || c; } catch { return c; } };
    const codes = [...new Set([...REGIONS, s().region])];
    const opts = codes.map(c => [c, name(c)]).sort((a, b) => a[1].localeCompare(b[1]));
    return select('region', 'Region', opts, 'Choose which country’s YouTube the app uses. This mostly changes Home and the search suggestions, because search results depend more on your own internet address. Subscriptions stay the same.');
  };
  // Color themes, each previewed in dark and light (the same ones as Libre Host Panel).
  const palettes = () => {
    const list = [['libre', 'Libre', 'Blue on neutral grays.'],
      ['violet', 'Violet', 'Violet on cool slate grays.'],
      ['ocean', 'Ocean', 'Cyan on deep navy and cool white.'],
      ['forest', 'Forest', 'Green on soft, earthy browns and creams.'],
      ['ember', 'Ember', 'Copper on warm charcoal and ivory.']];
    const grid = h('div', { class: 'palettes', role: 'group', 'aria-label': 'Color theme' });
    const mini = (key, mode) => h('span', { class: 'pv', dataset: { palette: key, theme: mode } },
      h('span', { class: 'pv-rail' }, h('i'), h('i'), h('i')),
      h('span', { class: 'pv-main' }, h('span', { class: 'pv-cards' }, h('i'), h('i'), h('i')), h('b')),
      h('small', {}, mode === 'dark' ? 'Dark' : 'Light'));
    const draw = () => grid.replaceChildren(...list.map(([key, name, desc]) => h('button', { class: 'palette', 'aria-pressed': String((s().palette || 'libre') === key), onclick: async () => { await saveSetting({ palette: key }); draw(); } },
      h('span', { class: 'pvs', 'aria-hidden': 'true' }, mini(key, 'dark'), mini(key, 'light')),
      h('span', { class: 'pname' }, h('strong', {}, name), h('span', {}, (s().palette || 'libre') === key ? 'Selected' : '')),
      h('span', { class: 'pdesc' }, desc))));
    draw();
    return h('div', { class: 'row col' }, h('div', { class: 'l' }, h('div', {}, 'Colors'), h('div', { class: 'd' }, 'Each color theme has a dark and a light version, and the Theme setting chooses which one you see.')), grid);
  };
  const section = (name, hint, ...rows) => h('section', {}, h('h2', {}, name), hint ? h('p', { class: 'hint' }, hint) : null, ...rows);
  const updatesBox = updatesSection(sw);

  // Blocked channels
  const blockedChips = h('div', { class: 'chips' });
  const drawBlocked = () => blockedChips.replaceChildren(...(S.blocked.length ? S.blocked.map(b => h('span', { class: 'chip' }, img(b.avatar), h('a', { href: `/channel/${b.id}`, 'data-link': true }, b.name),
    subscribed(b.id) ? h('span', { class: 'meta', title: 'You subscribe to this channel, so it still shows in Subscriptions' }, 'subscribed') : null,
    h('button', { 'aria-label': `Unblock ${b.name}`, title: 'Unblock', onclick: async () => { S.blocked = (await api('/unblock', { id: b.id })).blocked; drawBlocked(); toast(`${b.name} unblocked`); } }, icon('x')))) : [h('span', { class: 'meta' }, 'No channels are blocked.')]));
  drawBlocked();

  // Blocked words
  const wordChips = h('div', { class: 'chips' });
  const wordInput = h('input', { class: 'input', placeholder: 'For example: reaction, prank, unboxing', 'aria-label': 'Hide videos whose titles contain' });
  const drawWords = () => wordChips.replaceChildren(...(s().blockedWords.length ? s().blockedWords.map(w => h('span', { class: 'chip text' }, w,
    h('button', { 'aria-label': `Remove ${w}`, onclick: async () => { await saveSetting({ blockedWords: s().blockedWords.filter(x => x !== w) }); drawWords(); } }, icon('x')))) : [h('span', { class: 'meta' }, 'No words are added yet.')]));
  drawWords();
  // Several at once: "reaction, prank, unboxing" adds three. Repeats are dropped.
  const addWord = async e => {
    e.preventDefault();
    const words = wordInput.value.split(',').map(w => w.trim()).filter(Boolean);
    if (!words.length) return;
    const have = new Set(s().blockedWords.map(w => w.toLowerCase()));
    const add = words.filter(w => !have.has(w.toLowerCase()) && (have.add(w.toLowerCase()), true));
    if (add.length) await saveSetting({ blockedWords: [...s().blockedWords, ...add] });
    wordInput.value = ''; drawWords();
  };

  // Start fresh
  const freshBox = h('div', { class: 'confirm', hidden: true }, h('span', {}, 'YouTube forgets what you have watched in this app, and Home stays empty until you watch a video.'),
    h('button', { class: 'btn primary', onclick: async () => { await api('/home/reset', {}); freshBox.hidden = true; toast('Home will start fresh.'); } }, 'Start fresh'),
    h('button', { class: 'btn quiet', onclick: () => freshBox.hidden = true }, 'Cancel'));

  const st = S.feed || {};
  const failing = (st.failing || []);

  // ----- Data: copies, restore, and the "wipe" actions (each with a confirm step) -----
  function dataRows() {
    const day = new Date().toISOString().slice(0, 10);
    const dl = (part, label, name) => h('a', { class: 'btn quiet', href: `/api/export${part ? `?part=${part}` : ''}`, download: `librehost-yt-${name}-${day}.json` }, label);
    const row = (label, desc, ...right) => h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, label), desc ? h('div', { class: 'd' }, desc) : null), h('div', { class: 'toolbar' }, right));
    const ask = (text, okLabel, danger, run) => {
      const box = h('div', { class: 'confirm' }, h('span', {}, text),
        h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onclick: async () => { box.remove(); await run(); } }, okLabel),
        h('button', { class: 'btn quiet', onclick: () => box.remove() }, 'Cancel'));
      return box;
    };
    const holder = h('div', {});
    const show = box => holder.replaceChildren(box);
    const reload = async () => { await loadState(); drawRail(); route(); };

    // Restore from a copy: pick a file, see what's in it, then add or replace.
    const fileIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files[0]; fileIn.value = '';
      if (!f) return;
      if (f.size > 38e6) { toast('That file is too large. The app restores copies up to 38 MB.'); return; }
      let data;
      try { data = JSON.parse(await f.text()); } catch { toast('That file is not a copy this app can read.'); return; }
      let p;
      try { p = await api('/restore/preview', { data }); } catch (e) { toast(e.message || 'That file is not a copy this app can read.'); return; }
      const n = x => Number(x).toLocaleString('en-US');
      const has = [p.subscriptions != null && `${n(p.subscriptions)} subscriptions`, p.blocked != null && `${n(p.blocked)} blocked channels`,
        p.history != null && `${n(p.history)} watched videos`, p.saved != null && `${n(p.saved)} saved videos`,
        p.settings && 'settings', p.searches != null && `${n(p.searches)} searches`].filter(Boolean).join(', ');
      const box = h('div', { class: 'confirm' }, h('span', {}, `This file has ${has}.`),
        h('button', { class: 'btn primary', onclick: () => go2('merge') }, 'Add what’s missing'),
        h('button', { class: 'btn danger', onclick: () => show(ask('Replace what you have now with the file’s copy? A copy of your current data is saved first.', 'Replace', true, () => go2('replace'))) }, 'Replace…'),
        h('button', { class: 'btn quiet', onclick: () => box.remove() }, 'Cancel'));
      async function go2(mode) {
        box.remove();
        try { await api('/restore', { data, mode }); toast(mode === 'replace' ? 'Replaced with the file’s copy' : 'Added what was missing'); await reload(); }
        catch (e) { toast(e.message || 'Could not restore that file'); }
      }
      show(box);
    });

    // Import from another app: the file goes to the VM as it is; the VM works out what it is.
    const importIn = h('input', { type: 'file', accept: '.db,.json,.csv,.opml,.xml,.zip,.txt', hidden: true });
    importIn.addEventListener('change', async () => {
      const f = importIn.files[0]; importIn.value = '';
      if (!f) return;
      if (f.size > 28e6) { toast('That file is too large. The app reads files up to 28 MB.'); return; }
      const bytes = new Uint8Array(await f.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      const file = { name: f.name, data: btoa(bin) };
      let p;
      try { p = await api('/restore/import/preview', file); } catch (e) { toast(e.message || 'This app cannot read that file.'); return; }
      const n = x => Number(x).toLocaleString('en-US');
      const pl = (x, one, many) => `${n(x)} ${x === 1 ? one : many}`;
      const parts = [p.subscriptions && `${pl(p.subscriptions, 'subscription', 'subscriptions')} (${n(p.newSubscriptions)} new)`,
        p.blocked && `${pl(p.blocked, 'hidden channel', 'hidden channels')} (${n(p.newBlocked)} new)`,
        p.history && `${pl(p.history, 'watched video', 'watched videos')} (${n(p.newHistory)} new)`,
        p.settings && pl(p.settings, 'setting', 'settings')].filter(Boolean).join(', ');
      const tick = p.subscriptions && p.starter ? h('input', { type: 'checkbox', checked: true, id: 'rm-starter' }) : null;
      const box = h('div', { class: 'confirm' },
        h('span', {}, `${p.source}: ${parts}. Everything is added to what you have${p.settings ? '; the file’s settings replace yours' : ''}.`),
        tick ? h('label', { class: 'check', for: 'rm-starter' }, tick, `Remove the ${p.starter} starter channel${p.starter > 1 ? 's' : ''}`) : null,
        h('button', { class: 'btn primary', onclick: async () => {
          box.remove();
          try {
            const r = await api('/restore/import', { ...file, removeStarter: !!tick?.checked });
            toast(r.imported.newSubscriptions ? 'The file was imported. Videos from the new channels appear in Subscriptions over the next few minutes.' : 'Imported');
            await reload();
          } catch (e) { toast(e.message || 'Could not import that file'); }
        } }, 'Import'),
        h('button', { class: 'btn quiet', onclick: () => box.remove() }, 'Cancel'));
      show(box);
    });

    return [
      row('Import from another app', 'Reads a file from FreeTube (subscriptions, history or settings), NewPipe (a subscriptions export), Google Takeout (subscriptions.csv or watch-history.json) or an OPML list. Channels and history are added to what you already have, and settings from the file replace yours. A copy of your current data is saved first.',
        importIn, h('button', { class: 'btn', onclick: () => importIn.click() }, icon('upload'), 'Choose file…')),
      row('Download a copy', 'Saves everything in one file: your subscriptions and their groups, blocked channels, history, saved videos, searches and settings.',
        h('a', { class: 'btn', href: '/api/export', download: `librehost-yt-${day}.json` }, 'Download')),
      row('Download one part', 'Saves one part on its own. Subscriptions also come as a list that FreeTube and NewPipe can import.',
        dl('subscriptions-newpipe', 'Subscriptions (FreeTube/NewPipe)', 'subscriptions-newpipe'), dl('subscriptions', 'Subscriptions', 'subscriptions'),
        dl('history', 'History', 'history'), dl('settings', 'Settings', 'settings')),
      row('Restore from a copy', 'Reads a file you downloaded here, whole or one part, or a NewPipe subscriptions list. You then choose whether to add what is missing or to replace your data with the file’s copy.',
        fileIn, h('button', { class: 'btn', onclick: () => fileIn.click() }, 'Choose file…')),
      row('Clear history', 'Removes every video from your history, so watched videos show in Subscriptions again.',
        h('button', { class: 'btn quiet danger', onclick: () => show(ask('Remove every video from your history?', 'Clear history', true, async () => { await api('/history/clear', {}); toast('History cleared'); })) }, icon('trash'), 'Clear')),
      row('Clear search history', null,
        h('button', { class: 'btn quiet danger', onclick: async () => { await api('/searches/clear', {}); toast('Search history cleared'); } }, icon('trash'), 'Clear')),
      row('Remove all subscriptions', 'This is for starting over. A copy of your subscriptions is saved first, and you can undo it.',
        h('button', { class: 'btn danger', onclick: () => show(ask(`Remove all ${S.subs.length.toLocaleString('en-US')} subscriptions?`, 'Remove all', true, async () => {
          const r = await api('/subscriptions/remove-all', {});
          S.subs = []; drawRail();
          toast(`Removed ${r.removed} subscriptions`, { label: 'Undo', run: async () => { S.subs = (await api('/subscriptions/undo-remove-all', {})).subscriptions; drawRail(); toast('Subscriptions are back'); } });
        })) }, icon('userMinus'), 'Remove all…')),
      holder,
    ];
  }

  // Groups: one switch; turning it on shows the group list and two more switches below it.
  const groupsSection = () => {
    const extra = h('div', { class: 'gset' });
    const toggle = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(groupsOn()), 'aria-label': 'Use groups' });
    toggle.addEventListener('click', async () => {
      const v = !groupsOn(); toggle.setAttribute('aria-checked', String(v));
      await saveSetting({ groupsOn: v }); drawExtra();
    });
    const drawExtra = () => {
      if (!groupsOn()) { extra.replaceChildren(); return; }
      const rows = S.groups.map((g, i) => {
        const inp = h('input', { class: 'input', value: g.name, maxlength: 50, 'aria-label': `Name of group ${i + 1}` });
        const save = async () => {
          const name = inp.value.trim();
          if (name === g.name) return;
          try { S.groups = (await api('/groups/rename', { id: g.id, name })).groups; toast('Group renamed'); }
          catch (err) { toast(err.message); inp.value = g.name; }
        };
        inp.addEventListener('change', save);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
        const n = S.subs.filter(x => groupsOf(x.id).includes(g.id)).length;
        return h('div', { class: 'grow' }, inp, h('span', { class: 'meta' }, `${n} channel${n === 1 ? '' : 's'}`),
          h('button', { class: 'btn quiet gdel', 'aria-label': `Delete group ${g.name}`, title: 'Delete this group (its channels stay subscribed)', onclick: async () => {
            const r = await api('/groups/delete', { id: g.id });
            S.groups = r.groups; S.subs = r.subscriptions; S.settings = r.settings; drawExtra();
            toast(`The group “${g.name}” was deleted. Its channels are still subscribed.`, { label: 'Undo', run: async () => {
              const u = await api('/groups/undelete', r.removed); S.groups = u.groups; S.subs = u.subscriptions; drawExtra(); toast('Group is back');
            } });
          } }, icon('trash')));
      });
      const newInp = h('input', { class: 'input', maxlength: 50, placeholder: 'New group, e.g. Camping', 'aria-label': 'New group name' });
      const add = h('form', { class: 'add-row', onsubmit: async e => {
        e.preventDefault(); const name = newInp.value.trim(); if (!name) return;
        try { S.groups = (await api('/groups/add', { name })).groups; drawExtra(); toast(`Group “${name}” made`); } catch (err) { toast(err.message); }
      } }, newInp, h('button', { class: 'btn', type: 'submit' }, icon('plus'), 'Add group'));
      extra.replaceChildren(
        h('div', { class: 'row col' }, h('div', { class: 'l' }, h('div', {}, 'Your groups'),
          h('div', { class: 'd' }, S.groups.length ? 'To rename a group, edit its name. When you delete a group, its channels stay subscribed, and any channel that is in no other group becomes unassigned.' : 'There are no groups yet, so every channel is unassigned and shows in every list.')),
          rows.length ? h('div', { class: 'glist' }, rows) : null,
          S.groups.length > 1 ? h('p', { class: 'meta' }, 'The row at the top of Subscriptions shows the groups in this order. Drag them there to change it, or ',
            h('button', { class: 'linkish', type: 'button', onclick: sortGroupsAZ }, 'sort them A–Z'), '.') : null,
          add,
          h('p', { class: 'meta' }, 'To put channels into groups, use the ', h('a', { href: '/channels', 'data-link': true }, 'Channels page'), `. ${unassignedCount() === 1 ? 'One channel is' : `${unassignedCount().toLocaleString('en-US')} channels are`} unassigned.`)),
        sw('groupsShowUnassigned', 'Include unassigned channels when you pick a group', 'When you pick a group at the top of Subscriptions, Unassigned is ticked as well, so channels you have not sorted yet stay in view. To hide them, untick Unassigned there.'),
        sw('groupsOnCards', 'Show the group on video cards', 'A tag under each video in Subscriptions shows which groups its channel is in. Click the tag to change them.'));
    };
    drawExtra();
    // A new order (sorted here, or Undo in the toast) shows at once.
    const onList = () => { if (!extra.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') drawExtra(); };
    document.addEventListener('groups-list', onList);
    onLeave(() => document.removeEventListener('groups-list', onList));
    return h('section', {}, h('h2', {}, 'Groups'),
      h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, 'Use groups'),
        h('div', { class: 'd' }, 'Sort your channels into groups, such as camping, garage or news, and pick which ones Subscriptions shows. A channel can be in several groups. When this is off, Subscriptions shows one combined list, and your groups are kept for the next time you turn it on.')), toggle),
      extra);
  };

  // The VM's background checks always run (owner, Nov 28, 2026: that is how the app works).
  // Auto-refresh only decides whether the open Subscriptions page adds what they find by itself.
  // Kept short on purpose (owner, Nov 28): the 3-minute wait and the countdown explain themselves.
  const autoRow = sw('subsAutoRefresh', 'Auto-refresh Subscriptions page', 'When new videos arrive, the button on the Subscriptions page tells you they are waiting, and clicking it adds them. With Auto-refresh on, the Subscriptions page also updates itself.');
  const checkAll = checkAllRow();
  const resetRow = h('p', { class: 'meta sec-reset' });
  view.append(pageHead('sliders', 'Settings'), h('div', { class: 'settings' },
    // The usual order (owner, Dec 4, 2026, after trying layouts): Appearance first and open (the first
    // thing people set up), Search and sites, the two main pages (Home, then the three Subscriptions
    // boxes), Player, the finer details, Data; Updates last and fixed.
    section('Appearance', null,
      seg('theme', 'Theme', [['system', 'Match browser'], ['dark', 'Dark'], ['light', 'Light']], 'Match browser follows the dark or light setting of your browser or computer.'),
      palettes(),
      seg('viewType', 'Video layout', [['grid', 'Grid'], ['list', 'List']], 'Grid shows videos in rows of thumbnails. List shows one video per line, with its details beside the thumbnail.'),
      seg('cardSize', 'Thumbnail size', [['smaller', 'Smaller'], ['default', 'Default'], ['bigger', 'Bigger'], ['biggest', 'Biggest']], 'Bigger thumbnails fit fewer videos in each row, and the width of the window decides how many fit. Channel pictures on the Channels page change with this setting too, but Up Next keeps its own size.'),
      seg('landing', 'Open on', [['subscriptions', 'Subscriptions'], ['home', 'Home']], 'The page you see when you open the app.'),
      sw('showExplore', 'Explore page', 'Adds an Explore page with News, Sports, Live and Music from YouTube’s topic pages, which are the same for everyone in your region. When this is off, Explore is not in the side bar.'),
      regionRow(),
      sw('railLabels', 'Side bar labels', 'Shows the name of each page next to its icon in the side bar.'),
      sw('showRailAvatars', 'Channel pictures in the side bar', 'Shows the pictures of the channels you subscribe to under the side bar icons, so you can open a channel in one click.'),
      sw('markSubscribed', 'Mark subscribed channels', 'Shows a small icon after the channel name on every video from a channel you subscribe to.'),
      sw('calmTitles', 'Calm titles', 'Shows words written in ALL CAPS with only a capital first letter, and turns !!! or ??? into a single mark.')),
    // Other sites (owner, Nov 30, 2026): one switch each; their channels are added by pasting a link into the search bar.
    // Search and Sites in one box (owner, Dec 4, 2026): the search bar is also where other sites' links go.
    section('Search and sites', 'To follow a channel from Rumble, Odysee or BitChute, paste its link into the search bar and choose Subscribe on its page. Their videos join Subscriptions, and their picks can appear on Home. When a site is off, its channels and videos are hidden and not checked, but your subscriptions there are kept.',
      sw('rumble', 'Rumble'), sw('odysee', 'Odysee'), sw('bitchute', 'BitChute'),
      sw('searchSuggestions', 'Search suggestions', 'Shows YouTube’s suggested searches as you type. To get them, your VM sends what you type to YouTube.'),
      sw('rememberSearches', 'Remember searches', 'Your recent searches appear when you click into the empty search box. When you turn this off, the app also forgets the searches it has kept.'),
      h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, 'Clear search history')),
        h('button', { class: 'btn quiet', onclick: async () => { await api('/searches/clear', {}); toast('Search history cleared'); } }, icon('trash'), 'Clear'))),
    section('Home', 'Home shows the videos YouTube picks for this app, based on what you watch here.',
      h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, 'Start fresh'), h('div', { class: 'd' }, 'Makes YouTube forget what you have watched in this app. It is like clearing youtube.com’s data in your browser.')), h('button', { class: 'btn', onclick: () => freshBox.hidden = false }, icon('sparkle'), 'Start fresh')),
      freshBox, h('div', { style: null })),
    section('Subscriptions feed', 'Your VM checks your channels for new videos automatically, one at a time and spread out over the hour, so each site sees a light, steady visitor rather than a bot. Busy channels are checked more often than quiet ones, and the Channels page shows how often each one is checked.',
      autoRow,
      range('perChannel', 'Videos per channel', 1, 25, 'Subscriptions shows up to this many of each channel’s newest videos.'),
      select('maxAgeDays', 'Only show videos from the last', [[0, 'Any time'], [3, '3 days'], [7, 'week'], [14, '2 weeks'], [30, 'month'], [90, '3 months']], 'Older videos are left out of Subscriptions.'),
      checkAll),
    groupsSection(),
    section('Watched videos', null,
      seg('watched', 'Watched videos in Subscriptions', [['hide', 'Hide'], ['dim', 'Show dimmed']], 'A dimmed video has a thin bar along the bottom of its thumbnail that shows how much of it you have watched.'),
      sw('rememberHistory', 'Remember what I watch', 'Keeps a history of the videos you watch and how far you got. When this is off, new videos are not added to your history.'),
      sw('resume', 'Resume where I stopped', 'A video you have started opens at the point where you stopped watching it.')),
    section('Player', null,
      sw('theater', 'Theater mode', 'Makes the player as wide as the page, with Up Next below it.'),
      sw('autoplay', 'Start playing when a video opens'),
      sw('hoverPreview', 'Play videos on hover', 'When you rest the mouse on a thumbnail, the video plays there without sound, and clicking it opens the video at the point the preview reached. YouTube calls this inline playback. It does not work with Data saver on or on touch screens.', on => growRows(on)),
      growRow, growAfterRow,
      sw('autoplayNext', 'Play the next video when one ends', 'The app plays the first video in Up Next that you have not watched yet.'),
      // Data saver joined Player (owner, Dec 4, 2026): one switch, and most of what it changes is the player.
      sw('dataSaver', 'Data saver', 'Uses less data, for example on a phone’s mobile connection. Thumbnails are smaller, channel banners are left out, the next video never starts automatically, and the player is smaller, so YouTube usually picks a lower quality. To choose an exact quality in YouTube’s player, use its gear button. When this is off, theater mode comes back.')),
    section('Channel pages', 'Channel pages always have a Videos tab. The Shorts tab appears when Shorts is on under Show or hide.',
      sw('tabLive', 'Live tab', 'Shows a channel’s past and current live streams.'),
      sw('tabPlaylists', 'Playlists and Podcasts tabs', 'Shows a channel’s playlists and podcasts. When you play a playlist, each video leads on to the next.'),
      sw('tabPosts', 'Posts tab', 'Shows the posts a channel writes. You can read them, but not reply.'),
      sw('tabChannels', 'Channels tab', 'Shows the other channels that a channel lists on its page.')),
    section('Show or hide', 'Choose which details the app shows.',
      sw('showViews', 'View counts'),
      sw('showSubscribers', 'Subscriber counts'),
      sw('showLikes', 'Like counts', 'Shown on videos and on comments.'),
      sw('showShareActions', 'Site button on the watch page', 'The YouTube, Rumble, Odysee or BitChute button beside Save. Right-click it to copy the video’s link.'),
      sw('showDescription', 'Video descriptions'),
      sw('showComments', 'Comments'),
      sw('showUpNext', 'Up Next suggestions'),
      sw('showLiveChat', 'Live chat', 'Shows YouTube’s chat beside a live stream. Some channels turn their chat off.'),
      sw('showLive', 'Live streams'),
      sw('showUpcoming', 'Upcoming premieres'),
      sw('showMembersOnly', 'Members-only videos', 'Videos that only a channel’s paying members can watch, which YouTube marks “Members only” or “Members first”. When this is off, they are hidden everywhere, channel pages and playlists included.'),
      sw('showShorts', 'Shorts', 'Shows Shorts in Home, Up Next and search, and the Shorts tab on channel pages.')),
    // One box for both (owner, Dec 4, 2026): blocked channels and hidden title words.
    section('Blocked and hidden', 'Keeps videos you do not want to see out of the app, by channel or by words in their titles.',
      h('div', { class: 'row col' }, h('div', { class: 'l' }, h('div', {}, 'Blocked channels'), h('div', { class: 'd' }, 'Videos from these channels are hidden in Home, Up Next and search. To block a channel, use the Block button on its channel page or under one of its videos, or the ⋮ menu on any of its videos. Blocking a channel you subscribe to also unsubscribes you from it.')), blockedChips),
      h('div', { class: 'row col' }, h('div', { class: 'l' }, h('div', {}, 'Hide videos whose titles contain'), h('div', { class: 'd' }, 'Videos whose titles contain one of these words are hidden everywhere, Subscriptions included. To add several words at once, separate them with commas.')),
        h('form', { class: 'add-row', onsubmit: addWord }, wordInput, h('button', { class: 'btn', type: 'submit' }, 'Add')), wordChips)),
    section('Data', null,
      h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, 'Feed status'), h('div', { class: 'd' }, `You subscribe to ${shownSubs().length.toLocaleString('en-US')} channels${st.lastUpdated ? `, and the last check was ${ago(st.lastUpdated)}` : ''}.${st.pace ? ` By how busy they are: ${paceWords(st.pace)}.` : ''}${failing.length ? ` ${failing.length === 1 ? 'One channel' : `${failing.length} channels`} could not be read: ${failing.slice(0, 5).map(f => f.name).join(', ')}${failing.length > 5 ? ', and more' : ''}.` : ''}`))),
      ...dataRows()),
    resetRow,
    updatesBox,
    S.https.available ? notSecureBox() : null,
    h('p', { class: 'meta' }, `LibreHost YT ${S.version}`)));
  foldSections(view.querySelector('.settings'), resetRow);
}

// Settings sections that fold and move (owner, Dec 4, 2026). Each section shows its title and its
// opening paragraph; the arrow (or a click on the title) shows the rest. The dots at the right drag
// it to a new place (arrow keys on the dots work too). Updates stays last and always open
// (owner, Dec 4: it mostly runs by itself, and a bigger update is announced when the app opens).
// Which sections are open and their order are saved on the VM (settingsOpen, settingsOrder).
const secId = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function foldSections(box, end) {
  const secs = [...box.children].filter(el => el.tagName === 'SECTION' && !el.classList.contains('updates') && el.firstElementChild?.tagName === 'H2');
  const defaults = secs.map(el => secId(el.firstElementChild.textContent));
  // Boxes that were merged or renamed: a saved layout follows them (owner, Dec 4, 2026).
  const RENAMED = { search: 'search-and-sites', sites: 'search-and-sites', 'blocked-channels': 'blocked-and-hidden', 'hide-videos-whose-titles-contain': 'blocked-and-hidden' };
  const renamed = ids => [...new Set((ids || []).map(id => RENAMED[id] || id))];
  const open = new Set(renamed(S.settings.settingsOpen));
  const byId = new Map();
  secs.forEach((sec, i) => {
    const id = defaults[i], h2 = sec.firstElementChild, name = h2.textContent;
    const hint = h2.nextElementSibling?.classList.contains('hint') ? h2.nextElementSibling : null;
    const body = h('div', { class: 'sec-body', id: `sec-${id}` });
    body.append(...[...sec.children].filter(el => el !== h2 && el !== hint));
    const fold = h('button', { class: 'sec-fold', type: 'button', 'aria-controls': body.id }, icon('chevronDown'), name);
    const set = on => { body.hidden = !on; fold.setAttribute('aria-expanded', String(on)); sec.classList.toggle('sec-open', on); };
    set(open.has(id));
    fold.addEventListener('click', () => {
      const on = body.hidden; set(on);
      on ? open.add(id) : open.delete(id);
      saveSetting({ settingsOpen: [...open] });
    });
    const grip = h('button', { class: 'sec-grip', type: 'button', 'aria-label': `Move ${name}`, title: 'Drag to move this section' }, icon('grip'));
    h2.replaceChildren(fold);
    sec.replaceChildren(h('div', { class: 'sec-head' }, h2, grip), ...(hint ? [hint] : []), body);
    sec.dataset.sec = id;
    byId.set(id, sec);
    dragSection(sec, grip);
  });
  const list = () => [...box.querySelectorAll(':scope > section[data-sec]')];
  const order = () => list().map(el => el.dataset.sec);
  const save = () => saveSetting({ settingsOrder: order().join(',') === defaults.join(',') ? [] : order() });
  // Saved order first; a section that is not in it (a new one) keeps its usual neighbor.
  const arrange = saved => {
    const ids = saved.filter(id => byId.has(id));
    defaults.forEach((id, i) => { if (!ids.includes(id)) ids.splice(i === 0 ? 0 : ids.indexOf(defaults[i - 1]) + 1, 0, id); });
    ids.forEach(id => box.insertBefore(byId.get(id), end));
  };
  arrange(renamed(S.settings.settingsOrder));
  const resetBtn = h('button', { class: 'linkish', type: 'button', onclick: () => {
    const before = order(); arrange(defaults); save(); drawReset();
    toast('The sections are back in their usual order.', { label: 'Undo', run: () => { arrange(before); save(); drawReset(); } });
  } }, 'Reset the order');
  const drawReset = () => end.replaceChildren('To move a section, drag it by the grabber dots on its right.', ...(order().join(',') !== defaults.join(',') ? [' ', resetBtn] : []));
  drawReset();

  function dragSection(sec, grip) {
    // Up and down arrows on the dots move the section one place.
    grip.addEventListener('keydown', e => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const all = list(), i = all.indexOf(sec);
      if (e.key === 'ArrowUp' && i > 0) box.insertBefore(sec, all[i - 1]);
      else if (e.key === 'ArrowDown' && i < all.length - 1) box.insertBefore(sec, all[i + 1].nextElementSibling);
      else return;
      grip.focus(); sec.scrollIntoView({ block: 'nearest' }); save(); drawReset();
    });
    grip.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      try { grip.setPointerCapture(e.pointerId); } catch { /* the document listeners still follow */ }
      const before = order();
      let y = e.clientY, raf = 0;
      sec.classList.add('sec-dragging'); document.body.classList.add('sec-drag-on');
      // The section takes the place the pointer is over; near the window's top or bottom edge the page scrolls.
      const place = () => {
        let ref = end;
        for (const o of list()) { if (o === sec) continue; const r = o.getBoundingClientRect(); if (y < r.top + r.height / 2) { ref = o; break; } }
        if (sec.nextElementSibling !== ref) box.insertBefore(sec, ref);
      };
      const tick = () => {
        const edge = 70, h = window.innerHeight;
        const step = y < edge ? -Math.ceil((edge - y) / 5) : y > h - edge ? Math.ceil((y - (h - edge)) / 5) : 0;
        if (step) { window.scrollBy(0, step); place(); }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      const move = ev => { y = ev.clientY; place(); };
      const done = keep => {
        cancelAnimationFrame(raf);
        document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', cancel);
        document.removeEventListener('keydown', esc, true);
        sec.classList.remove('sec-dragging'); document.body.classList.remove('sec-drag-on');
        if (!keep) arrange(before);
        if (order().join(',') !== before.join(',')) { save(); drawReset(); }
      };
      const up = () => done(true), cancel = () => done(false);
      const esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); done(false); } };
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', cancel);
      document.addEventListener('keydown', esc, true);
    });
  }
}

// Settings → Subscriptions feed → "Force check all channels now" (owner, Nov 28, 2026; "Force" added Dec 4): rare on purpose.
// Every channel, one at a time, once a day; the page shows how long it takes and when it can be
// used again. The VM keeps the limit, so a restart or another browser doesn't reset it.
function checkAllRow() {
  const desc = h('div', { class: 'd' });
  const btn = h('button', { class: 'btn quiet', onclick: start }, icon('refresh'), 'Force check all now');
  const row = h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, 'Force check all channels now'), desc), btn);
  let timer = null;
  const later = ms => {
    const d = new Date(ms);
    const days = Math.round(dayNumber(d) - dayNumber(new Date()));
    const at = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short', ...zoneOpt() }).replace(/\bGMT(?=[+−-]|$)/, 'UTC').replace(/UTC-/, 'UTC−');
    return days <= 0 ? `at ${at}` : days === 1 ? `tomorrow at ${at}` : `on ${fmtDay(d)} at ${at}`;
  };
  function draw() {
    const st = S.feed || {};
    const n = shownSubs().length;
    const mins = Math.max(1, Math.ceil(n * (st.manualPerChannelMs || 4500) / 60000));
    const asked = ['youtube', ...OTHER_SITES].filter(k => shownSubs().some(s => siteOf(s.id) === k)).map(k => SITE_LABEL[k]);
    const what = `Asks ${listWords(asked.length ? asked : ['YouTube']).replace(/ or ([^,]+)$/, ' and $1')} about all ${n.toLocaleString('en-US')} of your channels now, one at a time, which takes about ${mins} minute${mins === 1 ? '' : 's'}. Many checks in a row are what YouTube watches for, so this can be used once a day. You rarely need it, because your channels are checked in the background anyway.`;
    if (st.running) {
      btn.disabled = true;
      desc.textContent = `Checking all your channels now: ${(st.done || 0).toLocaleString('en-US')} of ${(st.total || n).toLocaleString('en-US')} done. New videos go to Subscriptions as they are found.`;
    } else if ((st.nextManualAt || 0) > Date.now()) {
      btn.disabled = true;
      desc.textContent = `${what} It was last used less than a day ago and can be used again ${later(st.nextManualAt)}.`;
    } else {
      btn.disabled = !n;
      desc.textContent = n ? what : 'Subscribe to a channel first.';
    }
  }
  async function poll() {
    clearTimeout(timer);
    const st = await api('/feed/status').catch(() => null);
    if (!document.body.contains(row)) return;
    if (st) S.feed = st;
    draw();
    if (S.feed?.running) timer = setTimeout(poll, 3000);
  }
  async function start() {
    btn.disabled = true;
    const st = await api('/feed/refresh', {}).catch(err => { toast(err.message); return null; });
    if (st) S.feed = st;
    draw();
    if (st?.running) timer = setTimeout(poll, 3000);
  }
  draw(); poll();
  return row;
}

// "3 very busy (every 20 minutes), 36 busy (every hour), …" for Settings → Data (0.7.0 levels).
function paceWords(p) {
  const parts = [['verybusy', 'very busy', 'every 20 minutes'], ['busy', 'busy', 'every hour'], ['regular', 'regular', 'every 3 hours'], ['slow', 'slow', 'every 12 hours'], ['quiet', 'quiet', 'once a day']]
    .filter(([k]) => p[k]).map(([k, n, e]) => `${p[k].toLocaleString('en-US')} ${n} (checked ${e})`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] || 'none yet';
}

// ---------------- Updates (Settings → Updates, and the notes after an update) ----------------
// The nightly updater runs as root on the VM (installer/librehost-yt-update.mjs); the page only
// shows what it last did and asks it to check or install (server/updates.js).
// Every clock time is shown in the VM's own time zone, the one its nightly jobs follow (the
// installer asks for it; owner, Nov 28). The browser's zone is never used, and the zone's
// short name always follows the time.
const zoneOpt = () => {
  const z = S.timeZone;
  if (!z) return {};
  try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return { timeZone: z }; } catch { return {}; }
};
// "Central Time (UTC−6)" or "UTC", for the Settings line about the VM's clock.
function zoneWords() {
  const z = S.timeZone || 'UTC';
  if (/^(UTC|Etc\/UTC|GMT|Etc\/GMT)$/.test(z)) return 'UTC';
  const part = (style) => { try { return new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: style }).formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value || ''; } catch { return ''; } };
  const name = part('longGeneric') || z.replace(/_/g, ' ');
  const off = part('shortOffset').replace(/^GMT/, 'UTC').replace('-', '−');
  return off && off !== name ? `${name} (${off === 'UTC' ? 'UTC' : off})` : name;
}
const fmtDay = d => d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', ...zoneOpt() });
// The calendar day of a moment in the VM's zone, as a number of days, so "today" and
// "yesterday" follow that zone too.
const dayNumber = d => Date.parse(new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', ...zoneOpt() }).format(d)) / 86400000;
// True when version a is newer than version b ("0.4.10" > "0.4.9").
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
// What the updater last found, minus anything this copy already has (someone may have run
// the installer by hand since the last check).
const offered = st => (st?.available && newer(st.available.version, S.version) ? st.available : null);
// When an update happened, with the exact time and its zone: "at 3:13 AM CST" (today),
// "yesterday at 3:13 AM CST" or "on November 26 at 9:13 AM UTC". Not "last night" (owner,
// Nov 28): an install started by hand at 4:41 AM was called "last night".
function whenWords(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const days = Math.round(dayNumber(new Date()) - dayNumber(d));
  // Browsers name zones without a short name "GMT+9"; the app says UTC everywhere.
  const at = `at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short', ...zoneOpt() }).replace(/\bGMT(?=[+−-]|$)/, 'UTC').replace(/UTC-/, 'UTC−')}`;
  if (days === 0) return at;
  if (days === 1) return `yesterday ${at}`;
  return `on ${fmtDay(d)} ${at}`;
}
const timeWords = whenWords;

// Asks the server until the updater has finished (it writes a new status when done). The app
// restarts during an install, so failed requests in between are expected.
async function waitForUpdater(before, onTick) {
  const until = Date.now() + 20 * 60000;
  while (Date.now() < until) {
    await new Promise(ok => setTimeout(ok, 2500));
    let u;
    try { u = await api('/updates'); } catch { onTick(null); continue; }
    onTick(u);
    if (!u.pending && u.status?.checkedAt && u.status.checkedAt !== before) return u;
  }
  return null;
}

function updatesSection(sw) {
  const u = () => S.updates;
  const wrap = h('section', { class: 'updates' });
  const SWITCH_TEXT = 'Every night, the app checks GitHub for a newer version. Small updates that fix problems (for example, 0.4.1 to 0.4.2) install automatically, and the app tells you about them afterwards. Bigger updates with new features (for example, 0.4 to 0.5) wait until you choose to install them here. When this is off, the app does not check at all. The check sends nothing about you to GitHub, although GitHub does see this machine’s internet address.';
  let busy = '', confirmFor = '';
  const toggle = sw('autoUpdate', 'Install small updates automatically', SWITCH_TEXT);
  toggle.querySelector('.switch').addEventListener('click', () => setTimeout(draw, 0));

  const statusLine = () => {
    const st = u().status;
    if (busy) return busy;
    if (!st) return s().autoUpdate ? 'Not checked yet. The first check runs tonight.' : 'Not checked yet.';
    const checked = st.checkedAt ? ` Last checked ${timeWords(st.checkedAt)}.` : '';
    switch (st.result) {
      case 'updated': return `Updated from ${st.last?.from || 'the version before'} to ${st.last?.to || S.version} ${whenWords(st.last?.at)}.${checked}`;
      case 'current':
        if (st.failed && st.failed.version === offered(st)?.version) return `The update to ${st.failed.version} did not work ${whenWords(st.failed.at)}, so the app stayed on ${S.version}. It waits for a newer version, and you can try again below.${checked}`;
        return offered(st) ? `A newer version is available (see below).${checked}` : `This is the newest version.${checked}`;
      case 'off': return 'Automatic updates are off, so the app does not check for them. Check now checks once.';
      case 'failed': case 'error': return `${st.message}${st.result === 'error' ? '' : checked}`;
      default: return checked.trim();
    }
  };

  const draw = () => {
    const st = u().status;
    const rows = [h('h2', {}, 'Updates')];
    if (u().mode === 'managed') {
      const m = u().managed || {};
      const pill = h('span', { class: 'managed-pill', title: m.note || 'Updates for this copy are made by hand.' },
        m.icon ? h('img', { src: '/managed-icon.svg', alt: '' }) : null, m.label || 'Managed');
      if (m.color) pill.style.setProperty('--pill', m.color);
      rows.push(h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, 'Install small updates automatically'),
        h('div', { class: 'd' }, m.note || 'Updates for this copy are made by hand, so it does not update itself.')), pill));
      rows.push(h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, `Version ${S.version}`))));
      return wrap.replaceChildren(...rows);
    }
    if (u().mode !== 'auto') {
      rows.push(h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, `Version ${S.version}`),
        h('div', { class: 'd' }, 'This copy was not installed with the installer, so it cannot update itself. To update it, run install.sh from a newer release.'))));
      return wrap.replaceChildren(...rows);
    }
    rows.length = 0; // the heading and the switch stay put (keyboard focus); the rest is redrawn
    const check = h('button', { class: 'btn quiet', disabled: !!busy || u().pending, onclick: () => ask('check') }, icon('refresh'), 'Check now');
    rows.push(h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, `Version ${S.version}`), h('div', { class: 'd', role: 'status' }, statusLine())), check));
    // The VM's clock decides when the night work happens (owner, Nov 28). The installer asks for
    // it on a first install; dpkg-reconfigure tzdata changes it later.
    rows.push(h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, 'Time zone'),
      h('div', { class: 'd' }, `Your VM’s clock is set to ${zoneWords()}. Updates install around 3 a.m. and the VM restarts at 4 a.m. when an update needs it, both by this clock, and the app shows every time in this zone. To change it, run `, h('code', { class: 'cmd' }, 'sudo dpkg-reconfigure tzdata'), ' on the VM.'))));

    if (st?.result === 'updated' && st.last?.to === S.version && st.last.notes?.length) {
      rows.push(h('div', { class: 'row col' }, h('div', { class: 'l' }, h('div', {}, `What changed in ${st.last.to}`),
        h('ul', { class: 'update-list' }, st.last.notes.map(n => h('li', {}, n))))));
    }
    // Shown when there's something the switch won't install (a bigger version, or any one while
    // the switch is off).
    const a = offered(st);
    if (a && (!a.small || !s().autoUpdate || st.failed?.version === a.version)) {
      const kind = a.small ? 'This small update fixes problems or makes small improvements.' : 'This bigger update adds new features. Read what’s new before you install it.';
      rows.push(h('div', { class: 'row' }, h('div', { class: 'l' }, h('div', {}, `Version ${a.version} is available`), h('div', { class: 'd' }, kind)),
        h('div', { class: 'btns' },
          a.url ? h('a', { class: 'btn quiet', href: a.url, target: '_blank', rel: 'noopener' }, icon('external'), 'What’s new') : null,
          h('button', { class: 'btn primary', disabled: !!busy || u().pending, onclick: () => { confirmFor = a.version; draw(); } }, `Install ${a.version}`))));
      if (confirmFor === a.version) {
        rows.push(h('div', { class: 'confirm' },
          h('span', {}, `The app downloads version ${a.version} from GitHub and installs it. The app restarts once, which takes about a minute, and your subscriptions, history and settings are kept. If the new version does not start, the app goes back to ${S.version} automatically.`),
          h('button', { class: 'btn primary', onclick: () => { confirmFor = ''; ask('install', a.version); } }, `Install ${a.version}`),
          h('button', { class: 'btn quiet', onclick: () => { confirmFor = ''; draw(); } }, 'Cancel')));
      }
    }
    if (!wrap.contains(toggle)) wrap.replaceChildren(h('h2', {}, 'Updates'), toggle, rest);
    rest.replaceChildren(...rows);
  };
  const rest = h('div', { class: 'rest' });
  const s = () => S.settings;

  async function ask(action, version) {
    const before = u().status?.checkedAt || '';
    busy = action === 'install' ? `Installing ${version}. This takes a minute or two, and the app restarts once…` : 'Checking…';
    draw();
    try { S.updates = await api(`/updates/${action}`, action === 'install' ? { version } : {}); } catch (err) { busy = ''; draw(); toast(err.message); return; }
    const done = await waitForUpdater(before, x => { if (x) S.updates = x; });
    busy = '';
    if (!done) { draw(); toast('The updater has not finished yet. Look here again in a few minutes.'); return; }
    S.updates = done;
    // After an install the page still runs the old code: offer the reload right here.
    if (done.status?.installed && done.status.installed !== S.version) {
      draw();
      rest.append(h('div', { class: 'confirm' }, h('span', {}, `Version ${done.status.installed} is installed. Reload the page to use it.`),
        h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Reload')));
      return;
    }
    draw();
  }
  draw();
  return wrap;
}

// After an automatic update: one short note on the next visit, until it is closed.
function updatedNote() {
  const st = S.updates?.status, last = st?.last;
  if (!last || last.to !== S.version || S.settings.updateSeen === last.to) return;
  if (!last.at || Date.now() - Date.parse(last.at) > 14 * 86400000) return;
  const notes = last.notes || [];
  const note = h('div', { class: 'https-note update-done', role: 'status' }, icon('check'),
    h('span', {}, h('strong', {}, last.asked ? `LibreHost YT was updated to ${last.to} ${whenWords(last.at)}.` : `LibreHost YT updated itself to ${last.to} ${whenWords(last.at)}.`),
      notes.length ? h('ul', { class: 'update-list' }, notes.slice(0, 4).map(n => h('li', {}, n)), notes.length > 4 ? h('li', {}, `And ${notes.length - 4} more (see What changed).`) : null)
        : last.asked ? '' : ' It has small fixes and improvements.'),
    last.url ? h('a', { class: 'btn quiet', href: last.url, target: '_blank', rel: 'noopener' }, 'What changed') : null,
    h('button', { class: 'btn quiet', 'aria-label': 'Close', title: 'Close', onclick: () => { note.remove(); saveSetting({ updateSeen: last.to }).catch(() => {}); } }, icon('x')));
  $('.main').insertBefore(note, $('#view'));
}

// A newer version that the switch won't install (a bigger one, or any one while the switch is
// off): a bar on every page, once per version, with Install now right in it. Installing is
// always the user's choice and always asks once more first (owner, Nov 27).
function offerNote() {
  const a = S.updates?.mode === 'auto' && offered(S.updates.status);
  if (!a || (a.small && S.settings.autoUpdate) || S.settings.updateOfferSeen === a.version) return;
  const note = h('div', { class: 'https-note', role: 'status' });
  const close = (remember = true) => h('button', { class: 'btn quiet', 'aria-label': 'Close', title: remember ? 'Not now (shows again when a newer version is out)' : 'Close',
    onclick: () => { note.remove(); if (remember) saveSetting({ updateOfferSeen: a.version }).catch(() => {}); } }, icon('x'));
  const whatsNew = () => (a.url ? h('a', { class: 'btn quiet', href: a.url, target: '_blank', rel: 'noopener' }, 'What’s new') : null);
  const show = (...kids) => note.replaceChildren(...kids);
  const offer = () => show(icon('sparkle'),
    h('span', {}, h('strong', {}, `LibreHost YT ${a.version} is available.`), a.small ? ' It is a small update that fixes problems or makes small improvements.' : ' It has new features.'),
    whatsNew(),
    h('button', { class: 'btn primary', onclick: confirm }, 'Install now'),
    close());
  const confirm = () => show(icon('sparkle'),
    h('span', {}, `The app downloads version ${a.version} from GitHub and installs it. The app restarts once, which takes about a minute, and your subscriptions, history and settings are kept. If the new version does not start, the app goes back to ${S.version} automatically.`),
    h('button', { class: 'btn primary', onclick: install }, `Install ${a.version}`),
    h('button', { class: 'btn quiet', onclick: offer }, 'Cancel'));
  async function install() {
    show(icon('refresh'), h('span', {}, h('strong', {}, `Installing ${a.version}.`), ' This takes a minute or two, and the app restarts once. You can keep using it in the meantime.'));
    const before = S.updates.status?.checkedAt || '';
    try { S.updates = await api('/updates/install', { version: a.version }); } catch (err) { show(icon('x'), h('span', {}, err.message), close(false)); return; }
    const done = await waitForUpdater(before, x => { if (x) S.updates = x; });
    if (!done) { show(icon('clock'), h('span', {}, 'The update has not finished yet. Look in Settings → Updates in a few minutes.'), close(false)); return; }
    S.updates = done;
    if (done.status?.installed === a.version) {
      show(icon('check'), h('span', {}, h('strong', {}, `Version ${a.version} is installed.`), ' Reload the page to use it.'),
        h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Reload'));
    } else {
      show(icon('x'), h('span', {}, done.status?.message || `Version ${a.version} could not be installed. Settings → Updates says more.`), close(false));
    }
  }
  offer();
  $('.main').insertBefore(note, $('#view'));
}

// ---------------- HTTPS: the install's self-signed certificate ----------------
// On plain HTTP a red bar stays at the top (it can't be closed): Switch to HTTPS opens the
// same page over HTTPS, where the browser warns once about the self-signed certificate.
// Over HTTPS the bar never shows.
const httpsUrl = () => `https://${location.hostname}${location.pathname}${location.search}`;
const onHttp = () => location.protocol === 'http:' && S.https.available;

// Which browser family is reading: it decides where certificate authorities live.
function whichSystem() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return /Firefox\//.test(ua) ? 'android-firefox' : 'android';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Windows/.test(ua)) return 'windows';
  if (/Macintosh/.test(ua)) return 'mac';
  return 'linux';
}
// Looks like the address bar's warning, so people recognize it there (owner, Nov 26).
const notSecurePill = () => h('span', { class: 'ns-pill' }, icon('shieldOff'), 'Not secure');
const caName = () => S.https.caName || 'LibreHost YT Local Certificate Authority';
const CA_SHORT = 'LibreHost YT Local Certificate Authority';

// Adding and removing the local authority, per browser family. [title, where it lives, add steps, remove steps, shortcut]
const CA_STEPS = {
  firefox: ['Firefox, LibreWolf and other Firefox-based browsers', 'Each of these browsers keeps its own list, on every system.', [
    'Download the authority (button above).',
    'Paste the shortcut below into the address bar. It opens Settings at the right spot. (Or open Settings and type certificates into “Find in Settings”.)',
    'Click View Certificates… A separate window opens.',
    'Click the Authorities tab → Import… (at the bottom) → choose librehost-yt-local-ca.crt.',
    'Tick “Trust this CA to identify websites” → OK.',
    'Reload the app’s HTTPS page. If it still shows “Not secure”, quit the browser completely (every window) and open it again. Some setups, such as a hardened LibreWolf, only pick up the authority after a restart.'],
    ['Paste the shortcut into the address bar → View Certificates… → Authorities.', `Find LibreHost YT → ${CA_SHORT} → Delete or Distrust…`], 'about:preferences#connectionSecurity'],
  linux: ['Chrome, Chromium and Brave on Linux', 'These keep their own list on Linux.', [
    'Download the authority. Chrome says it can’t be downloaded securely: that’s expected on a plain-HTTP page. Click the downloads button next to the address bar, then Keep.',
    'Paste the shortcut below into the address bar (or Settings → Privacy and security → Security → Manage certificates).',
    'In the left column, under Local certificates, click Installed by you. (Not “Your certificates”: that’s a different kind.)',
    'Under Trusted certificates, click Import and choose librehost-yt-local-ca.crt.',
    'Quit the browser completely (every window) and open it again, then open the app’s HTTPS page.'],
    ['Paste the shortcut into the address bar.', `Next to ${CA_SHORT}, click the trash icon.`], 'chrome://certificate-manager/localcerts/usercerts'],
  windows: ['Windows (Chrome, Edge, Brave)', 'These browsers share Windows’ own list: adding it once covers all of them on this computer.', [
    'Download the authority and open the file.',
    'Install Certificate… → Current User → Next.',
    '“Place all certificates in the following store” → Browse… → Trusted Root Certification Authorities → OK → Next → Finish.',
    'Answer Yes to the security question, then restart the browser.'],
    ['Start menu → type “Manage user certificates” and open it.', `Trusted Root Certification Authorities → Certificates → right-click ${CA_SHORT} → Delete.`]],
  mac: ['Mac (Safari, Chrome, Edge, Brave)', 'These browsers share the Mac’s Keychain: adding it once covers all of them on this Mac.', [
    'Download the authority and double-click it: Keychain Access adds it to the login keychain.',
    `In Keychain Access, double-click ${CA_SHORT}.`,
    'Open Trust → “When using this certificate”: Always Trust. Close the window and enter your Mac password.',
    'Restart the browser.'],
    ['Open Keychain Access → login keychain → Certificates.', `Right-click ${CA_SHORT} → Delete.`]],
  ios: ['iPhone and iPad', 'Once covers the whole device. Open this page in Safari.', [
    'Tap Download → Allow. iOS says “Profile Downloaded”.',
    `Settings → Profile Downloaded (or General → VPN & Device Management) → ${CA_SHORT} → Install, and enter your passcode.`,
    `Then Settings → General → About → Certificate Trust Settings → turn on ${CA_SHORT}.`],
    [`Settings → General → VPN & Device Management → ${CA_SHORT} → Remove Profile.`]],
  android: ['Android (Chrome)', 'Once covers the whole phone. Menus differ a little between phone makers.', [
    'Download the authority.',
    'Settings → Security (or Security & privacy) → More security settings → Encryption & credentials → Install a certificate → CA certificate.',
    'Tap Install anyway, then choose librehost-yt-local-ca.crt from Downloads.'],
    ['Settings → Security → Encryption & credentials → User credentials (or Trusted credentials → User).', `Tap ${CA_SHORT} → Remove.`]],
  'android-firefox': ['Android (Firefox)', 'Add it to Android first, then let Firefox use it.', [
    'Do the Android (Chrome) steps.',
    'In Firefox: Settings → About Firefox → tap the Firefox logo five times.',
    'Back in Settings → Secret Settings → turn on “Use third party CA certificates”.'],
    ['Remove it from Android (Android steps).']],
};
// Browsers can't link to their own settings, so shortcuts come with a Copy button.
const shortcut = addr => h('span', { class: 'addr' }, h('code', {}, addr), h('button', { class: 'btn quiet', onclick: () => copyText(addr) }, icon('link'), 'Copy'));

function warningExplained() {
  const host = location.hostname, names = S.https.names || [];
  const mine = CA_STEPS[whichSystem()];
  return h('div', { class: 'why' },
    h('p', {}, h('strong', {}, 'Made for your own network only. '), 'LibreHost YT has no login, so it belongs on a VM or Raspberry Pi inside your home network, behind your router, never on the open internet. (It refuses visitors from outside your network.) Inside your network, plain HTTP works fine. HTTPS adds encryption, which helps on Wi-Fi, and makes Copy link work.'),
    h('p', {}, h('strong', {}, 'Why the warning? '), 'Your app’s certificate is signed by the ', h('strong', {}, CA_SHORT), '. Your installer created it on this machine, for your home network only. Big providers like Let’s Encrypt only issue certificates for public websites, not for apps inside a home network. Your browser doesn’t know your local authority yet, so it warns you once. The connection is encrypted either way.'),
    h('p', {}, 'On the warning page, choose to continue:'),
    h('ul', {},
      h('li', {}, h('strong', {}, 'Firefox, LibreWolf: '), 'Advanced… → Accept the Risk and Continue'),
      h('li', {}, h('strong', {}, 'Chrome, Edge, Brave, Chromium: '), 'Advanced → Proceed to ', host, ' (unsafe)'),
      h('li', {}, h('strong', {}, 'Safari: '), 'Show Details → visit this website')),
    h('p', { class: 'heads' }, h('strong', {}, 'Good to know: '), 'your browser will still show ', notSecurePill(), ' next to the address. That’s your browser being careful, which is its job; the connection is encrypted all the same. Some browsers forget your choice after a while and warn again: continue again. ',
      'Your certificate renews itself automatically about every two years', S.https.renewsAt ? [' (next around ', h('strong', {}, new Date(S.https.renewsAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })), ')'] : null,
      '. Your browser may warn once more then: continue again. If you added the LibreHost YT Local Certificate Authority, you won’t notice anything.'),
    h('div', { class: 'opt' },
      h('p', {}, h('strong', {}, 'Want ', notSecurePill(), ' gone? (optional) '), 'Add the ', h('strong', {}, CA_SHORT), ' to your browser. From then on, that browser trusts your app fully: no warning, no ', notSecurePill(), '. It isn’t a global authority: it can only vouch for addresses inside your home network, never for websites on the internet, and it exists only on your machine.'),
      h('p', {}, 'Browsers keep their own lists of authorities they trust, so it may need adding more than once:'),
      h('ul', {},
        h('li', {}, h('strong', {}, 'Firefox, LibreWolf: '), 'each browser has its own list, on every system.'),
        h('li', {}, h('strong', {}, 'Chrome, Edge, Brave on Windows or Mac: '), 'they share the computer’s list, so once covers them all.'),
        h('li', {}, h('strong', {}, 'Chrome, Chromium, Brave on Linux: '), 'their own list.'),
        h('li', {}, h('strong', {}, 'iPhone, Android: '), 'once for the whole phone.')),
      h('p', {}, h('a', { class: 'btn', href: '/certificate', 'data-link': true }, icon('lock'), 'Show me how')),
      h('p', { class: 'meta' }, 'You can remove it at any time. ', h('strong', {}, `In ${mine[0].split(' (')[0]}: `), mine[3].join(' '), mine[4] ? [' Shortcut: ', shortcut(mine[4])] : null)),
    names.length && !names.includes(host) ? h('p', { class: 'meta' }, `The certificate does not list “${host}”, so the warning also mentions the name. Continuing is still fine, or use one of: ${names.join(', ')}.`) : null,
    S.https.fingerprint ? h('p', { class: 'meta' }, 'To compare (optional): the authority’s SHA-256 fingerprint is ', h('code', {}, S.https.fingerprint), '. The installer printed the same.') : null);
}

// "Show me how": download the local authority, steps for this browser first, then the others.
function viewCertificate(view) {
  const head = pageHead('lock', 'Remove “Not secure” (optional)'); // plain words for the tab title
  put(head.querySelector('h1'), icon('lock'), 'Remove ', notSecurePill(), ' (optional)');
  view.append(head);
  if (!S.https.available) { view.append(h('div', { class: 'empty' }, h('p', {}, 'This install has no certificate authority of its own. The installer sets one up.'))); return; }
  const sys = whichSystem();
  const steps = (key, open) => {
    const [title, where, add, remove, addr] = CA_STEPS[key];
    const body = [h('p', { class: 'meta' }, where), h('ol', {}, add.map(x => h('li', {}, x))),
      addr ? h('p', { class: 'addr-row' }, 'Shortcut, paste into the address bar: ', shortcut(addr)) : null,
      h('p', {}, h('strong', {}, 'To remove it later: '), remove.join(' '), ' Then reload the app. You may need to quit the browser completely and open it again before the change takes effect.')];
    return open ? [h('h2', {}, `Steps for ${title}`), ...body] : h('details', {}, h('summary', {}, title), body);
  };
  // Chrome and Firefox hold a download from a plain-HTTP page; name their button.
  // Yellow heads-up under the download button: the held download and the restart every
  // browser needs before the authority takes effect (owner, Nov 26). Only Chrome-type
  // browsers hold a download from a plain-HTTP page (Chromium, Nov 24); Firefox and
  // LibreWolf save it right away (owner's test, Nov 26), so they don't get that part.
  const chromeType = ['windows', 'linux'].includes(sys) || (sys === 'mac' && /Chrome\//.test(navigator.userAgent));
  const held = h('div', { class: 'heads' },
    location.protocol === 'http:' && chromeType ? h('p', {}, h('strong', {}, 'Heads-up: your browser may hold the download'), ' because this page uses a plain HTTP connection. If it does, click the downloads button next to the address bar, then ', h('strong', {}, 'Keep'), '.') : null,
    h('p', {}, h('strong', {}, 'After adding the authority, reload the app’s HTTPS page. '), 'If it still shows ', notSecurePill(), ', quit your browser completely (every window) and open it again. Some browsers only pick up the authority after a restart.'));
  view.append(h('div', { class: 'settings cert' },
    h('section', {},
      h('p', {}, 'Your app’s certificate is signed by the ', h('strong', {}, caName()), ', made by your installer on this machine for your home network only. Add it to a browser once, and that browser trusts your app fully: no warning, no ', notSecurePill(), '. It can only vouch for addresses inside your home network, never for websites on the internet. You can remove it at any time (steps below).'),
      h('p', {}, h('a', { class: 'btn primary', href: '/certificate.crt', download: 'librehost-yt-local-ca.crt' }, 'Download the authority')),
      held,
      S.https.fingerprint ? h('p', { class: 'meta' }, 'To be sure the file is your own install’s: its SHA-256 fingerprint is ', h('code', {}, S.https.fingerprint),
        ' (Chrome shows it as ', h('code', {}, S.https.fingerprint.replace(/:/g, '').toLowerCase()), '). The installer printed the same.') : null,
      h('p', { class: 'meta' }, 'The file is only the public part, so it is harmless to keep or to delete once it has been added.')),
    h('section', {}, steps(sys, true), sys === 'android-firefox' ? steps('android', false) : null),
    h('section', {}, h('h2', {}, 'Other browsers and devices'),
      Object.keys(CA_STEPS).filter(k => k !== sys && k !== 'android-firefox').map(k => steps(k, false))),
    h('p', {}, h('a', { href: location.protocol === 'http:' ? httpsUrl().replace(/\/certificate$/, '/') : '/', 'data-link': location.protocol === 'http:' ? null : true }, location.protocol === 'http:' ? 'Open the HTTPS address' : 'Back to the app'))));
}

// Did this browser add the local authority? The check port has a certificate of its own,
// so it loads only then (a click-through covers just the main address). Asked once per page
// load; anything unexpected counts as "not added", the safe answer.
let trustCheck = null;
function authorityTrusted() {
  if (!S.https.available) return Promise.resolve(false);
  if (!trustCheck) trustCheck = (async () => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
    try { await fetch(`https://${location.hostname}:${S.https.checkPort || 8443}/healthz`, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal }); return true; }
    catch { return false; } finally { clearTimeout(t); }
  })();
  return trustCheck;
}

function httpBar() {
  if (!onHttp() || $('.http-bar')) return;
  const why = warningExplained(); why.hidden = true;
  const whyBtn = h('button', { class: 'linkish', 'aria-expanded': 'false', onclick: () => { why.hidden = !why.hidden; whyBtn.setAttribute('aria-expanded', String(!why.hidden)); } }, 'Why the warning?');
  let msg;
  const bar = h('div', { class: 'http-bar', role: 'note' },
    h('div', { class: 'line' }, icon('lock'),
      msg = h('span', {}, h('strong', {}, 'You are using a plain HTTP connection.'), ' Switch to HTTPS to encrypt the connection between your browser and your app. Your browser will show a warning the first time.'),
      h('a', { class: 'btn primary', href: httpsUrl(), onclick: e => { e.currentTarget.href = httpsUrl(); } }, 'Switch to HTTPS'),
      whyBtn),
    why);
  $('.main').insertBefore(bar, $('#view'));
  authorityTrusted().then(ok => { if (ok) put(msg, h('strong', {}, 'You are using a plain HTTP connection.'), ' This browser already trusts your app, so you can switch to HTTPS without any warning.'); });
}

// The last thing in Settings (owner, Nov 26): someone on an HTTPS bookmark never sees the
// red bar again, so "Want Not secure gone?" stays findable here, on HTTP and HTTPS. Opens the
// same explanation as the bar.
function notSecureBox() {
  const why = warningExplained(); why.hidden = true;
  const https = location.protocol === 'https:';
  const btn = h('button', { class: 'ns-toggle', 'aria-expanded': 'false', onclick: () => {
    why.hidden = !why.hidden; btn.setAttribute('aria-expanded', String(!why.hidden));
  } }, icon('lock'), h('span', {}, h('strong', {}, 'Want ', notSecurePill(), ' gone?')), icon('chevronDown'));
  const box = h('div', { class: 'http-bar ns-box' }, h('div', { class: 'line' }, btn,
      https ? null : h('a', { class: 'btn primary', href: httpsUrl() }, 'Switch to HTTPS')),
    why);
  // This browser added the authority: a calm box offering to remove it instead.
  authorityTrusted().then(ok => {
    if (!ok) return;
    const mine = CA_STEPS[whichSystem()];
    const steps = h('div', { class: 'why', hidden: true },
      h('p', {}, h('strong', {}, `To remove it from ${mine[0].split(' (')[0]}: `), mine[3].join(' ')),
      mine[4] ? h('p', {}, 'Shortcut, paste into the address bar: ', shortcut(mine[4])) : null,
      h('p', {}, 'Then reload this page. You may need to quit the browser completely (every window) and open it again before the change takes effect; some browsers only let go of the authority after a restart, and until then they can fail to download or load parts of the app.'),
      h('p', { class: 'meta' }, 'Afterwards this browser shows the one-time warning and ', notSecurePill(), ' again, like any browser that hasn’t added it. ', h('a', { href: '/certificate', 'data-link': true }, 'Steps for other browsers')));
    const t = h('button', { class: 'ns-toggle', 'aria-expanded': 'false', onclick: () => {
      steps.hidden = !steps.hidden; t.setAttribute('aria-expanded', String(!steps.hidden));
    } }, icon('check'), h('span', {}, h('strong', {}, `This browser trusts the ${CA_SHORT}.`), ' Want to remove it?'), icon('chevronDown'));
    box.className = 'ns-box ns-ok';
    put(box, h('div', { class: 'line' }, t, https ? null : h('a', { class: 'btn primary', href: httpsUrl() }, 'Switch to HTTPS')), steps);
  });
  return box;
}

// After the local authority was renewed (every 20 years): browsers that had the old one
// added warn once. Shown for 60 days, until closed in this browser.
function caRenewedNote() {
  const d = S.https.caRenewedAt;
  if (!d || Date.now() - Date.parse(d) > 60 * 86400000) return;
  try { if (localStorage.getItem('yt-ca-renewed') === d) return; } catch { /* storage blocked */ }
  const when = new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  const note = h('div', { class: 'https-note', role: 'note' }, icon('lock'),
    h('span', {}, h('strong', {}, `Your LibreHost YT Local Certificate Authority was renewed on ${when}.`), ' If you added the old one to a browser, that browser warns once: add the new one, and remove the old one (it has the older year in its name).'),
    h('a', { class: 'btn primary', href: '/certificate', 'data-link': true }, 'Show me how'),
    h('button', { class: 'btn quiet', 'aria-label': 'Close', title: 'Close (in this browser)', onclick: () => { try { localStorage.setItem('yt-ca-renewed', d); } catch { /* blocked */ } note.remove(); } }, icon('x')));
  $('.main').insertBefore(note, $('#view'));
}

// A data file that couldn't be read when the app started (power cut, full disk): it was kept
// aside and the app started that part empty. Say so on every page until the app restarts.
function damagedNote() {
  if (!S.damaged?.length) return;
  const NAMES = { subscriptions: 'subscriptions', history: 'watch history', settings: 'settings', blocked: 'blocked channels', saved: 'saved videos', groups: 'groups', searches: 'recent searches', feed: 'stored videos', related: 'Home suggestions', visitor: 'Home’s YouTube identity' };
  const list = S.damaged.map(d => NAMES[d.name] || d.name).join(', ');
  $('.main').insertBefore(h('div', { class: 'https-note damaged-note', role: 'alert' }, icon('x'),
    h('span', {}, h('strong', {}, `Some of your data could not be read: ${list}.`), ` The app started that part empty and kept the damaged file in its data folder (${S.damaged.map(d => d.kept).join(', ')}). To bring your data back, use Settings → Data → Restore from a copy with a copy you downloaded earlier. The app also keeps its own copies from before imports and restores, in the copies folder inside its data folder.`)), $('#view'));
}

// ---------------- New version installed: offer a reload ----------------
// The page keeps running the code it loaded. After an update on the server it asks, when
// you move to another page or come back to the tab (never on a timer, at most every 30 s),
// whether the install changed, and then only shows a bar: it never reloads by itself.
let buildAsked = 0, buildBar = null, buildHidden = '';
async function checkBuild() {
  if (!S.build || buildBar || Date.now() - buildAsked < 30000) return;
  buildAsked = Date.now();
  let now;
  try { now = (await api('/build')).build; } catch { return; } // server restarting: next time
  if (!now || now === S.build || now === buildHidden) return;
  buildBar = h('div', { class: 'https-note update-note', role: 'status' }, icon('refresh'),
    h('span', {}, h('strong', {}, 'A new version of LibreHost YT is installed'), '. Reload to get it.'),
    h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Reload'),
    h('button', { class: 'btn quiet', 'aria-label': 'Not now', title: 'Not now (this shows again after the next update)', onclick: () => { buildHidden = now; buildBar.remove(); buildBar = null; } }, icon('x')));
  $('.main').insertBefore(buildBar, $('#view'));
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkBuild(); });

// ---------------- start ----------------
(async function start() {
  try {
    await loadState();
  } catch (err) {
    $('#view').replaceChildren(errorBox(err, () => location.reload()));
    return;
  }
  // A brand-new install picks its region from the browser's language (en-US → US), else US.
  if (S.fresh) {
    let region = 'US';
    for (const l of navigator.languages || [navigator.language]) {
      try { const r = new Intl.Locale(l).maximize().region; if (r && REGIONS.includes(r)) { region = r; break; } } catch { /* odd tag */ }
    }
    try { await saveSetting({ region }); S.fresh = false; } catch { /* next visit tries again */ }
  }
  drawRail();
  route();
  httpBar();
  caRenewedNote();
  damagedNote();
  updatedNote();
  offerNote();
})();
