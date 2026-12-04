# Holt Craft (`@holtjs/craft`)

[![npm version](https://img.shields.io/npm/v/@holtjs/craft.svg)](https://www.npmjs.com/package/@holtjs/craft)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](package.json)

**Zero-dependency smooth 2:1 isometric HD 3D sprite baker, procedural pixel-art engine, analytical 3D→2D socket baker, Dual-Grid/Blob tileset & normal-map generator, atlas packer, and AI visual contact-sheet inspector** in pure zero-DOM TypeScript — built as the asset-crafting companion to [`@holtjs/stage`](https://github.com/botiverse-play/stage).

- **Official Docs**: https://holt.js.org/craft/
- **Repository**: https://github.com/botiverse-play/craft
- **AI Agent Skill**: [skills/craft/SKILL.md](skills/craft/SKILL.md) · [llms.txt](llms.txt)

## Why `@holtjs/craft`?

AI coding agents write great game logic, physics, and shaders — yet struggle when games need **frame-consistent multi-direction isometric 3D or pixel characters, defense turrets, tomb/fortress props, seamless Dual-Grid autotiles, and tangent-space normal maps**. Image diffusion models produce inconsistent frames and opaque backgrounds; Three.js/Blender pipelines require heavy native/GPU or headless browser dependencies.

`@holtjs/craft` solves **both smooth high-resolution 2:1 isometric 3D art (*Krafteers: Tomb Defenders* / *Clash* style) and crisp low-res pixel art (*Graveyard Keeper* / *Eastward* style)** in pure ES2022 TypeScript (**zero DOM, zero Three.js, zero native addons, zero runtime dependencies**):

- **`@holtjs/craft/hd3d`** (`18.9 kB` gz — **Smooth 2:1 Isometric HD 3D Baker**): 3×3 SSAA anti-aliased analytical raytracer with exact local-gradient surface normals, saturated Blinn-Phong + hemisphere + rim lighting, smooth Euclidean dark ink silhouette & depth-crease outlines, soft 2:1 ground AO shadows, **true 3D camera-space normal maps**, seamless painted `64×64` Dual-Grid terrain (`bakeHdDualGridSheet`), and `KRAFTEERS_PRESETS` (Tomb Explorer, Cursed Mummy, Obelisk, Ballista Turret, Bastion Wall, Island Tree).
- **`@holtjs/craft/rig3d`** (`24.6 kB` gz — **Crisp Pixel 3D→2D & Socket Baker**): ~0.4 ms/frame CPU raycaster over a 12-bone skeleton with 9 projected 2D equipment sockets (`handR`, `handL`, `headTop`, `back`, ...), 4-shade crescent shading, colored 1px outlines, and `GRAVEYARD_PRESETS`.
- **`@holtjs/craft/tilemap`** (`4.9 kB` gz): Textured 16-tile Oskar Stålberg Dual-Grid sheets (`bakePixelDualGridSheet`), 47-tile Blob wall/fence sheets (`bakePixelBlob47Sheet`), and 3×3 Sobel normal maps (`bakeNormalMapRgba`).
- **`@holtjs/craft/pixel`** (`3.7 kB` gz): `PixelCanvas`, hue-shifted 4-shade ramps (`derivePixelRamp`), 16-variant palette generator, Bayer dithering, ASCII pixel grid compiler, and a **pure-TS zero-dependency compressed PNG encoder** (`encodePngRgba`).
- **`@holtjs/craft/atlas`** (`2.5 kB` gz): Shelf sprite + synchronized normal-map atlas packer (`packSpriteAtlas`) with one-line `@holtjs/stage` registration (`registerAtlasOnStage`).
- **`@holtjs/craft/inspect`** (`4.1 kB` gz): Native `1×` HD or `4×` pixel checkerboard contact sheet (`renderContactSheet`) with `3×5` bitmap labels, cell grids, baselines, and socket markers so AI agents visually verify every baked frame in one PNG.

## Install

```bash
pnpm add @holtjs/craft
```

## Quick Start — Smooth 2:1 Isometric HD 3D (`@holtjs/craft/hd3d`)

```ts
import fs from 'node:fs';
import {
  KRAFTEERS_PRESETS,
  bakeHdCharacterSheet,
  bakeHdDualGridSheet,
  renderHdPropSheet,
} from '@holtjs/craft/hd3d';
import { renderContactSheet } from '@holtjs/craft/inspect';

// 1. Smooth 96x96 2:1 isometric (45°/30°) 4-dir Explorer + true 3D normal map!
const explorer = bakeHdCharacterSheet(KRAFTEERS_PRESETS.explorerBody, {
  cellSize: 96,
  ss: 3,
  dirs: 4,
  rows: [{ clip: 'walk' }, { clip: KRAFTEERS_PRESETS.clips.swing, name: 'swing' }],
  cosmetics: [KRAFTEERS_PRESETS.cosmetics.goldenPickaxe, KRAFTEERS_PRESETS.cosmetics.expeditionTorch],
  bakeNormals: true,
});

// 2. Smooth 2:1 isometric defense turret & painted 64x64 Dual-Grid terrain
const ballista = renderHdPropSheet(KRAFTEERS_PRESETS.props.ballistaTurret, { resolutionScale: 2.25, ss: 3 });
const turf = bakeHdDualGridSheet({ id: 'turf', tileSize: 64, baseColor: '#22c55e', accentColor: '#86efac', style: 'grass' });

const qa = renderContactSheet(
  [
    { label: 'EXPLORER ISO 4-DIR', sprite: explorer, cellW: 96, cellH: 96 },
    { label: 'BALLISTA TURRET 4-DIR', sprite: ballista, cellW: ballista.frameW },
    { label: 'SMOOTH DUAL-GRID TURF', sprite: turf, cellW: 64, cellH: 64 },
  ],
  { scale: 1, title: 'KRAFTEERS HD 3D QA' },
);
fs.writeFileSync('krafteers-hd-qa.png', qa.png);
```

## Quick Start — Crisp Pixel Art (`@holtjs/craft/rig3d` + `/tilemap`)

```ts
import { GRAVEYARD_PRESETS, bakeDirectionalCharacterSheet, renderDecorPropSheet } from '@holtjs/craft/rig3d';
import { bakePixelDualGridSheet } from '@holtjs/craft/tilemap';

const keeper = bakeDirectionalCharacterSheet(GRAVEYARD_PRESETS.keeperBody, {
  dirs: 4,
  rows: [{ clip: 'walk' }, { clip: GRAVEYARD_PRESETS.clips.chop, name: 'chop' }],
  cosmetics: [GRAVEYARD_PRESETS.cosmetics.ironAxe, GRAVEYARD_PRESETS.cosmetics.blazingTorch],
});
const tombstone = renderDecorPropSheet(GRAVEYARD_PRESETS.props.tombstone);
const cobble = bakePixelDualGridSheet({ id: 'cobble', tileSize: 32, baseColor: '#64748b', style: 'cobble' });
```

## AI Agent Skill

```bash
npx skills add botiverse-play/craft
```

## License

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
