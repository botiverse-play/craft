# Changelog

All notable changes to `@holtjs/craft` are documented in this file.

## [0.2.0] - 2026-12-04

### Added
- **`@holtjs/craft/hd3d`** (`18.9 kB` gz — zero-Three.js Smooth 2:1 Isometric HD 3D Sprite & Terrain Baker):
  - `renderHdCharacterCell` & `bakeHdCharacterSheet`: 3×3 SSAA anti-aliased `45°/30°` 2:1 isometric character baker (`96×96` default cells) with exact analytical local-gradient surface normals, saturated Blinn-Phong + hemisphere + rim lighting, smooth Euclidean dark ink silhouette + depth-crease outlines, soft 2:1 ground AO contact shadows, and **true 3D camera-space tangent normal maps** (`normalRgba`).
  - `renderHdPropSprite` & `renderHdPropSheet`: Smooth high-resolution 1-dir / 4-dir 2:1 isometric world prop baker with paired analytical normal maps.
  - `bakeHdDualGridSheet`: Seamless hand-painted `64×64` 16-tile Oskar Stålberg Dual-Grid terrain baker with periodic fBM noise, beveled flagstones, sunlit transition lips, and smooth dark ink borders.
  - `KRAFTEERS_PRESETS`: Ready-to-bake *Krafteers: Tomb Defenders*-style presets (`explorerBody`, `tombMummyBody`, `cosmetics.{goldenPickaxe,expeditionTorch}`, `clips.{swing,shamble}`, `props.{pharaohObelisk,ballistaTurret,fortressWall,stylizedTree}`).
  - Added `examples/krafteers-hd-sheet.mjs` (`pnpm run example:krafteers`).

## [0.1.0] - 2026-12-04

### Added
- Initial release of **`@holtjs/craft`** (6 zero-dependency, zero-DOM ESM subpaths):
  - `@holtjs/craft/pixel`: `PixelCanvas`, `derivePixelRamp`, `derivePaletteVariants`, `compilePixelGrid`, and pure-TS Fixed-Huffman LZ77 `encodePngRgba`.
  - `@holtjs/craft/rig3d`: Analytical 3D→2D character, custom humanoid/monster, cosmetic, and `26°` oblique decor-prop rasterizer (~0.4 ms/frame), 9 projected 2D sockets, `bakeDirectionalCharacterSheet`, and `GRAVEYARD_PRESETS`.
  - `@holtjs/craft/tilemap`: Textured 16-tile Oskar Stålberg Dual-Grid (`bakePixelDualGridSheet`), 47-tile Blob (`bakePixelBlob47Sheet`), and 3×3 Sobel normal-map baker (`bakeNormalMapRgba`).
  - `@holtjs/craft/atlas`: Shelf sprite & normal-map atlas packer (`packSpriteAtlas`) + `registerAtlasOnStage`.
  - `@holtjs/craft/inspect`: Nearest-neighbor checkerboard contact sheet & socket/baseline inspector (`renderContactSheet`).
  - Bundled `skills/craft/SKILL.md`, `skills/craft/references/subpaths.md`, `llms.txt`, and `examples/graveyard-sheet.mjs`.
