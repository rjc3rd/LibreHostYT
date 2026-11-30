#!/usr/bin/env node
// LibreHost YT updater. Runs as root from systemd (librehost-yt-update.service), started by
// its nightly timer or by the app's "Check now" / "Install" buttons (a request file the app
// writes into its data folder, watched by librehost-yt-update.path).
//
// What it does:
//   - asks GitHub for the list of released versions (one request, no account);
//   - installs a newer small version (same first two numbers: 0.4.1 -> 0.4.3) by itself,
//     when the "Install small updates automatically" switch in Settings is on;
//   - only reports a bigger version (0.5.0); that one installs when someone presses
//     Install in Settings;
//   - saves a copy of the app's data first (with the app stopped), installs by running the new
//     release's own install.sh, and goes back to the version that worked, together with that
//     copy of the data, when the new one doesn't start;
//   - writes what happened to /var/lib/librehost-yt-updates/status.json for the app to show.
//
// The app (an unprivileged user) can only ask for a check or for the version that GitHub
// itself lists as newest. Where the code comes from is fixed here, never read from the app.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HOME = 'https://github.com/rjc3rd/LibreHostYT';
const REPO = new URL(HOME).pathname.slice(1);
const OPT = '/opt/librehost-yt';
const DATA = '/var/lib/librehost-yt';
const ETC = '/etc/librehost-yt';
const STATE_DIR = '/var/lib/librehost-yt-updates';
const CACHE = '/var/cache/librehost-yt-update';
// Copies of the data made right before each update (owner, Nov 30, 2026): a new version that
// changed the data and then failed must not leave the older one with data it can't read.
export const BACKUPS = '/var/backups/librehost-yt-updates';
const ASIDE = `${DATA}.after-failed-update`;
export const REQUEST = path.join(DATA, 'update-request');
export const STATUS = path.join(STATE_DIR, 'status.json');
export const MANAGED = path.join(ETC, 'managed.json');

