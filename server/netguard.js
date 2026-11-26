// Local networks only, with no override (project owner, Nov 24, 2026).
// The app has no login, so it refuses to serve:
//   - any visitor whose address isn't private (checked by address, not by the
//     name typed in the address bar), so a router port forward fails;
//   - everyone, while this machine itself has a public IPv4 address.
// nginx enforces the same ranges in front; this is the second lock.
// Honest limit: it stops accidents, not a determined person.
import os from 'node:os';

export function parseV4(ip) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip || '');
  if (!m) return null;
  const b = m.slice(1).map(Number);
  return b.every(x => x <= 255) ? b : null;
}

// "::ffff:192.168.1.5" (how Node shows IPv4 on a dual-stack socket) -> "192.168.1.5"
export function unmap(ip) { return String(ip || '').replace(/^::ffff:/i, '').replace(/%.*$/, ''); }

export function isLoopback(ip) {
  const a = unmap(ip);
  const v4 = parseV4(a);
  return v4 ? v4[0] === 127 : a === '::1';
}

// Private ranges a visitor may come from: 10/8, 172.16/12, 192.168/16,
// IPv6 fc00::/7 (local) and fe80::/10 (link-local). Not loopback, not 100.64/10.
export function isPrivateVisitor(ip) {
  const a = unmap(ip);
  const v4 = parseV4(a);
  if (v4) return v4[0] === 10 || (v4[0] === 172 && v4[1] >= 16 && v4[1] <= 31) || (v4[0] === 192 && v4[1] === 168);
  const first = parseInt((a.split(':')[0] || ''), 16);
  if (!a.includes(':') || !Number.isFinite(first)) return false;
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80;
}

// An IPv4 address of this machine counts as public unless it's private,
// loopback, link-local (169.254/16) or shared/CGNAT (100.64/10, e.g. Tailscale),
// none of which the internet can reach. IPv6 isn't counted: nginx listens on
// IPv4 only, so a global IPv6 address (common on home networks) can't reach it.
export function isPublicOwnV4(ip) {
  const v4 = parseV4(ip);
  if (!v4) return false;
  if (isPrivateVisitor(ip) || v4[0] === 127 || v4[0] === 0) return false;
  if (v4[0] === 169 && v4[1] === 254) return false;
  if (v4[0] === 100 && v4[1] >= 64 && v4[1] <= 127) return false;
  if (v4[0] >= 224) return false; // multicast/reserved, never a host address
  return true;
}

export function ownAddresses(ifaces = os.networkInterfaces()) {
  const out = [];
  for (const list of Object.values(ifaces)) for (const x of list || []) if (x.family === 'IPv4' || x.family === 4) out.push(x.address);
  return out;
}

const state = { publicAddress: '', checkedAt: 0, timer: null };

export function checkOwn(ifaces) {
  let list;
  try { list = ownAddresses(ifaces); }
  catch (err) {
    // Can't read the addresses (e.g. a sandbox without netlink): keep the last result,
    // never crash. The installer already refused public addresses, and nginx and the
    // visitor check still apply.
    console.error(`netguard: could not read this machine's addresses: ${err.message}`);
    return state.publicAddress;
  }
  state.publicAddress = list.find(isPublicOwnV4) || '';
  state.checkedAt = Date.now();
  if (state.publicAddress) console.error(`netguard: this machine has a public address (${state.publicAddress}); serving only the "local networks only" page`);
  return state.publicAddress;
}

export function start() {
  checkOwn();
  if (!state.timer) { state.timer = setInterval(() => checkOwn(), 3 * 60 * 1000); state.timer.unref(); }
}

export function publicAddress() { return state.publicAddress; }

// Who is connecting. Behind nginx the socket is loopback and nginx's X-Real-IP
// names the visitor; a client-sent X-Forwarded-For is never trusted.
export function visitor(req) {
  const peer = unmap(req.socket.remoteAddress);
  if (isLoopback(peer) && req.headers['x-real-ip']) return unmap(String(req.headers['x-real-ip']).trim());
  return peer;
}

// production: only private visitors. Development (no NODE_ENV=production):
// also loopback, so `node server/main.js` on a laptop works at localhost.
export function allowed(req, production = process.env.NODE_ENV === 'production') {
  if (state.publicAddress) return { ok: false, why: 'public-machine' };
  const ip = visitor(req);
  if (isPrivateVisitor(ip)) return { ok: true, ip };
  if (!production && isLoopback(ip) && !req.headers['x-real-ip']) return { ok: true, ip };
  return { ok: false, why: 'visitor', ip };
}

// Which names the app answers to (bug hunt, Nov 26): its addresses, names without a dot,
// private-style names, and the names on its certificate. Any other name could be a website
// using "DNS rebinding" (pointing its own name at this machine to reach the app from the
// owner's browser), so it's refused. Private names can't be borrowed that way.
const PRIVATE_SUFFIX = /\.(lan|home\.arpa|local|internal|localhost)$/;
export function hostAllowed(hostHeader, known = []) {
  const host = String(hostHeader || '').trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (!host) return true; // an HTTP/1.0 request without a name: answered by address
  if (/^\[[0-9a-f:.]+\]$/.test(host) || parseV4(host)) return true;
  if (!host.includes('.')) return true;
  if (PRIVATE_SUFFIX.test(host)) return true;
  return known.includes(host);
}

export function refusalPage(why, host = '') {
  if (why === 'name') {
    const safe = String(host).replace(/[^\w.:\[\]-]/g, '').slice(0, 100);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>LibreHost YT</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:36rem;margin:15vh auto;padding:0 1.25rem;color:#222;background:#fafafa}@media(prefers-color-scheme:dark){body{color:#eee;background:#111}}h1{font-size:1.3rem}code{font-size:.95em}</style></head>
<body><h1>Unknown name</h1><p>LibreHost YT does not answer to the name <code>${safe}</code>. It only answers to its own address and to private names, such as names ending in <code>.lan</code>, <code>.home.arpa</code> or <code>.local</code>. This keeps websites from reaching it under a borrowed name.</p><p>Open it by its address, or point a private name at it, for example <code>tube.lan</code>.</p></body></html>`;
  }
  const msg = why === 'public-machine'
    ? 'This machine has a public internet address, so LibreHost YT has switched itself off. It has no login, so it only runs inside your own network (behind your home router).'
    : 'LibreHost YT only works inside your own network.';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>LibreHost YT</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:36rem;margin:15vh auto;padding:0 1.25rem;color:#222;background:#fafafa}@media(prefers-color-scheme:dark){body{color:#eee;background:#111}}h1{font-size:1.3rem}</style></head>
<body><h1>Local networks only</h1><p>${msg}</p></body></html>`;
}
