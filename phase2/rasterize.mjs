import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sharp = require('/home/hamzah/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');

const dir = path.join(import.meta.dirname, 'diagrams');
const files = (await fs.readdir(dir)).filter(f => f.endsWith('.svg')).sort();
for (const file of files) {
  await sharp(path.join(dir, file), { density: 144 }).png().toFile(path.join(dir, file.replace('.svg', '.png')));
}
console.log(`Rasterized ${files.length} SVG figures at 2x resolution.`);