// ---------------- pure parts (tested in tests/updates.test.js) ----------------
export function parseVersion(v) {
  const m = /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(String(v || '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
export function compare(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}
const vstr = p => p.join('.');

// From GitHub's tag names: the newest small update (same first two numbers) and the newest
// version of all. Tags that aren't plain vX.Y.Z (test tags, "release-…") are ignored.
export function pick(installed, tagNames) {
  const cur = parseVersion(installed);
  if (!cur) return { small: null, newest: null };
  const versions = [...new Set((tagNames || []).filter(t => /^v\d/.test(String(t))).map(parseVersion).filter(Boolean).map(vstr))]
    .filter(v => compare(v, vstr(cur)) > 0).sort(compare);
  const small = versions.filter(v => { const p = parseVersion(v); return p[0] === cur[0] && p[1] === cur[1]; }).pop() || null;
  return { small, newest: versions.pop() || null };
}

// The release notes for every version after `from`, up to and including `to`, from a
// release's CHANGES.md ("## 0.4.1 (…)" headings, "- " items). At most 12 items, kept whole up to
// 1,000 characters; the app shortens them to whole sentences for its note (owner, Nov 29, 2026).
export function notesBetween(md, from, to) {
  const out = [];
  let take = false;
  for (const line of String(md || '').split('\n')) {
    const head = /^##\s+v?(\d+\.\d+\.\d+)\b/.exec(line);
    if (head) { take = compare(head[1], from) > 0 && compare(head[1], to) <= 0; continue; }
    const item = /^\s*[-*]\s+(.+)/.exec(line);
    if (take && item) out.push(item[1].trim().replace(/\s+/g, ' ').slice(0, 1000));
    else if (take && out.length && /^\s{2,}\S/.test(line)) out[out.length - 1] = `${out[out.length - 1]} ${line.trim()}`.slice(0, 1000);
  }
  return out.slice(0, 12);
}

// Names of the data copies, e.g. data-20261130T191935Z-before-0.9.0.tar.gz (time first, so they
// sort by age). Returns the ones to delete: all but the newest `keep`.
export function copiesToDelete(names, keep = 2) {
  const ours = (names || []).filter(n => /^data-\d{8}T\d{6}Z-before-\d{1,4}\.\d{1,4}\.\d{1,4}\.tar\.gz$/.test(n)).sort();
  return ours.slice(0, Math.max(0, ours.length - keep));
}
export const copyName = (when, from) => `data-${when.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}-before-${from}.tar.gz`;

// The switch in Settings. Missing or unreadable settings mean the default: on.
export function switchOn(settingsText) {
  try { const s = JSON.parse(settingsText); return s && typeof s === 'object' && 'autoUpdate' in s ? s.autoUpdate !== false : true; } catch { return true; }
}

// What the app asked for: {action: 'check'} or {action: 'install', version: 'x.y.z'}.
export function readRequest(text) {
  try {
    const r = JSON.parse(text);
    if (r?.action === 'install' && parseVersion(r.version)) return { action: 'install', version: vstr(parseVersion(r.version)) };
  } catch { /* an empty or odd file is just a check */ }
  return { action: 'check' };
}

// ---------------- the job ----------------
function readText(f) { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } }
function log(msg) { console.log(msg); }

// Only for testing on a machine of your own: /etc/librehost-yt/update-source.conf (root's file)
// can point the updater at another server ("tags=<url>" and "archive=<url ending in />").
function sources() {
  const conf = Object.fromEntries((readText(path.join(ETC, 'update-source.conf')) || '').split('\n')
    .map(l => /^\s*(tags|archive)\s*=\s*(https?:\/\/\S+)\s*$/.exec(l)).filter(Boolean).map(m => [m[1], m[2]]));
  return {
    tags: conf.tags || `https://api.github.com/repos/${REPO}/tags?per_page=100`,
    archive: conf.archive || `${HOME}/archive/refs/tags/`,
  };
}

async function fetchTags(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'librehost-yt-updater', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} when asked for the list of versions`);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error('GitHub sent a list of versions the updater could not read');
  return list.map(t => t?.name).filter(x => typeof x === 'string');
}

function installedVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(OPT, 'current', 'package.json'), 'utf8')).version; } catch { return null; }
}

function writeStatus(st) {
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o755 });
  const tmp = `${STATUS}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(st, null, 2)}\n`, { mode: 0o644 });
  fs.renameSync(tmp, STATUS);
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
  if (r.error) throw r.error;
  return r;
}

// Stops the app (so everything it keeps in memory is written) and packs its data folder. When
// that fails (a full disk, say), the app is started again and nothing else happens.
function saveData(from) {
  fs.mkdirSync(BACKUPS, { recursive: true, mode: 0o700 });
  fs.chmodSync(BACKUPS, 0o700);
  run('systemctl', ['stop', 'librehost-yt.service']);
  const file = path.join(BACKUPS, copyName(new Date(), from));
  const part = `${file}.part`;
  const r = run('tar', ['-czf', part, '-C', DATA, '.']);
  if (r.status !== 0) {
    fs.rmSync(part, { force: true });
    run('systemctl', ['start', 'librehost-yt.service']);
    const why = /No space/i.test(r.stderr || '') ? 'the disk is full' : (r.stderr || '').trim().split('\n').pop().slice(0, 200);
    throw new Error(`a copy of your data could not be made before the update (${why})`);
  }
  fs.chmodSync(part, 0o600);
  fs.renameSync(part, file);
  for (const old of copiesToDelete(fs.readdirSync(BACKUPS))) fs.rmSync(path.join(BACKUPS, old), { force: true });
  log(`Saved a copy of the data: ${file}`);
  return file;
}

// Puts the copy back with the app stopped. The data the failed version left is kept aside in
// one folder (the newest only) for a closer look, and removed after the next good update.
function restoreData(file) {
  const fresh = `${DATA}.restore`;
  fs.rmSync(fresh, { recursive: true, force: true });
  fs.mkdirSync(fresh, { mode: 0o700 });
  const r = run('tar', ['-xzf', file, '-C', fresh, '--same-owner', '--same-permissions']);
  if (r.status !== 0) { fs.rmSync(fresh, { recursive: true, force: true }); throw new Error(`the copy could not be unpacked (${(r.stderr || '').trim().slice(0, 200)})`); }
  fs.rmSync(ASIDE, { recursive: true, force: true });
  fs.renameSync(DATA, ASIDE);
  fs.renameSync(fresh, DATA);
  log(`Put the data back from ${file}; the failed version's data is in ${ASIDE}`);
}

