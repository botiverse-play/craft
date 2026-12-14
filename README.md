# Holt Craft (`@holtjs/craft`)

[![npm version](https://img.shields.io/npm/v/@holtjs/craft.svg)](https://www.npmjs.com/package/@holtjs/craft)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](package.json)

**Zero-dependency smooth 2:1 isometric 3D sprite & Three.js mesh/turret baker, procedural pixel-art engine, 9-socket rig baker, Dual-Grid/Blob tileset & normal-map generator, atlas packer, and AI visual contact-sheet inspector** in pure TypeScript — built as the offline/build-time asset factory for [`@holtjs/stage`](https://github.com/botiverse-play/stage).

- **Official Docs**: https://holt.js.org/craft/
- **Repository**: https://github.com/botiverse-play/craft
- **AI Agent Skill**: [skills/craft/SKILL.md](skills/craft/SKILL.md) · [llms.txt](llms.txt)

## Why `@holtjs/craft`?

AI coding agents write great game logic, physics, and shaders — yet struggle when games need **frame-coherent multi-direction isometric 3D or pixel characters, defense turrets, campfires/forges, seamless Dual-Grid autotiles, tangent-space normal maps, and night-time emissive glow masks**.

`@holtjs/craft` (`0` forced runtime dependencies; `@holtjs/stage` runtime stays pure `57 kB` 0-dep!) gives agents **three complementary baking pipelines** sharing one unified `@holtjs/stage` atlas contract:

- **`craft` CLI & `@holtjs/craft/cli`** (**Zero-Context-Tax `Skill + CLI` Asset Workflow**): Run `npx @holtjs/craft presets | bake-hd | bake-pixel | ai3d | rig-25d | wash | inspect-glb` directly from `package.json` scripts, CI pipelines, or AI coding agent shells (`skills/craft/SKILL.md`).
- **`@holtjs/craft/wash`** (**AI "Pixel Art" Picture -> Clean True-Pixel Sprite Frames**): Image models draw pixel art as big soft blocks on a flat backdrop — the wrong size, with a magenta fringe, and every frame at a different height. `washPixelSheet(rgba, width, height)` measures the block size and phase from where the colour edges fall (never from the picture size, so a resized or cropped picture still works; block may differ in x and y), fits a slightly bending block lattice per character, takes one median colour from the middle of each block, removes the key-colour backdrop with its fringe, spill and specks, then puts every frame in one cell size on **one ground line**, centred on the body rather than on a swinging arm or bag. Returns frames, a packed strip and a report (block size, how well the edges sit on the lattice, pixels removed, per-frame box and shift). Also: `renderPoseCard` (true-pixel poses -> big reference card for an image model), `renderWashPreview`, `encodeApngRgba`, CLI `craft wash`, and a CC0 grey-mannequin pose library in [`assets/mannequins/`](assets/mannequins/README.md) (git only, not in the npm package).
- **`@holtjs/craft/portrait25d`** (**Studio-Fidelity Single-Image 17-Layer 2.5D Live2D Auto-Rig Pipeline**): Dual-scale (`9` body layers + `8` 2× zoomed head layers) multimodal decomposition client (`createMultimodalPortraitDecomposer25D`) with 1:1 in-cell coordinate lock (`inFrameBoxNorm`), non-magenta `#00FF00`/`#0048FF`/`#00FFFF` chroma-key & warm-skin-safe 2D-EDT 5px despill (`extractChromaKeyAlpha25D`), `1024×1024` optical-anchor reference pixel lock, 49-vertex 2-submesh anatomical oral-cavity/lip-flap 5-vowel + smile mouth rig (`synthesizeMouthVowelMorphs25D`), 80-vertex Painter's-Aperture wink/blink/gaze-clipping eye rig (`blinkLeft`, `blinkRight`, `smile`), crown-locked 3D skull/jaw perspective projection + 6-strand hair pendulum inertia (`evaluatePortraitPoseDeform25D`), 13-gate extreme-pose + reference-IoU verifier (`verifyPortraitBundle25D`), and `< 0.5s` zero-API `--repack` / `--tweak` / `--rekey` workspace.
- **`@holtjs/craft/ai3d`** (**Reference Photo / Prompt -> Stylized Auto-Rigged 3D `.glb`**): Built-in `'cozy-island-chibi'` (`2.1:1` rounded chibi head-to-body ratio, `35°` A-pose limb separation, warm matte clay/cloth finish) & `'stylized-quadruped-companion'` presets, `prepareReferenceImageFor3D` (`1:1` studio square crop/pad + photo color extraction), `createTripo3DClient` & `runStylizedCharacterPipeline3D` (`v3` & `v2` OpenAPI text/image -> model -> Auto-Rig -> retarget -> `.glb`), binary `inspectGlbBytes3D` / `normalizeGlbBytes3D` (`minY = 0` grounding, height normalization & `KHR_materials_specular` matte calibration), zero-API skinned `.glb` generators (`createCozyChibiVillagerGlb`, `createStylizedQuadrupedGlb`), and `parseChibiCharacterDesignSpec3D`.
- **`@holtjs/craft/three`** (`10.0 kB` gz — **GPU Three.js 2:1 Isometric Mesh, Rig & GLB Baker**, optional `three` peer): Orthographic `45°/30°` rig matching `@holtjs/stage/projection` (`Camera25D`) 1:1, procedural `createThreeKit` (`box`, `cyl`, `cone`, `ball`, `limb`, `blob`, `sblob`, `tube`, `blade`, `frond`, `flame`, `log`, `torus`, `prism`, `beam`, `bar`, `face`, `icon`) & `createThreeCharKit` (`humanoid`, 2-bone leg IK `solveLeg`, `gait`, `handAnchor`), **automatic tight alpha silhouette cropping** (`~50–75%` smaller atlases while shifting `ax/ay` & `anchors` in exact lockstep), **camera-space GPU normal maps**, and **self-lit emissive glow masks + `emissiveCenter`** for night-time flames/lanterns!
- **`@holtjs/craft/hd3d`** (`19.3 kB` gz — **Pure-CPU Zero-Three.js Smooth 2:1 Isometric HD 3D Baker**): 3×3 SSAA anti-aliased analytical raytracer with exact surface normals, smooth dark ink outlines, soft ground AO shadows, **true 3D camera-space normal maps**, seamless painted `64×64` Dual-Grid terrain (`bakeHdDualGridSheet`), and `HD_ISO_PRESETS` — runs in pure Node with zero browser/GPU.
- **`@holtjs/craft/rig3d` + `/tilemap` + `/pixel`** (`33.2 kB` gz — **Crisp Pixel Art & Autotiles**): ~0.4 ms/frame pixel 3D→2D character/prop baker with 9 projected sockets (`PIXEL_FANTASY_PRESETS`), textured 16-tile Dual-Grid & 47-tile Blob wall/fence sheets, `PixelCanvas`, and pure-TS compressed `encodePngRgba`.
- **`@holtjs/craft/atlas` + `/inspect`** (`6.6 kB` gz): Shelf sprite/normal/emissive atlas packer (`packSpriteAtlas`, `registerAtlasOnStage`, `registerThreeAtlasOnStage`) + checkerboard visual QA contact sheet (`renderContactSheet`).

## Install

```bash
pnpm add @holtjs/craft
# Optional — only when using @holtjs/craft/three:
pnpm add -D three
```

## Quick Start — Three.js 2:1 Isometric Baker (`@holtjs/craft/three`)

```ts
import * as THREE from 'three';
import { createThreeBaker, createThreeKit, createThreeCharKit, registerThreeAtlasOnStage } from '@holtjs/craft/three';

const kit = createThreeKit(THREE);
const ck = createThreeCharKit(THREE);

const baker = createThreeBaker(THREE, {
  scale: 2,          // 2x HiDPI sprites matching Camera25D (45° yaw, 30° pitch)
  trim: true,        // 50-75% smaller atlas; shifts ax/ay & hand anchors automatically!
  bakeNormals: true, // camera-space GPU normal map for @holtjs/stage/lighting
  bakeEmissive: true // self-lit glow mask + emissiveCenter for night flames/lanterns
});

const { atlas } = baker.bakeGroups({
  struct: [{
    name: 'struct/campfire#0',
    build: () => kit.group(kit.log(3, 18), kit.flame(28, 9, kit.C.fireOrange, { bend: 2 })),
  }],
});

// Pure-TS compressed PNGs + JSON frame table ({ scale, yaw, pitch, size, frames })
const pngBytes = atlas.toPng();
const normalPngBytes = atlas.toNormalPng();
const emissivePngBytes = atlas.toEmissivePng();
baker.dispose();
```

## Quick Start — Zero-Browser Pure-CPU HD 3D (`@holtjs/craft/hd3d`)

```ts
import { HD_ISO_PRESETS, bakeHdCharacterSheet, bakeHdDualGridSheet, renderHdPropSheet } from '@holtjs/craft/hd3d';

const explorer = bakeHdCharacterSheet(HD_ISO_PRESETS.explorerBody, {
  cellSize: 96,
  ss: 3,
  dirs: 4,
  cosmetics: [HD_ISO_PRESETS.cosmetics.goldenPickaxe, HD_ISO_PRESETS.cosmetics.expeditionTorch],
  bakeNormals: true,
});
const ballista = renderHdPropSheet(HD_ISO_PRESETS.props.ballistaTurret, { resolutionScale: 2.25, ss: 3 });
const turf = bakeHdDualGridSheet({ id: 'turf', tileSize: 64, baseColor: '#22c55e', accentColor: '#86efac', style: 'grass' });
```

## Quick Start — Wash an AI-Drawn "Pixel Art" Sheet into Game-Ready Frames (`@holtjs/craft/wash`)

```ts
import { washPixelSheet, renderWashPreview, encodeApngRgba } from '@holtjs/craft/wash';
import { encodePngRgba } from '@holtjs/craft/pixel';

// rgba: any RGBA8 picture an image model drew as blocky pixel art on a flat backdrop (e.g. 2160x1620, 2 rows x 4 poses)
const { frames, sheet, report } = washPixelSheet(rgba, width, height, { layout: [2, 4] });

report.block;        // e.g. [10.85, 10.67] source pixels per true pixel, measured from the picture
report.latticeFit;   // 0..1, share of colour edges on the block lattice (below ~0.7: soft or not blocky)
report.groundY;      // every frame's lowest opaque row sits on this row of its cell
report.warnings;     // plain-language reasons to distrust the result (empty when all is well)

const stripPng = encodePngRgba(sheet.width, sheet.height, sheet.rgba);            // 1x, transparent
const look = renderWashPreview(sheet, { scale: 4, background: '#5c8a4e' });         // 4x on green, to look at
const loop = encodeApngRgba(frames, { delayMs: 125 });                              // looping animated PNG
```

Options: `block` / `grid` (when you already know the block size or count), `key` (`'auto'` border colour, `'none'`, or a colour), `layout: [rows, columns]`, `cell`, `ground: 'frame' | 'row'` (`'row'` keeps jumps), `anchorX: 'body' | 'box'`, `speckSize`, `despill`, `keyTolerance`, `keyHueTolerance`.

## AI Agent Skill + `craft` CLI

```bash
npx skills add botiverse-play/craft

# Zero-config CLI asset baking & 3D .glb generation:
npx @holtjs/craft presets --json
npx @holtjs/craft bake-hd --preset explorerBody --normals --contact-sheet --out-dir ./assets/explorer
npx @holtjs/craft bake-pixel --tileset blob47 --base-color "#94a3b8" --out-dir ./assets/walls
npx @holtjs/craft ai3d --name Clover --headwear leaf-sprout --outfit "#6ab089" --out ./assets/clover.glb
npx @holtjs/craft rig-25d --in ./portrait.jpg --api-key-file ./token.txt --out-dir ./assets/hero25d --json
# Idempotent local fine-tuning (dx > 0 = right, dy > 0 = up; preserves auto-aligned placementBoxNorm):
npx @holtjs/craft rig-25d --out-dir ./assets/hero25d --repack --tweak "collar_ribbon:dy=0.03,scale=1.12;back_hair:sy=0.9"
npx @holtjs/craft rig-25d --preset scholar-mage --name Lyra --out-dir ./assets/lyra25d
npx @holtjs/craft inspect-glb ./assets/clover.glb --json
# Wash an AI-drawn blocky "pixel art" sheet into true-pixel frames on one ground line (strip.png, preview.png, anim.png, report.json):
npx @holtjs/craft wash ./walk-sheet.png --layout 2x4 --out-dir ./assets/courier-walk
```

## License

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE). The pose mannequins in `assets/mannequins/` are third-party CC0 1.0 art (see the README there); they are not part of the npm package.
