# `@holtjs/craft` Subpath API Reference

All symbols verified against `src/*.ts` (`@holtjs/craft@0.7.0`, 8 subpaths, 0 forced runtime dependencies).

## `@holtjs/craft` (Barrel)
- Default & named `Craft` namespace + all exports from `./hd3d`, `./three`, `./pixel`, `./rig3d`, `./tilemap`, `./atlas`, and `./inspect`.

## `@holtjs/craft/three` (Three.js 2:1 Isometric Mesh, Rig & GLB Baker — `three` optional peer)
- Core Baker: `createThreeBaker(THREE, config?)` -> `ThreeIsometricBaker` (`.view`, `.renderer`, `.scene`, `.camera`, `.renderSprite()`, `.bakeDef()`, `.bakeGroups()`, `.packAtlas()`, `.dispose()`)
- Pure RGBA Post-Processing & Tight Trim: `addSilhouetteOutlineRgba(rgba, w, h, opts?)`, `trimRenderedSprite(sprite, padPx?)`, `THREE_DEFAULT_VIEW`
- Modelling & Humanoid Rig Kits: `createThreeKit(THREE)` (`C`, `TAU`, `rng`, `mat`, `mk`, `group`, `at`, `box`, `cyl`, `cone`, `ball`, `limb`, `blob`, `sblob`, `tube`, `blade`, `frond`, `flame`, `log`, `torus`, `prism`, `span`, `beam`, `bar`, `logBetween`, `frameBox`, `face`, `centre`, `icon`), `createThreeCharKit(THREE)` (`cap`, `ring`, `rag`, `spike`, `solveLeg`, `humanoid`, `REST`, `apply`, `gait`, `handAnchor`, `boot`), `THREE_CRAFT_PALETTE`
- Stage Integration: `registerThreeAtlasOnStage(scene, textureKey, atlas, createCanvas)` (registers `${textureKey}`, `${textureKey}_normal`, and `${textureKey}_emissive`)
- Types: `ThreeNamespace`, `ThreeViewConfig`, `ThreeRenderSpriteOptions`, `ThreeRenderedSprite`, `ThreeStaticModelDef`, `ThreeCharacterModelDef`, `ThreeModelDef`, `ThreeBakedItem`, `ThreeAtlasFrame`, `ThreeAtlasJson`, `ThreePackedAtlas`, `ThreeHumanoidSpec`, `ThreeHumanoidRig`, `ThreeHumanoidPose`, `ThreeGaitOptions`

## `@holtjs/craft/hd3d` (Pure-CPU Smooth 2:1 Isometric HD 3D Baker)
- Character Bakers: `renderHdCharacterCell(bodyOrCustom, animOrClip, frame?, yawRad?, opts?)` -> `HdRenderedCell` (`{ width, height, rgba, normalRgba }`), `bakeHdCharacterSheet(bodyOrCustom, opts?)` -> `HdBakedCharacterSheet`
- Prop Bakers: `renderHdPropSprite(spec, dir4?, opts?)` -> `HdRenderedCell`, `renderHdPropSheet(spec, opts?)`
- Smooth Painted Terrain Baker: `bakeHdDualGridSheet(spec)` -> `HdBakedTileset` (`64x64` default seamless 16-tile Dual-Grid + normal map)
- Presets: `HD_ISO_PRESETS` (`explorerBody`, `tombMummyBody`, `cosmetics.{goldenPickaxe,expeditionTorch}`, `clips.{swing,shamble}`, `props.{pharaohObelisk,ballistaTurret,fortressWall,stylizedTree}`)

## `@holtjs/craft/pixel`
- Color & Ramps: `parseHexRgb(hex)`, `rgbToHex(rgb)`, `mixRgb(a, b, t)`, `derivePixelRamp(hexOrRgb)`, `derivePaletteVariants(baseHex, count?)`
- `PixelCanvas`, `compilePixelGrid(spec, opts?)`, `encodePngRgba(width, height, rgba)` (pure-TS Fixed-Huffman LZ77 PNG encoder)

## `@holtjs/craft/rig3d` (Crisp Pixel 3D→2D & Socket Baker)
- `bakeDirectionalCharacterSheet`, `PIXEL_FANTASY_PRESETS`, `RIG_BODIES`, `createRigState`, `projectAllSockets2D`, `renderRigPose`, `renderDecorPropSprite`, `renderDecorPropSheet`, `validateRig*`

## `@holtjs/craft/tilemap`
- `computeDualGridMask`, `computeBlob47Index`, `BLOB47_CANONICAL_MASKS`, `bakePixelDualGridSheet`, `bakePixelBlob47Sheet`, `bakeNormalMapRgba`

## `@holtjs/craft/atlas`
- `packSpriteAtlas(items, opts?)`, `writeRgbaToCanvas(sprite, createCanvas)`, `registerAtlasOnStage(scene, textureKey, atlas, createCanvas)`

## `@holtjs/craft/inspect`
- `renderContactSheet(items, opts?)` -> `ContactSheetResult` (`{ width, height, scale, rgba, png }`)
