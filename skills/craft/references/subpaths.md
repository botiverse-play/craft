# `@holtjs/craft` Subpath API Reference

All symbols verified against `src/*.ts` (`@holtjs/craft@0.2.0`, 7 subpaths, 0 runtime dependencies, 0 DOM globals).

## `@holtjs/craft` (Barrel)
- Default & named `Craft` namespace + all exports from `./hd3d`, `./pixel`, `./rig3d`, `./tilemap`, `./atlas`, and `./inspect`.

## `@holtjs/craft/hd3d` (Smooth 2:1 Isometric HD 3D Baker)
- Character Bakers: `renderHdCharacterCell(bodyOrCustom, animOrClip, frame?, yawRad?, opts?)` -> `HdRenderedCell` (`{ width, height, rgba, normalRgba }`), `bakeHdCharacterSheet(bodyOrCustom, opts?)` -> `HdBakedCharacterSheet`
- Prop Bakers: `renderHdPropSprite(spec, dir4?, opts?)` -> `HdRenderedCell`, `renderHdPropSheet(spec, opts?)`
- Smooth Painted Terrain Baker: `bakeHdDualGridSheet(spec)` -> `HdBakedTileset` (`64x64` default seamless 16-tile Dual-Grid + normal map)
- Presets: `KRAFTEERS_PRESETS` (`explorerBody`, `tombMummyBody`, `cosmetics.{goldenPickaxe,expeditionTorch}`, `clips.{swing,shamble}`, `props.{pharaohObelisk,ballistaTurret,fortressWall,stylizedTree}`)
- Types: `HdCameraOptions`, `HdBakeCharacterOptions`, `HdBakedCharacterSheet`, `HdRenderedCell`, `HdPropRenderOptions`, `HdDualGridSpec`, `HdBakedTileset`

## `@holtjs/craft/pixel`
- Color & Ramps: `parseHexRgb(hex)`, `rgbToHex(rgb)`, `mixRgb(a, b, t)`, `derivePixelRamp(hexOrRgb)` (`[light, base, shade, outline]`), `derivePaletteVariants(baseHex, count?)`
- `PixelCanvas`: `.clear()`, `.setPixel()`, `.getPixel()`, `.fillRect()`, `.strokeRect()`, `.fillEllipse()`, `.drawLine()`, `.blit()`, `.flipX()`, `.applyOrderedDither()`, `.addSelectiveOutline()`, `.addContactShadow()`, `.clone()`, `.toPng()`
- Declarative Grid & PNG: `compilePixelGrid(spec, opts?)`, `encodePngRgba(width, height, rgba)` (pure-TS Fixed-Huffman LZ77 RFC-2083 PNG encoder)
- Types: `Rgb`, `Rgba`, `Ramp4`, `PixelSpriteLike`, `AsciiPixelGridSpec`, `CompilePixelGridOptions`

## `@holtjs/craft/rig3d` (Crisp Pixel 3D→2D & Socket Baker)
- Multi-Direction Character Baker & Presets: `bakeDirectionalCharacterSheet(bodyOrCustom, opts?)`, `GRAVEYARD_PRESETS` (`keeperBody`, `zombieBody`, `cosmetics.{ironAxe,blazingTorch}`, `clips.{chop,shamble}`, `props.{tombstone,woodenChest,stoneFurnace,arrowTower,ancientPine}`)
- 3D Skeleton, Kinematics & 9-Socket Projection: `RIG_BODIES`, `RIG_BONE_NAMES`, `RIG_SOCKET_NAMES`, `BUILTIN_ANIM_FRAMES`, `createRigState`, `updateRigMatrices`, `reachArm`, `getBodySockets`, `projectWorldPoint2D`, `projectSocket2D`, `projectAllSockets2D`, `evaluateBuiltinPose`, `evaluateRigClip`, `rigClipFrameCount`, `compileCustomBodySpec`
- Analytical 3D->2D Rasterizers: `renderRigPose`, `renderRigClipStrip`, `renderBodyAnimStrip`, `renderCosmeticSprite`, `compositeSpriteRgba`, `renderDecorPropSprite`, `renderDecorPropSheet`, `renderBodyRestPreview`
- Strict Validators: `validateRigCosmetic`, `validateRigClip`, `validateRigCustomBody`, `validateRigDecorProp`, `validateRigPrimitiveList`, `validateRigPixelSprite`

## `@holtjs/craft/tilemap`
- Autotile Masks: `computeDualGridMask(tl, tr, bl, br)`, `computeBlob47Index(...)`, `BLOB47_CANONICAL_MASKS`
- Pixel Tileset & Normal-Map Bakers: `bakePixelDualGridSheet(spec)`, `bakePixelBlob47Sheet(spec)`, `bakeNormalMapRgba(rgba, width, height, opts?)`
- Types: `TerrainTextureStyle`, `PixelDualGridSpec`, `PixelBlob47Spec`, `BakedPixelTileset`

## `@holtjs/craft/atlas`
- `packSpriteAtlas(items, opts?)` -> `PackedSpriteAtlas` (`.width`, `.height`, `.rgba`, `.normalRgba`, `.frames`, `.toPng()`, `.toNormalPng()`)
- Stage Integration: `writeRgbaToCanvas(sprite, createCanvas)`, `registerAtlasOnStage(scene, textureKey, atlas, createCanvas)`
- Types: `AtlasInputItem`, `PackedFrameRect`, `PackAtlasOptions`, `PackedSpriteAtlas`, `StageSceneTextureHost`, `MinimalCanvas2D`

## `@holtjs/craft/inspect`
- `renderContactSheet(items, opts?)` -> `ContactSheetResult` (`{ width, height, scale, rgba, png }`)
- Types: `InspectMarker`, `ContactSheetItem`, `ContactSheetOptions`, `ContactSheetResult`
