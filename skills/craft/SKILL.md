---
name: craft
description: Bake smooth 2:1 isometric 3D sprites (@holtjs/craft/three & @holtjs/craft/hd3d), crisp pixel-art (@holtjs/craft/rig3d), Dual-Grid & Blob47 autotiles, rigged stylized 3D .glb characters (@holtjs/craft/ai3d), 17-layer 2.5D deformable talking portraits (@holtjs/craft/portrait25d), and visual QA contact sheets via the zero-dependency `craft` CLI (`npx @holtjs/craft`) or TypeScript API.
---

# Smooth 2:1 Isometric Three.js, CPU HD 3D & Pixel Asset Baking with `@holtjs/craft`

Use `@holtjs/craft` whenever an AI coding agent or developer needs **frame-coherent game art** for `@holtjs/stage` while keeping the `@holtjs/stage` runtime **100% zero-dependency**:
- **Three.js 2:1 Isometric Mesh, Equipment & GLB Baker (`@holtjs/craft/three`)**: Full polygon / `LatheGeometry` / `ExtrudeGeometry` / `.glb` turntable baker matching `Camera25D` (`45°/30°`), procedural `createThreeKit` & `createThreeCharKit` (2-bone leg IK + `handSocket` / 2×2 `handBasisSocket`), **zero-clipping 3D Z-holdout equipment baking** (`baker.bakeEquipment` with per-clip `grip` callbacks), **tight silhouette cropping** (`~50–85%` smaller atlases with zero anchor drift), **camera-space GPU normal maps**, and **self-lit emissive glow masks** (`emissiveCenter`).
- **Zero-Browser Pure-CPU Smooth HD 3D (`@holtjs/craft/hd3d`)**: 3×3 SSAA anti-aliased analytical raytracer with dark ink outlines, true 3D camera-space normal maps, painted `64×64` Dual-Grid terrain, and `HD_ISO_PRESETS` — runs anywhere in Node with zero GPU/browser.
- **Crisp Low-Res Pixel Art (`@holtjs/craft/rig3d` + `/tilemap` + `/pixel`)**: `32×32` characters, `26°` oblique props, 9 projected sockets, 4-shade crescent lighting, colored 1px outlines, and textured Dual-Grid / Blob47 tiles.

For the complete exported symbol list across all 11 subpaths, see [references/subpaths.md](references/subpaths.md).

## 1. Install, `craft` CLI & Subpath Overview

```bash
pnpm add @holtjs/craft
# Optional — only when using @holtjs/craft/three:
pnpm add -D three

# Zero-context-tax CLI asset generation (reproducible in package.json scripts & CI):
npx @holtjs/craft --help
npx @holtjs/craft presets --json
npx @holtjs/craft bake-hd --preset explorerBody --normals --contact-sheet --out-dir ./assets/explorer
npx @holtjs/craft bake-pixel --tileset blob47 --base-color "#94a3b8" --out-dir ./assets/walls
npx @holtjs/craft ai3d --name Clover --headwear leaf-sprout --outfit "#6ab089" --out ./assets/clover.glb
npx @holtjs/craft rig-25d --in ./portrait.png --api-key "<token>" --model gemini-nano-banana-3 --out-dir ./assets/hero25d --json
npx @holtjs/craft rig-25d --preset scholar-mage --name Lyra --contact-sheet --out-dir ./assets/lyra25d
npx @holtjs/craft inspect-glb ./assets/clover.glb --json
```

