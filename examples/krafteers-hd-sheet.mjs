#!/usr/bin/env node
// Pure-Node Zero-Three.js Krafteers: Tomb Defenders Smooth 2:1 Isometric HD 3D Asset Baker Showcase
// Usage:
//   node examples/krafteers-hd-sheet.mjs                  # fast CI smoke check
//   node examples/krafteers-hd-sheet.mjs --out sheet.png  # write 1x native HD visual inspection PNG

import fs from 'node:fs';
import {
  KRAFTEERS_PRESETS,
  bakeHdCharacterSheet,
  bakeHdDualGridSheet,
  renderHdPropSheet,
} from '../.pack/dist/hd3d.js';
import { renderContactSheet } from '../.pack/dist/inspect.js';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outPath = outIdx >= 0 ? args[outIdx + 1] : null;

const t0 = performance.now();

// 1. Tomb Explorer 4-dir 2:1 isometric (45°/135°/225°/315°) walk + swing with Golden Pickaxe & Expedition Torch!
const explorerWalk = bakeHdCharacterSheet(KRAFTEERS_PRESETS.explorerBody, {
  cellSize: 96,
  ss: 3,
  dirs: 4,
  rows: [{ clip: 'walk', name: 'walk' }],
  cosmetics: [
    KRAFTEERS_PRESETS.cosmetics.goldenPickaxe,
    KRAFTEERS_PRESETS.cosmetics.expeditionTorch,
  ],
  bakeNormals: true,
});

const explorerSwing = bakeHdCharacterSheet(KRAFTEERS_PRESETS.explorerBody, {
  cellSize: 96,
  ss: 3,
  dirs: 4,
  rows: [{ clip: KRAFTEERS_PRESETS.clips.swing, name: 'swing' }],
  cosmetics: [
    KRAFTEERS_PRESETS.cosmetics.goldenPickaxe,
    KRAFTEERS_PRESETS.cosmetics.expeditionTorch,
  ],
});

// 2. Cursed Tomb Mummy 4-dir 2:1 isometric night-raid shamble
const mummyShamble = bakeHdCharacterSheet(KRAFTEERS_PRESETS.tombMummyBody, {
  cellSize: 96,
  ss: 3,
  dirs: 4,
  rows: [{ clip: KRAFTEERS_PRESETS.clips.shamble, name: 'shamble' }],
});

// 3. Smooth saturated 2:1 isometric 3D fortress & tomb props (with 3x3 SSAA + smooth dark ink outlines!)
const obelisk = renderHdPropSheet(KRAFTEERS_PRESETS.props.pharaohObelisk, { resolutionScale: 2.25, ss: 3 });
const ballista = renderHdPropSheet(KRAFTEERS_PRESETS.props.ballistaTurret, { resolutionScale: 2.25, ss: 3 });
const wall = renderHdPropSheet(KRAFTEERS_PRESETS.props.fortressWall, { resolutionScale: 2.25, ss: 3 });
const tree = renderHdPropSheet(KRAFTEERS_PRESETS.props.stylizedTree, { resolutionScale: 2.25, ss: 3 });

// 4. Smooth painted 64x64 16-tile Dual-Grid island turf & ancient tomb flagstones
const grassHd = bakeHdDualGridSheet({
  id: 'lush_turf',
  tileSize: 64,
  baseColor: '#22c55e',
  accentColor: '#86efac',
  style: 'grass',
});
const flagstoneHd = bakeHdDualGridSheet({
  id: 'tomb_flagstone',
  tileSize: 64,
  baseColor: '#d97706',
  accentColor: '#fde68a',
  style: 'cobble',
});

const contact = renderContactSheet(
  [
    { label: 'EXPLORER ISO WALK 4-DIR (96PX)', sprite: explorerWalk, cellW: 96, cellH: 96 },
    { label: 'EXPLORER MINE SWING 4-DIR', sprite: explorerSwing, cellW: 96, cellH: 96 },
    { label: 'CURSED MUMMY SHAMBLE 4-DIR', sprite: mummyShamble, cellW: 96, cellH: 96 },
    { label: 'ANCIENT TOMB OBELISK 4-DIR', sprite: obelisk, cellW: obelisk.frameW },
    { label: 'DEFENSE BALLISTA TURRET 4-DIR', sprite: ballista, cellW: ballista.frameW },
    { label: 'BASTION WALL 4-DIR + TREE', sprite: mergeSideBySide(wall, tree) },
    { label: 'SMOOTH DUAL-GRID LUSH TURF', sprite: grassHd, cellW: 64, cellH: 64 },
    { label: 'SMOOTH DUAL-GRID TOMB STONE', sprite: flagstoneHd, cellW: 64, cellH: 64 },
    {
      label: 'EXPLORER NORMAL MAP (96PX)',
      sprite: { width: explorerWalk.width, height: explorerWalk.height, rgba: explorerWalk.normalRgba },
      cellW: 96,
      cellH: 96,
    },
  ],
  {
    scale: 1,
    columns: 3,
    checkerSize: 12,
    title: 'HOLT CRAFT V0.2.0 - KRAFTEERS SMOOTH 2:1 ISOMETRIC HD 3D SUITE (1X NATIVE)',
  },
);

const ms = (performance.now() - t0).toFixed(1);
if (outPath) {
  fs.writeFileSync(outPath, contact.png);
  console.log(`Wrote ${contact.width}x${contact.height} HD contact sheet (${(contact.png.length / 1024).toFixed(1)} kB) -> ${outPath} in ${ms}ms`);
} else {
  console.log(`Craft HD smoke OK: explorer=${explorerWalk.width}x${explorerWalk.height}, sheet=${contact.width}x${contact.height} in ${ms}ms`);
}

function mergeSideBySide(a, b) {
  const gap = 10;
  const width = a.width + gap + b.width;
  const height = Math.max(a.height, b.height);
  const rgba = new Uint8ClampedArray(width * height * 4);
  const ay = height - a.height;
  const by = height - b.height;
  for (let y = 0; y < a.height; y++) {
    rgba.set(a.rgba.subarray(y * a.width * 4, (y + 1) * a.width * 4), (ay + y) * width * 4);
  }
  for (let y = 0; y < b.height; y++) {
    rgba.set(b.rgba.subarray(y * b.width * 4, (y + 1) * b.width * 4), ((by + y) * width + a.width + gap) * 4);
  }
  return { width, height, rgba };
}
