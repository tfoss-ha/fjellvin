/**
 * Genererer PNG-ikoner fra public/icon.svg med sharp.
 * Kjøres med: node scripts/generate-icons.mjs
 */
import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = await readFile(join(root, 'public', 'icon.svg'));

const targets = [
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
];

for (const t of targets) {
  const png = await sharp(svg, { density: 300 })
    .resize(t.size, t.size)
    .png()
    .toBuffer();
  await writeFile(join(root, 'public', t.name), png);
  console.log(`Opprettet public/${t.name} (${t.size}x${t.size})`);
}