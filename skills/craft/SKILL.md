---
name: craft
description: Procedurally bake smooth 2:1 isometric HD 3D sprites (Krafteers / Clash style with 3x3 SSAA, dark ink outlines & true 3D normal maps) OR crisp Graveyard Keeper pixel-art characters, 9-socket equipment anchors, Dual-Grid & 47-tile Blob autotiles, packed sprite atlases, and visual QA contact sheets in pure zero-DOM TypeScript with @holtjs/craft.
---

# Smooth 2:1 Isometric HD 3D & Pixel Asset Baking with `@holtjs/craft`

Use `@holtjs/craft` whenever an AI coding agent or developer needs **frame-coherent game art** with **zero runtime dependencies, zero Blender/Three.js, and zero browser/DOM required**:
- **Smooth 2:1 Isometric HD 3D (`@holtjs/craft/hd3d`)**: Vibrant, saturated *Krafteers: Tomb Defenders* / *Clash*-style `96×96` characters, `4-dir` turrets/walls/obelisks, smooth painted `64×64` Dual-Grid terrain, anti-aliased dark ink outlines, and exact 3D camera-space normal maps.
- **Crisp Low-Res Pixel Art (`@holtjs/craft/rig3d` + `/tilemap` + `/pixel`)**: *Graveyard Keeper* / *Eastward*-style `32×32` characters, `26°` oblique props, 4-shade crescent lighting, colored 1px outlines, and textured Dual-Grid / Blob47 tiles.

For the complete exported symbol list across all 7 subpaths, see [references/subpaths.md](references/subpaths.md).

## 1. Install & Subpath Overview

```bash
pnpm add @holtjs/craft
```

| Subpath | Responsibility | Zero DOM / Zero Native Deps? |
|---|---|---|
| `@holtjs/craft` | Full barrel (`Craft` namespace + all subpaths) | Yes |
| `@holtjs/craft/hd3d` | Smooth `45°/30°` 2:1 isometric 3×3 SSAA HD 3D characters, props, painted Dual-Grid terrain, true 3D normal maps & `KRAFTEERS_PRESETS` | Yes |
| `@holtjs/craft/pixel` | `PixelCanvas`, `derivePixelRamp`, `derivePaletteVariants`, `compilePixelGrid`, pure-TS compressed `encodePngRgba` | Yes |
| `@holtjs/craft/rig3d` | Crisp pixel 3D→2D character/humanoid/monster/prop raycaster (~0.4ms/frame), 9 projected sockets, `GRAVEYARD_PRESETS` | Yes |
| `@holtjs/craft/tilemap` | Textured pixel 16-tile Dual-Grid (`bakePixelDualGridSheet`), 47-tile Blob (`bakePixelBlob47Sheet`), 3×3 Sobel `bakeNormalMapRgba` | Yes |
| `@holtjs/craft/atlas` | Shelf `packSpriteAtlas` (RGBA + synchronized normal-map atlas) & one-line `registerAtlasOnStage` | Yes |
| `@holtjs/craft/inspect` | `renderContactSheet` — `1×` native HD or `4×` pixel checkerboard + `3×5` bitmap labels + socket/baseline visual QA PNG | Yes |

## 2. Bake Smooth 2:1 Isometric HD 3D Assets (`@holtjs/craft/hd3d`)

```ts
import {
  KRAFTEERS_PRESETS,
  bakeHdCharacterSheet,
  bakeHdDualGridSheet,
  renderHdPropSheet,
} from '@holtjs/craft/hd3d';

// 1. 4-dir (45°/135°/225°/315°) smooth 96x96 Explorer + exact 3D camera-space normal map!
const explorer = bakeHdCharacterSheet(KRAFTEERS_PRESETS.explorerBody, {
  cellSize: 96,
  ss: 3,
  dirs: 4,
  rows: [{ clip: 'walk' }, { clip: KRAFTEERS_PRESETS.clips.swing, name: 'swing' }],
  cosmetics: [
    KRAFTEERS_PRESETS.cosmetics.goldenPickaxe,
    KRAFTEERS_PRESETS.cosmetics.expeditionTorch,
  ],
  bakeNormals: true,
});

// 2. Smooth 2:1 isometric 4-dir defense turret & painted 64x64 Dual-Grid turf
const ballista = renderHdPropSheet(KRAFTEERS_PRESETS.props.ballistaTurret, { resolutionScale: 2.25, ss: 3 });
const turf = bakeHdDualGridSheet({
  id: 'lush_turf',
  tileSize: 64,
  baseColor: '#22c55e',
  accentColor: '#86efac',
  style: 'grass',
});
```

## 3. Bake Crisp Pixel Characters, Props & Autotiles (`@holtjs/craft/rig3d` + `/tilemap`)

```ts
import { GRAVEYARD_PRESETS, bakeDirectionalCharacterSheet, renderDecorPropSheet } from '@holtjs/craft/rig3d';
import { bakePixelDualGridSheet, bakePixelBlob47Sheet } from '@holtjs/craft/tilemap';

const keeper = bakeDirectionalCharacterSheet(GRAVEYARD_PRESETS.keeperBody, {
  dirs: 4,
  rows: [{ clip: 'walk' }, { clip: GRAVEYARD_PRESETS.clips.chop, name: 'chop' }],
  cosmetics: [GRAVEYARD_PRESETS.cosmetics.ironAxe, GRAVEYARD_PRESETS.cosmetics.blazingTorch],
});
const tombstone = renderDecorPropSheet(GRAVEYARD_PRESETS.props.tombstone);
const cobble = bakePixelDualGridSheet({ id: 'cobble', tileSize: 32, baseColor: '#64748b', style: 'cobble' });
const fence = bakePixelBlob47Sheet({ id: 'fence', tileSize: 32, capColor: '#475569', style: 'iron_fence' });
```

## 4. Pack into `@holtjs/stage` & Visually Inspect (`@holtjs/craft/atlas` + `/inspect`)

**Golden Rule for AI Agents**: Always render a `renderContactSheet()` PNG (`scale: 1` for `/hd3d`, `scale: 3` or `4` for `/rig3d` pixel art) and inspect it visually before shipping new custom bodies, props, or tiles!

```ts
import fs from 'node:fs';
import { packSpriteAtlas, registerAtlasOnStage } from '@holtjs/craft/atlas';
import { renderContactSheet } from '@holtjs/craft/inspect';

const sheet = renderContactSheet(
  [
    { label: 'EXPLORER HD 4-DIR', sprite: explorer, cellW: 96, cellH: 96 },
    { label: 'BALLISTA 4-DIR', sprite: ballista, cellW: ballista.frameW },
    { label: 'DUAL-GRID TURF', sprite: turf, cellW: 64, cellH: 64 },
  ],
  { scale: 1, columns: 3, title: 'HD ASSET QA' },
);
fs.writeFileSync('asset-qa.png', sheet.png);
```
