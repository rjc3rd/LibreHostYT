// Small JSON-file store. Every collection is one file in the data folder,
// written atomically (temp file + rename) so a crash never leaves half a file.
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.LIBREHOST_YT_DATA || path.resolve('var');

const cache = new Map();
const timers = new Map();

function file(name) { return path.join(DATA_DIR, `${name}.json`); }

// Files that couldn't be read at start: kept aside, never overwritten (bug hunt, Nov 26).
// Before, the next save replaced a damaged file with an empty list, losing it for good.
export const damaged = [];

export function load(name, fallback) {
  if (cache.has(name)) return cache.get(name);
  let value = fallback;
  try {
    value = JSON.parse(fs.readFileSync(file(name), 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') {
      const kept = `${name}.json.damaged-${new Date().toISOString().replace(/[:.]/g, '-')}`;
      try { fs.renameSync(file(name), path.join(DATA_DIR, kept)); } catch { /* still carry on */ }
      damaged.push({ name, kept });
      console.error(`store: could not read ${name}.json (${err.message}); kept it as ${kept} and started ${name} empty`);
    }
  }
  cache.set(name, value);
  return value;
}

export function save(name, value) {
  cache.set(name, value);
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const target = file(name);
  const tmp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(tmp, target);
}

// Coalesce frequent writes (progress pings, feed refreshes) into one write.
export function saveSoon(name, value, delay = 2000) {
  cache.set(name, value);
  if (timers.has(name)) return;
  const t = setTimeout(() => { timers.delete(name); save(name, cache.get(name)); }, delay);
  t.unref?.(); // never what keeps the process alive; stopping the app writes it (flushAll)
  timers.set(name, t);
}

export function flushAll() {
  for (const [name, t] of timers) { clearTimeout(t); save(name, cache.get(name)); }
  timers.clear();
}
