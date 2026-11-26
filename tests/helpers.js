// Each test file gets its own empty data folder before any server module loads.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
export const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'librehost-yt-test-'));
process.env.LIBREHOST_YT_DATA = dataDir;
process.on('exit', () => fs.rmSync(dataDir, { recursive: true, force: true }));
