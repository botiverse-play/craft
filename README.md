# Holt Craft (`@holtjs/craft`)

[![npm version](https://img.shields.io/npm/v/@holtjs/craft.svg)](https://www.npmjs.com/package/@holtjs/craft)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](package.json)

**Zero-dependency procedural pixel-art, analytical 3D→2D character/prop/socket baker, Dual-Grid/Blob tileset & normal-map generator, atlas packer, and 4× AI visual contact-sheet inspector** in pure zero-DOM TypeScript — built as the asset-crafting companion to [`@holtjs/stage`](https://github.com/botiverse-play/stage).

- **Official Docs**: https://holt.js.org
- **Repository**: https://github.com/botiverse-play/craft
- **AI Agent Skill**: [skills/craft/SKILL.md](skills/craft/SKILL.md) · [llms.txt](llms.txt)

## Why `@holtjs/craft`?

AI coding agents write great game logic, physics, and shaders — yet struggle when games need **frame-consistent multi-direction pixel characters, oblique stone/timber props, seamless shoreline/cobblestone autotiles, and normal maps**. Image diffusion models produce inconsistent frames and opaque backgrounds; Three.js/Blender pipelines require heavy native/GPU dependencies.

`@holtjs/craft` solves this in **~25 kB gzipped of pure ES2022 TypeScript (zero DOM, zero native addons, zero runtime dependencies)**:

- **`@holtjs/craft/rig3d`** (~0.4 ms/frame CPU analytical raycaster): Composes 3D ellipsoids, superellipsoids, capsules, cones, boxes, cylinders, and tori over an articulated 12-bone skeleton with 9 projected 2D equipment sockets (`handR`, `handL`, `headTop`, `back`, ...), supersampled weighted material voting, 2D connected-patch crescent shading, depth-stepped inner seam lines, and 4-connected colored 1px outlines. Includes ready-to-bake *Graveyard Keeper*-style presets (`GRAVEYARD_PRESETS`).
- **`@holtjs/craft/tilemap`**: Bakes textured 16-tile Oskar Stålberg Dual-Grid sheets (`cobble`, `stone_brick`, `grass`, `dirt`, `water`, `sand`) and 47-tile Blob wall/wrought-iron fence sheets + paired 3×3 Sobel normal maps (`bakeNormalMapRgba`).
- **`@holtjs/craft/pixel`**: Integer-crisp `PixelCanvas`, hue-shifted 4-shade ramps (`derivePixelRamp`), 16-variant palette generator, Bayer dithering, ASCII pixel grid compiler, and a **pure-TS zero-dependency PNG encoder** (`encodePngRgba`).
- **`@holtjs/craft/atlas`**: Shelf sprite + synchronized normal-map atlas packer (`packSpriteAtlas`) with one-line `@holtjs/stage` scene registration (`registerAtlasOnStage`).
- **`@holtjs/craft/inspect`**: 4× nearest-neighbor checkerboard contact sheet (`renderContactSheet`) with `3×5` bitmap labels, cell grids, ground baselines, and socket markers so AI agents can inspect every generated frame in a single PNG.

## Install

```bash
pnpm add @holtjs/craft
```

## Quick Start

```ts
import fs from 'node:fs';
import { GRAVEYARD_PRESETS, bakeDirectionalCharacterSheet, renderDecorPropSheet } from '@holtjs/craft/rig3d';
import { bakePixelDualGridSheet } from '@holtjs/craft/tilemap';
import { renderContactSheet } from '@holtjs/craft/inspect';

const keeper = bakeDirectionalCharacterSheet(GRAVEYARD_PRESETS.keeperBody, {
  dirs: 4,
  rows: [{ clip: 'walk' }, { clip: GRAVEYARD_PRESETS.clips.chop, name: 'chop' }],
  cosmetics: [GRAVEYARD_PRESETS.cosmetics.ironAxe, GRAVEYARD_PRESETS.cosmetics.blazingTorch],
});

const tombstone = renderDecorPropSheet(GRAVEYARD_PRESETS.props.tombstone);
const cobble = bakePixelDualGridSheet({ id: 'cobble', tileSize: 32, baseColor: '#64748b', style: 'cobble' });

const qa = renderContactSheet([
  { label: 'KEEPER 4-DIR', sprite: keeper, cellW: 32, cellH: 32 },
  { label: 'TOMBSTONE 4-DIR', sprite: tombstone, cellW: 32, baseY: 36 },
  { label: 'COBBLE DUAL-GRID', sprite: cobble, cellW: 32, cellH: 32 },
]);
fs.writeFileSync('graveyard-qa.png', qa.png);
```

## AI Agent Skill

```bash
npx skills add botiverse-play/craft
```

## License

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
