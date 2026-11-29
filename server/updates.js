// Settings → Updates: what the nightly updater (installer/librehost-yt-update.mjs, run by
// root from systemd) last did, and a way to ask it to check now or install a newer version.
// The app itself never replaces its own files: it runs as a locked-down user. It only drops a
// small request file into its data folder, which systemd watches (librehost-yt-update.path).
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';

const STATUS = process.env.LIBREHOST_YT_UPDATE_STATUS || '/var/lib/librehost-yt-updates/status.json';
const UPDATER = process.env.LIBREHOST_YT_UPDATER || '/usr/local/lib/librehost-yt/update.mjs';
// A copy that is updated by hand (the project owner's own) has this file instead of the switch.
const MANAGED = process.env.LIBREHOST_YT_MANAGED || '/etc/librehost-yt/managed.json';
export const MANAGED_ICON = path.join(path.dirname(MANAGED), 'managed-icon.svg');
const REQUEST = () => path.join(store.DATA_DIR, 'update-request');

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');

// One release note, short enough for the note at the top of the page: whole sentences up to
// about `max` characters (What changed has the rest). A first sentence that is too long by
// itself, or text cut mid-word by an older updater (which kept only 300 characters), ends at
// a word with "…", never in the middle of a word (owner, Nov 29, 2026).
export function brief(v, max = 260) {
  const t = text(v, 4000).replace(/\s+/g, ' ');
  if (!t) return '';
  const parts = t.split(/(?<=[.!?][)"”’]?)\s+(?=[A-Z0-9"“‘(`])/);
  const whole = p => /[.!?][)"”’]?$/.test(p);
  let out = '';
  for (const p of parts) {
    if (!whole(p) || (out && out.length + 1 + p.length > max)) break;
    if (!out && p.length > max) break;
    out = out ? `${out} ${p}` : p;
  }
  if (out) return out;
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const at = cut.lastIndexOf(' ', max);
  return `${(at > max / 2 ? cut.slice(0, at) : cut.slice(0, max)).replace(/[\s,;:–—-]+$/, '')}…`;
}

function managed() {
  let m;
  try { m = JSON.parse(fs.readFileSync(MANAGED, 'utf8')); } catch (err) { return err.code === 'ENOENT' ? null : { label: 'Managed', color: '', note: '', icon: false }; }
  return {
    label: text(m?.label, 30) || 'Managed',
    color: /^#[0-9a-f]{6}$/i.test(m?.color || '') ? m.color : '',
    note: text(m?.note, 300),
    icon: fs.existsSync(MANAGED_ICON),
  };
}

// Only what the page shows, checked, so a damaged status file can't break Settings.
function status() {
  let s;
  try { s = JSON.parse(fs.readFileSync(STATUS, 'utf8')); } catch { return null; }
  const ver = v => (VERSION.test(v || '') ? v : '');
  const when = v => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : '');
  const url = v => (typeof v === 'string' && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/tag\/v[\d.]+$/.test(v) ? v : '');
  return {
    checkedAt: when(s.checkedAt),
    result: ['current', 'updated', 'failed', 'off', 'error', 'managed'].includes(s.result) ? s.result : '',
    message: text(s.message, 400),
    installed: ver(s.installed),
    available: s.available && ver(s.available.version) ? { version: s.available.version, small: !!s.available.small, url: url(s.available.url) } : null,
    last: s.last && ver(s.last.to) ? { from: ver(s.last.from), to: s.last.to, at: when(s.last.at), small: !!s.last.small, asked: s.last.how === 'asked', url: url(s.last.url),
      notes: Array.isArray(s.last.notes) ? s.last.notes.map(n => brief(n)).filter(Boolean).slice(0, 12) : [] } : null,
    failed: s.failed && ver(s.failed.version) ? { version: s.failed.version, at: when(s.failed.at), message: text(s.failed.message, 300) } : null,
  };
}

// mode: 'managed' (pill instead of the switch), 'auto' (the updater is installed), or
// 'unavailable' (not installed with the installer, e.g. a test run on a laptop).
export function info() {
  const m = managed();
  const pending = fs.existsSync(REQUEST());
  if (m) return { mode: 'managed', managed: m, status: null, pending: false };
  return { mode: fs.existsSync(UPDATER) ? 'auto' : 'unavailable', status: status(), pending };
}

let askedAt = 0;
// What the buttons ask for. The updater installs a version only if GitHub itself lists it as
// newer, so this can't be used to install anything else.
export function ask(action, version) {
  const i = info();
  if (i.mode === 'managed') throw Object.assign(new Error('Updates for this copy are made by hand.'), { status: 409 });
  if (i.mode !== 'auto') throw Object.assign(new Error('This copy was not installed with the installer, so it cannot update itself.'), { status: 409 });
  if (Date.now() - askedAt < 20000) throw Object.assign(new Error('The updater was asked a moment ago. Wait for it to finish.'), { status: 429 });
  let req = { action: 'check' };
  if (action === 'install') {
    if (!VERSION.test(String(version || ''))) throw Object.assign(new Error('That is not a version number.'), { status: 400 });
    req = { action: 'install', version };
  }
  fs.mkdirSync(store.DATA_DIR, { recursive: true, mode: 0o700 });
  const tmp = `${REQUEST()}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(req), { mode: 0o600 });
  fs.renameSync(tmp, REQUEST());
  askedAt = Date.now();
  return info();
}