| Subpath | Responsibility | Zero Forced Deps? |
|---|---|---|
| `@holtjs/craft` | Full barrel (`Craft` namespace + all subpaths) | Yes |
| `@holtjs/craft/cli` | `craft` CLI engine (`runCraftCli`, `parseCraftCliArgs`, `createInMemoryCraftCliIo`) powering `npx @holtjs/craft` (`presets`, `bake-hd`, `bake-pixel`, `ai3d`, `rig-25d`, `inspect-glb`) | Yes |
| `@holtjs/craft/portrait25d` | Single-image 17..19-layer native-alpha `RGBA PNG` (`POST /v1beta/interactions`, `2K` body + `1K` zoomed face, `0.0px` registration offset, `ears` & `nose` 3D parallax) 2.5D Live2D auto-rig pipeline, real-artist `upper_lashes`/`lower_lashes`/`mouth` preservation, 49-vertex 2-submesh `A/I/U/E/O` + `smile` mouth rig, 80-vertex Painter's-Aperture wink/blink (`blinkLeft`, `blinkRight`, `smile`) eye rig, crown-locked 3D skull/jaw projection, hair inertia & 13-gate extreme-pose + reference-IoU QA verifier (`runPortraitAutoRigPipeline25D`, `verifyPortraitBundle25D`, `renderPortraitQaSheet25D`) | Yes |
| `@holtjs/craft/ai3d` | Reference photo / prompt -> `'cozy-island-chibi'` & quadruped auto-rigged `.glb` (`prepareReferenceImageFor3D`, `createTripo3DClient`, `runStylizedCharacterPipeline3D`, `normalizeGlbBytes3D`, `createCozyChibiVillagerGlb`, `createStylizedQuadrupedGlb`, `parseChibiCharacterDesignSpec3D`) | Yes |
| `@holtjs/craft/three` | Three.js `45°/30°` 2:1 isometric mesh/rig/GLB baker, `createThreeKit`, `createThreeCharKit`, tight alpha trim, GPU normal & emissive atlases (`three` optional peer) | Yes |
| `@holtjs/craft/hd3d` | Pure-CPU `45°/30°` 2:1 isometric 3×3 SSAA HD 3D characters, props, painted Dual-Grid terrain, true 3D normal maps & `HD_ISO_PRESETS` | Yes |
| `@holtjs/craft/pixel` | `PixelCanvas`, `derivePixelRamp`, `derivePaletteVariants`, `compilePixelGrid`, pure-TS compressed `encodePngRgba` | Yes |
| `@holtjs/craft/rig3d` | Crisp pixel 3D→2D character/humanoid/monster/prop raycaster (~0.4ms/frame), 9 projected sockets, `PIXEL_FANTASY_PRESETS` | Yes |
| `@holtjs/craft/tilemap` | Textured pixel 16-tile Dual-Grid (`bakePixelDualGridSheet`), 47-tile Blob (`bakePixelBlob47Sheet`), 3×3 Sobel `bakeNormalMapRgba` | Yes |
| `@holtjs/craft/atlas` | Shelf `packSpriteAtlas` & one-line `registerAtlasOnStage` | Yes |
| `@holtjs/craft/inspect` | `renderContactSheet` — `1×` native HD or `4×` pixel checkerboard + `3×5` bitmap labels + socket/baseline visual QA PNG | Yes |

## 2. Bake Three.js 2:1 Isometric Meshes, Characters & Night Emissive Masks (`@holtjs/craft/three`)

```ts
import * as THREE from 'three';
import { createThreeBaker, createThreeKit, createThreeCharKit, registerThreeAtlasOnStage } from '@holtjs/craft/three';

const kit = createThreeKit(THREE);
const ck = createThreeCharKit(THREE);

const baker = createThreeBaker(THREE, {
  scale: 2,
  trim: true,         // crops empty AABB margins & shifts ax/ay + anchors automatically!
  bakeNormals: true,  // camera-space normal atlas for @holtjs/stage/lighting
  bakeEmissive: true, // isolates flames/lanterns/eyes + records frame.emissiveCenter!
});

const { atlas } = baker.bakeGroups({
  struct: [{
    name: 'struct/campfire#0',
    build: () => kit.group(kit.log(3, 18), kit.flame(28, 9, kit.C.fireOrange, { bend: 2 })),
  }],
});

// Save or register directly onto a @holtjs/stage Scene:
// registerThreeAtlasOnStage(scene, 'world_atlas', atlas, (w, h) => document.createElement('canvas'));
baker.dispose();
```

## 3. Bake Zero-Browser Pure-CPU HD 3D (`@holtjs/craft/hd3d`) & Pixel Art (`@holtjs/craft/rig3d`)

