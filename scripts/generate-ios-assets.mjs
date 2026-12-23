/**
 * Genererer ressurser for @capacitor/assets:
 *   resources/icon.png   – 1024x1024, fullblekk (ingen alpha), for iOS-ikoner
 *   resources/splash.png – 2732x2732, mørk bakgrunn med sentrert logo
 * Kjøres med: node scripts/generate-ios-assets.mjs
 */
import sharp from 'sharp';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svgSource = await readFile(join(root, 'public', 'icon.svg'), 'utf8');

// Full-blekk-versjon (fjerna avrunder hjørner) for iOS-ikon uden alpha
const fullBleedSvg = svgSource.replace(' rx="112"', '');
// Avrunda versjon (med alpha) for splash
const roundedSvg = svgSource;

await mkdir(join(root, 'resources'), { recursive: true });

// 1024x1024 ikon uden alpha (iOS-krav)
const iconPng = await sharp(Buffer.from(fullBleedSvg), { density: 300 })
  .resize(1024, 1024)
  .flatten({ background: '#4e1f26' })
  .png()
  .toBuffer();
await writeFile(join(root, 'resources', 'icon.png'), iconPng);
console.log('Opprettet resources/icon.png (1024x1024)');

// Splash: 2732x2732, stone-950-bakgrunn, avatarert logo sentrert
const logo = await sharp(Buffer.from(roundedSvg), { density: 300 })
  .resize(760, 760)
  .png()
  .toBuffer();
const splash = await sharp({
  create: { width: 2732, height: 2732, channels: 4, background: { r: 12, g: 10, b: 9, alpha: 1 } },
})
  .composite([{ input: logo, gravity: 'center' }])
  .png()
  .toBuffer();
await writeFile(join(root, 'resources', 'splash.png'), splash);
console.log('Opprettet resources/splash.png (2732x2732)');