---
name: craft
description: Procedurally bake crisp Graveyard Keeper / RPG pixel-art characters, monsters, 26-degree oblique props, 9-socket equipment anchors, textured 16-tile Dual-Grid & 47-tile Blob autotiles, tangent-space normal maps, packed sprite atlases, and 4x AI visual inspection contact sheets in pure zero-DOM TypeScript with @holtjs/craft.
---

# Procedural Pixel Characters, Props, Autotiles & 4× Contact Sheets with `@holtjs/craft`

Use `@holtjs/craft` whenever an AI coding agent or developer needs **crisp, consistent, frame-coherent pixel-art assets** (multi-direction animated characters, zombies/creatures, stone/wood world props, Dual-Grid/Blob terrain sheets, normal maps, and packed atlases) with **zero runtime dependencies, zero Blender/Three.js, and zero browser/DOM required**.

For the complete exported symbol list across all 6 subpaths, see [references/subpaths.md](references/subpaths.md).

## 1. Install & Subpath Overview

```bash
pnpm add @holtjs/craft
```

| Subpath | Responsibility | Zero DOM / Zero Native Deps? |
|---|---|---|
| `@holtjs/craft` | Full barrel (`Craft` namespace + all subpaths) | Yes |
| `@holtjs/craft/pixel` | `PixelCanvas`, `derivePixelRamp`, `derivePaletteVariants`, `compilePixelGrid`, pure-TS `encodePngRgba` | Yes |
| `@holtjs/craft/rig3d` | Analytical 3D→2D character/humanoid/monster/prop raycaster (~0.4ms/frame), 9 projected sockets, `GRAVEYARD_PRESETS` | Yes |
| `@holtjs/craft/tilemap` | Textured 16-tile Dual-Grid (`bakePixelDualGridSheet`), 47-tile Blob (`bakePixelBlob47Sheet`), 3×3 Sobel `bakeNormalMapRgba` | Yes |
| `@holtjs/craft/atlas` | Shelf `packSpriteAtlas` (RGBA + synchronized normal-map atlas) & one-line `registerAtlasOnStage` | Yes |
| `@holtjs/craft/inspect` | `renderContactSheet` — 4× nearest-neighbor checkerboard + `3×5` bitmap labels + socket/baseline visual QA PNG | Yes |

## 2. Bake Multi-Direction Pixel Characters & Props (`@holtjs/craft/rig3d`)

```ts
import {
  GRAVEYARD_PRESETS,
  bakeDirectionalCharacterSheet,
  renderDecorPropSheet,
} from '@holtjs/craft/rig3d';

// 1. Bake 4-direction (S/E/N/W) walk + axe-chop spritesheet + normal map + 9-socket table
const keeper = bakeDirectionalCharacterSheet(GRAVEYARD_PRESETS.keeperBody, {
  dirs: 4,
  rows: [
    { clip: 'walk', name: 'walk' },
    { clip: GRAVEYARD_PRESETS.clips.chop, name: 'chop' },
  ],
  cosmetics: [
    GRAVEYARD_PRESETS.cosmetics.ironAxe,
    GRAVEYARD_PRESETS.cosmetics.blazingTorch,
  ],
});

// 2. Bake 26-degree oblique pixel-art world props (1-dir or 4-dir)
const tombstone = renderDecorPropSheet(GRAVEYARD_PRESETS.props.tombstone);
const furnace = renderDecorPropSheet(GRAVEYARD_PRESETS.props.stoneFurnace);
const arrowTower = renderDecorPropSheet(GRAVEYARD_PRESETS.props.arrowTower);
```

## 3. Bake Textured Dual-Grid & Blob47 Tilesets + Normal Maps (`@holtjs/craft/tilemap`)

```ts
import { bakePixelDualGridSheet, bakePixelBlob47Sheet } from '@holtjs/craft/tilemap';

const cobble = bakePixelDualGridSheet({
  id: 'graveyard_cobble',
  tileSize: 32,
  baseColor: '#64748b',
  style: 'cobble', // 'cobble' | 'stone_brick' | 'grass' | 'dirt' | 'water' | 'sand'
});

const fence = bakePixelBlob47Sheet({
  id: 'wrought_iron_fence',
  tileSize: 32,
  capColor: '#475569',
  style: 'iron_fence', // 'stone_wall' | 'iron_fence' | 'wood_fence'
});
```

## 4. Pack into `@holtjs/stage` & Visually Inspect at 4× (`@holtjs/craft/atlas` + `/inspect`)

**Golden Rule for AI Agents**: Always render a 3× or 4× `renderContactSheet()` PNG and inspect it visually before shipping new custom bodies, props, or tiles!

```ts
import fs from 'node:fs';
import { packSpriteAtlas, registerAtlasOnStage } from '@holtjs/craft/atlas';
import { renderContactSheet } from '@holtjs/craft/inspect';

const sheet = renderContactSheet(
  [
    { label: 'KEEPER 4-DIR', sprite: keeper, cellW: 32, cellH: 32 },
    { label: 'TOMBSTONE', sprite: tombstone, cellW: 32, baseY: 36 },
    { label: 'COBBLE DG', sprite: cobble, cellW: 32, cellH: 32 },
  ],
  { scale: 4, columns: 3, title: 'ASSET QA' },
);
fs.writeFileSync('asset-qa.png', sheet.png); // pure zero-dep PNG encoder!
```
