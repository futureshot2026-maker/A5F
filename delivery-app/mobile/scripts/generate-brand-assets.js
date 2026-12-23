#!/usr/bin/env node
/**
 * Generates the Elak / إلك store/app assets in mobile/assets from a hand-written
 * SVG mark — no external image files, screenshots, or third-party logos involved.
 *
 * The mark: two interlocking pill-shaped rings (dark ink + gold), evoking the
 * meaning of "Elak / إلك" ("for you" in Palestinian Arabic) — a delivery made for the customer. NOTE: the placeholder glyph predates the rename; replace with the final logo.
 *
 * Brand colors (from SPEC_PALESTINE.md): ink #16160F, gold #C98A2B, cream #F7F4EE.
 *
 * Usage:
 *   cd mobile && npm run generate:assets
 *   (or: node scripts/generate-brand-assets.js)
 *
 * Requires the "sharp" devDependency (SVG -> PNG rasterizer). Re-run this script
 * any time the mark or colors change instead of hand-editing the PNGs.
 */
'use strict';

const path = require('path');
const sharp = require('sharp');

const COLORS = {
  ink: '#16160F',
  gold: '#C98A2B',
  cream: '#F7F4EE',
};

const ASSETS_DIR = path.join(__dirname, '..', 'assets');

// All geometry is authored in a fixed 1024x1024 reference space. The SVG's
// viewBox stays "0 0 1024 1024" for every output; only the width/height
// (and therefore the raster resolution) changes per file, so every size is
// rendered crisp from the vector source instead of being scaled up from a
// small bitmap.
const REF = 1024;
const CENTER = REF / 2;
const RING = { w: 352, h: 168, stroke: 53, offset: 66 };

function pillRing(cx, cy, color) {
  const { w, h, stroke } = RING;
  const rx = h / 2;
  return `<g transform="rotate(45 ${cx} ${cy})"><rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="${rx}" ry="${rx}" fill="none" stroke="${color}" stroke-width="${stroke}"/></g>`;
}

function markBody(inkColor, goldColor) {
  const a = CENTER - RING.offset;
  const b = CENTER + RING.offset;
  return pillRing(a, a, inkColor) + pillRing(b, b, goldColor);
}

function svgDoc(size, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${REF} ${REF}">${body}</svg>`;
}

const creamBg = `<rect width="${REF}" height="${REF}" fill="${COLORS.cream}"/>`;
const fullIconBody = creamBg + markBody(COLORS.ink, COLORS.gold);
const foregroundBody = markBody(COLORS.ink, COLORS.gold);
const monochromeBody = markBody('#FFFFFF', '#FFFFFF');
const splashBody = markBody(COLORS.ink, COLORS.gold);

// [filename, size, svg body, opaque?]
// opaque:true -> flatten onto cream and drop the alpha channel entirely
// (required for the main app icon; Apple rejects icons that carry an alpha
// channel even if every pixel in it is fully opaque).
const TARGETS = [
  ['icon.png', 1024, fullIconBody, true],
  ['android-icon-foreground.png', 1024, foregroundBody, false],
  ['android-icon-background.png', 1024, creamBg, true],
  ['android-icon-monochrome.png', 1024, monochromeBody, false],
  ['splash-icon.png', 1024, splashBody, false],
  ['favicon.png', 48, fullIconBody, true],
];

async function renderOne(filename, size, body, opaque) {
  const outFile = path.join(ASSETS_DIR, filename);
  let img = sharp(Buffer.from(svgDoc(size, body)));
  if (opaque) {
    img = img.flatten({ background: COLORS.cream });
  }
  await img.png().toFile(outFile);

  const meta = await sharp(outFile).metadata();
  const wantAlpha = !opaque;
  const ok = meta.hasAlpha === wantAlpha && meta.width === size && meta.height === size;
  console.log(
    `${ok ? 'OK  ' : 'FAIL'} ${filename.padEnd(30)} ${meta.width}x${meta.height} alpha=${meta.hasAlpha} (expected alpha=${wantAlpha})`
  );
  return ok;
}

async function main() {
  console.log(`Writing brand assets to ${ASSETS_DIR}\n`);
  const results = await Promise.all(TARGETS.map(([f, s, b, o]) => renderOne(f, s, b, o)));
  const failed = results.filter((r) => !r).length;
  if (failed > 0) {
    console.error(`\n${failed} asset(s) failed verification.`);
    process.exit(1);
  }
  console.log('\nAll assets generated and verified.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