```ts
import { HD_ISO_PRESETS, bakeHdCharacterSheet, bakeHdDualGridSheet } from '@holtjs/craft/hd3d';
import { PIXEL_FANTASY_PRESETS, bakeDirectionalCharacterSheet } from '@holtjs/craft/rig3d';

const explorerHd = bakeHdCharacterSheet(HD_ISO_PRESETS.explorerBody, { cellSize: 96, ss: 3, dirs: 4, bakeNormals: true });
const turfHd = bakeHdDualGridSheet({ id: 'turf', tileSize: 64, baseColor: '#22c55e', style: 'grass' });
const keeperPx = bakeDirectionalCharacterSheet(PIXEL_FANTASY_PRESETS.keeperBody, { dirs: 4 });
```

## 4. Single-Image Native-Alpha 2.5D Auto-Rig & Zero-API Local Fine-Tuning (`craft rig-25d` & `@holtjs/craft/portrait25d`)

Turn any single 2D character portrait (`PNG` or `JPEG`) into a 17..19-layer deformable 2.5D character bundle (`atlas.png` + `portrait25d.json`), editable layer workspace (`layers/*.png` + `raw/*` + `rig-layout.json`), and `384×384` `2×`-supersampled 6-pose extreme-angle QA contact sheet (`contact-sheet.png`). By default (`--api-mode interactions`), `craft rig-25d` calls the native Gemini `Interactions API` (`POST /v1beta/interactions`, `Api-Revision: 2026-05-20`, `--model gemini-nano-banana-3`, `360s` timeout) to extract **10 full-canvas registered transparent `RGBA PNG` body layers (`2K`)** and **10 zoomed `1024×1024` (`1K`) facial `RGBA PNG` layers** with `0.0px` registration error, zero chroma backdrop fringes, real-artist upper/lower eyelashes, and 3D `ears`/`nose` parallax (`13/13` automated QA gates):

```bash
# 1. Auto-rig from a single PNG or JPEG portrait (prefer --api-key-file, --api-key-env <VAR>, or --api-key-stdin over raw CLI tokens):
npx @holtjs/craft rig-25d --help
npx @holtjs/craft rig-25d \
  --in ./portrait.jpg \
  --api-key-file ./token.txt \
  --model gemini-nano-banana-3 \
  --name Hero \
  --out-dir ./assets/hero25d \
  --json

# 2. Zero-API instant local fine-tuning (< 0.5s, 0 network calls; idempotent per-layer `--tweak` + 12-knob deformer `--tune`):
npx @holtjs/craft rig-25d \
  --out-dir ./assets/hero25d \
  --repack \
  --tweak "collar_ribbon:dy=0.03,scale=1.12;ears:dx=-0.008;cloak_back:visible=false" \
  --tune "jawDrop=0.7,depthParallax=1.15,turnScale=0.95,mouthOpenScale=1.05,hairSway=1.2"

# 3. Zero-API local alpha-floor re-assembly from cached raw/interactions-*.png (< 1s, 0 network calls, 0.0px registration drift):
npx @holtjs/craft rig-25d \
  --out-dir ./assets/hero25d \
  --repack \
  --rekey \
  --alpha-trim 1.1

# 4. Single-pass partial redo (re-runs ONLY body OR head pass, reusing the 10 cached native PNG layers for the other half):
npx @holtjs/craft rig-25d \
  --out-dir ./assets/hero25d \
  --only-pass head \
  --api-key-file ./token.txt \
  --hint "clean oval face skin without bangs or side-hair"

# 5. Zero-network offline procedural character bundle:
npx @holtjs/craft rig-25d --preset scholar-mage --name Lyra --out-dir ./assets/lyra25d
```

## 5. Visually Inspect Every Atlas (`@holtjs/craft/inspect`)

**Golden Rule for AI Agents**: Always render a `renderContactSheet()` or `renderPortraitQaSheet25D()` PNG (`scale: 1` for `/three`, `/hd3d` & `/portrait25d`, `scale: 3` or `4` for `/rig3d` pixel art) and inspect `ax/ay`, `anchors.hand`, normals, emissive masks, and 13/13 2.5D QA gates before shipping!
