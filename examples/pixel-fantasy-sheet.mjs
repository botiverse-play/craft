#!/usr/bin/env node
// Pure-Node zero-browser Dark-Fantasy Pixel Asset Baker & 4x Contact Sheet Showcase
// Usage:
//   node examples/pixel-fantasy-sheet.mjs                  # fast CI smoke check
//   node examples/pixel-fantasy-sheet.mjs --out sheet.png  # write 4x visual inspection PNG

import fs from 'node:fs';
import {
  PIXEL_FANTASY_PRESETS,
  bakeDirectionalCharacterSheet,
  renderDecorPropSheet,
} from '../.pack/dist/rig3d.js';
import {
  bakePixelBlob47Sheet,
  bakePixelDualGridSheet,
} from '../.pack/dist/tilemap.js';
import { renderContactSheet } from '../.pack/dist/inspect.js';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outPath = outIdx >= 0 ? args[outIdx + 1] : null;

const t0 = performance.now();

// 1. Keeper 4-dir (S/E/N/W) walk + axe chop with Iron Axe + Watchman Torch sockets!
const keeperSheet = bakeDirectionalCharacterSheet(PIXEL_FANTASY_PRESETS.keeperBody, {
  dirs: 4,
  rows: [
    { clip: 'walk', name: 'walk' },
    { clip: PIXEL_FANTASY_PRESETS.clips.chop, name: 'chop' },
  ],
  cosmetics: [
    PIXEL_FANTASY_PRESETS.cosmetics.ironAxe,
    PIXEL_FANTASY_PRESETS.cosmetics.blazingTorch,
  ],
});

// 2. Zombie Night-Raid 4-dir shamble sheet
const zombieSheet = bakeDirectionalCharacterSheet(PIXEL_FANTASY_PRESETS.zombieBody, {
  dirs: 4,
  rows: [{ clip: PIXEL_FANTASY_PRESETS.clips.shamble, name: 'shamble' }],
});

// 3. 26-degree oblique pixel-art dark-fantasy props
const tombstone = renderDecorPropSheet(PIXEL_FANTASY_PRESETS.props.tombstone);
const chest = renderDecorPropSheet(PIXEL_FANTASY_PRESETS.props.woodenChest);
const furnace = renderDecorPropSheet(PIXEL_FANTASY_PRESETS.props.stoneFurnace);
const tower = renderDecorPropSheet(PIXEL_FANTASY_PRESETS.props.arrowTower);
const pine = renderDecorPropSheet(PIXEL_FANTASY_PRESETS.props.ancientPine);

// 4. Textured 16-tile Dual-Grid cobblestone & grass + 47-tile Blob wrought-iron fence
const cobbleDg = bakePixelDualGridSheet({
  id: 'cobble',
  tileSize: 24,
  baseColor: '#64748b',
  style: 'cobble',
});
const grassDg = bakePixelDualGridSheet({
  id: 'grass',
  tileSize: 24,
  baseColor: '#4d7c0f',
  style: 'grass',
});
const ironFence = bakePixelBlob47Sheet({
  id: 'fence',
  tileSize: 20,
  capColor: '#475569',
  style: 'iron_fence',
});

// Collect handR/handL socket markers on the first row of keeperSheet
const keeperMarkers = keeperSheet.frames.slice(0, 4).flatMap((f) => [
  { x: f.x + f.sockets.handR.x, y: f.y + f.sockets.handR.y, color: '#facc15' },
  { x: f.x + f.sockets.handL.x, y: f.y + f.sockets.handL.y, color: '#fb923c' },
]);

const contact = renderContactSheet(
  [
    { label: 'KEEPER WALK + CHOP 4-DIR', sprite: keeperSheet, cellW: 32, cellH: 32, markers: keeperMarkers },
    { label: 'ZOMBIE SHAMBLE 4-DIR', sprite: zombieSheet, cellW: 32, cellH: 32 },
    {
      label: 'KEEPER NORMAL MAP',
      sprite: { width: keeperSheet.width, height: keeperSheet.height, rgba: keeperSheet.normalRgba },
      cellW: 32,
      cellH: 32,
    },
    { label: 'TOMBSTONE 4-DIR', sprite: tombstone, cellW: 32, baseY: 36 },
    { label: 'STONE FURNACE 4-DIR', sprite: furnace, cellW: 44, baseY: 46 },
    { label: 'CHEST 4-DIR', sprite: chest, cellW: 32, baseY: 32 },
    { label: 'ARROW TOWER + PINE', sprite: mergeSideBySide(tower, pine), baseY: 54 },
    { label: 'DUAL-GRID COBBLE + GRASS', sprite: mergeSideBySide(cobbleDg, grassDg), cellW: 24, cellH: 24 },
    { label: 'BLOB-47 WROUGHT FENCE', sprite: ironFence, cellW: 20, cellH: 20 },
  ],
  {
    scale: 3,
    columns: 3,
    title: 'HOLT CRAFT V0.7.0 - DARK-FANTASY PIXEL ASSET SUITE (3X)',
  },
);

const ms = (performance.now() - t0).toFixed(1);
if (outPath) {
  fs.writeFileSync(outPath, contact.png);
  console.log(`Wrote ${contact.width}x${contact.height} contact sheet (${(contact.png.length / 1024).toFixed(1)} kB) -> ${outPath} in ${ms}ms`);
} else {
  console.log(`Craft smoke OK: keeper=${keeperSheet.frames.length}f, zombie=${zombieSheet.frames.length}f, sheet=${contact.width}x${contact.height} in ${ms}ms`);
}

function mergeSideBySide(a, b) {
  const gap = 4;
  const width = a.width + gap + b.width;
  const height = Math.max(a.height, b.height);
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < a.height; y++) {
    rgba.set(a.rgba.subarray(y * a.width * 4, (y + 1) * a.width * 4), y * width * 4);
  }
  for (let y = 0; y < b.height; y++) {
    rgba.set(b.rgba.subarray(y * b.width * 4, (y + 1) * b.width * 4), (y * width + a.width + gap) * 4);
  }
  return { width, height, rgba };
}