async function healthy(version, seconds = 40) {
  for (let i = 0; i < seconds; i++) {
    try {
      const r = await fetch('http://127.0.0.1:8080/healthz', { signal: AbortSignal.timeout(3000) });
      if (r.ok && (await r.json()).version === version) return true;
    } catch { /* not up yet */ }
    await new Promise(ok => setTimeout(ok, 1000));
  }
  return false;
}

// Download, check, install. Throws with a plain message when anything is wrong; goes back to
// the release that ran before when the new one was switched on but doesn't work.
async function install(version, src) {
  const work = path.join(CACHE, `v${version}`);
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true, mode: 0o700 });
  try {
    const res = await fetch(`${src.archive}v${version}.tar.gz`, { headers: { 'User-Agent': 'librehost-yt-updater' }, signal: AbortSignal.timeout(600000) })
      .catch(err => { throw new Error(`the download of version ${version} did not work (${err.name === 'TimeoutError' ? 'it took too long' : 'GitHub could not be reached'})`); });
    if (!res.ok) throw new Error(`the download of version ${version} failed (GitHub answered ${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100000 || buf.length > 300 * 1024 * 1024) throw new Error(`the download of version ${version} has an unexpected size (${buf.length} bytes)`);
    const tgz = path.join(work, 'release.tar.gz');
    fs.writeFileSync(tgz, buf, { mode: 0o600 });
    const unpack = path.join(work, 'files');
    fs.mkdirSync(unpack);
    const t = run('tar', ['-xzf', tgz, '-C', unpack, '--no-same-owner', '--no-same-permissions']);
    if (t.status !== 0) throw new Error(`the download of version ${version} could not be unpacked (${(t.stderr || '').trim().slice(0, 200)})`);
    const top = fs.readdirSync(unpack);
    if (top.length !== 1) throw new Error(`the download of version ${version} does not have the expected layout`);
    const dir = path.join(unpack, top[0]);
    let pkg;
    try { pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch { throw new Error(`the download of version ${version} has no readable package.json`); }
    if (pkg.name !== 'librehost-yt' || pkg.version !== version) throw new Error(`the download says it is ${pkg.name} ${pkg.version}, not librehost-yt ${version}`);
    for (const f of ['install.sh', 'server/main.js', 'public/index.html', 'node_modules/youtubei.js']) {
      if (!fs.existsSync(path.join(dir, f))) throw new Error(`the download of version ${version} is missing ${f}`);
    }
    const notes = readText(path.join(dir, 'CHANGES.md'));

    const previous = fs.realpathSync(path.join(OPT, 'current'));
    const from = JSON.parse(fs.readFileSync(path.join(previous, 'package.json'), 'utf8')).version;
    const copy = saveData(from);
    log(`Installing ${version} (running ${path.join(dir, 'install.sh')} --auto-update)`);
    const r = run('bash', [path.join(dir, 'install.sh'), '--auto-update'], { cwd: dir, timeout: 15 * 60000, stdio: ['ignore', 'pipe', 'pipe'] });
    process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
    // The installer's own reason, unless it only repeats that the app did not start.
    let tail = (`${r.stdout || ''}${r.stderr || ''}`.replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n').filter(l => /^Stopped:/.test(l)).pop() || '')
      .replace(/^Stopped:\s*/, '').replace(/\s*\([^)]*above\)/, '').replace(/\.$/, '');
    if (/did not start/i.test(tail)) tail = '';
    if (r.status !== 0 || !(await healthy(version))) {
      // Go back: the data as it was and the code the app ran before, then a restart.
      let back = false, dataBack = false;
      try {
        run('systemctl', ['stop', 'librehost-yt.service']);
        try { restoreData(copy); dataBack = true; } catch (err) { log(`Putting the data back failed: ${err.message} (the copy is ${copy})`); }
        if (fs.realpathSync(path.join(OPT, 'current')) !== previous && fs.existsSync(previous)) {
          fs.symlinkSync(previous, path.join(OPT, 'current.back'));
          fs.renameSync(path.join(OPT, 'current.back'), path.join(OPT, 'current'));
        }
        run('systemctl', ['restart', 'librehost-yt.service']);
        back = await healthy(from);
      } catch (err) { log(`Going back failed: ${err.message}`); }
      throw Object.assign(new Error(tail ? `the installer stopped: ${tail}` : `version ${version} did not start`), { ran: true, back, dataBack, copy });
    }
    fs.rmSync(ASIDE, { recursive: true, force: true });
    return { notes };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

export async function main() {
  const now = () => new Date().toISOString();
  const old = (() => { try { return JSON.parse(readText(STATUS)); } catch { return {}; } })() || {};
  const req = fs.existsSync(REQUEST) ? readRequest(readText(REQUEST)) : null;
  try { fs.rmSync(REQUEST, { force: true }); } catch { /* the path unit would start us again; harmless */ }
  const installed = installedVersion();
  const base = { checkedAt: now(), installed, last: old.last || null, available: null, failed: old.failed || null };

  if (fs.existsSync(MANAGED)) {
    writeStatus({ ...base, result: 'managed', message: 'Updates for this copy are made by hand, so the updater does nothing here.' });
    log('Managed copy: nothing to do.');
    return 0;
  }
  if (!installed) { writeStatus({ ...base, result: 'error', message: 'The installed version could not be read.' }); return 1; }
  const on = switchOn(readText(path.join(DATA, 'settings.json')));
  if (!on && !req) {
    writeStatus({ ...base, result: 'off', available: old.available || null, message: 'Automatic updates are off, so the app did not check.' });
    log('Switched off in Settings: not checking.');
    return 0;
  }

  const src = sources();
  let found;
  try { found = pick(installed, await fetchTags(src.tags)); } catch (err) {
    const why = err.name === 'TimeoutError' ? 'GitHub did not answer in time' : err.cause ? 'GitHub could not be reached (check this machine’s internet connection)' : err.message;
    writeStatus({ ...base, result: 'error', available: old.available || null, message: `The check did not work: ${why}. The next check is tomorrow night.` });
    log(`Check failed: ${err.message}`);
    return 1;
  }
  const releaseUrl = v => `${HOME}/releases/tag/v${v}`;

  // What to install now: a small update when the switch is on; anything GitHub lists as newer
  // when someone pressed Install for exactly that version.
  let target = null, why = '';
  if (req?.action === 'install' && (req.version === found.newest || req.version === found.small)) { target = req.version; why = 'asked'; }
  else if (on && found.small) { target = found.small; why = 'auto'; }
  if (req?.action === 'install' && !target) log(`Install of ${req.version} was asked for, but GitHub does not list it as newer.`);

  // An automatic update that failed is not tried again every night: only a newer one is.
  if (target && why === 'auto' && old.failed?.version === target) {
    log(`${target} failed before; waiting for a newer one.`);
    target = null;
  }

  let result = 'current', message = '', last = base.last, failed = base.failed;
  if (target) {
    try {
      const { notes } = await install(target, src);
      last = { from: installed, to: target, at: now(), how: why, small: why === 'auto' || (found.small === target), notes: notesBetween(notes, installed, target), url: releaseUrl(target) };
      failed = null;
      result = 'updated'; message = `Updated from ${installed} to ${target}.`;
      log(message);
    } catch (err) {
      failed = { version: target, at: now(), message: err.message, back: !err.ran || !!err.back };
      result = 'failed';
      const data = err.dataBack ? ' with your data as it was before the update' : err.ran ? `, but your data could not be put back by itself (a copy from before the update is in ${err.copy})` : '';
      message = `The update to ${target} did not work: ${err.message}. ${!err.ran ? `Nothing was changed, and ${installed} keeps running.` : err.back ? `The app went back to ${installed}${data}, and it keeps running.` : `Going back to ${installed} did not work either; run the installer from a release by hand${err.dataBack ? '' : ` (a copy of your data from before the update is in ${err.copy})`}.`}`;
      log(message);
    }
  }
  const nowInstalled = installedVersion() || installed;
  const left = pick(nowInstalled, [found.newest, found.small].filter(Boolean).map(v => `v${v}`));
  const avail = left.newest ? { version: left.newest, small: !!left.small && left.small === left.newest, url: releaseUrl(left.newest) } : null;
  writeStatus({ ...base, installed: nowInstalled, result, message, last, failed, available: avail });
  return result === 'failed' ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.getuid?.() !== 0) { console.error('The updater runs as root (from systemd: systemctl start librehost-yt-update).'); process.exit(1); }
  main().then(code => process.exit(code), err => { console.error(err.stack || err.message); process.exit(1); });
}
