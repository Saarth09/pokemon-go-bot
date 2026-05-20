import fs from 'fs';
import path from 'path';


export function ensureDir(dir) {
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}


export function cleanDir(dir) {
if (fs.existsSync(dir)) {
for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
}
}


export async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
