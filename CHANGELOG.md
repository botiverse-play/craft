# Changelog

All notable changes to `@holtjs/craft` are documented in this file.

## [0.1.0] - 2026-12-04

### Added
- Initial release of **`@holtjs/craft`** (6 zero-dependency, zero-DOM ESM subpaths):
  - `@holtjs/craft/pixel`: `PixelCanvas`, `derivePixelRamp`, `derivePaletteVariants`, `compilePixelGrid`, and pure-TS `encodePngRgba`.
  - `@holtjs/craft/rig3d`: Analytical 3D→2D character, custom humanoid/monster, cosmetic, and `26°` oblique decor-prop rasterizer (~0.4 ms/frame), 9 projected 2D sockets, `bakeDirectionalCharacterSheet`, and `GRAVEYARD_PRESETS` (`keeperBody`, `zombieBody`, `ironAxe`, `blazingTorch`, `chop`, `shamble`, `tombstone`, `woodenChest`, `stoneFurnace`, `arrowTower`, `ancientPine`).
  - `@holtjs/craft/tilemap`: Textured 16-tile Oskar Stålberg Dual-Grid (`bakePixelDualGridSheet`), 47-tile Blob (`bakePixelBlob47Sheet`), and 3×3 Sobel normal-map baker (`bakeNormalMapRgba`).
  - `@holtjs/craft/atlas`: Shelf sprite & normal-map atlas packer (`packSpriteAtlas`) + `registerAtlasOnStage`.
  - `@holtjs/craft/inspect`: 4× nearest-neighbor checkerboard contact sheet & socket/baseline inspector (`renderContactSheet`).
  - Bundled `skills/craft/SKILL.md`, `skills/craft/references/subpaths.md`, `llms.txt`, and `examples/graveyard-sheet.mjs`.
