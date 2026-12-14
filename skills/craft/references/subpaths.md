# `@holtjs/craft` Subpath API Reference

All symbols verified against `src/*.ts` (`@holtjs/craft@0.12.0`, 11 subpaths + `craft` CLI binary, 0 forced runtime dependencies).

## `@holtjs/craft` (Barrel)
- Default & named `Craft` namespace + all exports from `./hd3d`, `./three`, `./pixel`, `./rig3d`, `./tilemap`, `./atlas`, `./inspect`, `./ai3d`, `./portrait25d`, and `./cli`.

## `@holtjs/craft/cli` (`craft` CLI Binary & Programmatic Runner)
- Binary: `craft` (`npx @holtjs/craft presets | bake-hd | bake-pixel | ai3d | rig-25d | inspect-glb`)
- Programmatic API: `CRAFT_CLI_VERSION`, `parseCraftCliArgs(argv)`, `runCraftCli(argv, io)`, `createInMemoryCraftCliIo(initialFiles?)`, `type CraftCliIo`, `type ParsedCraftCliArgs`

## `@holtjs/craft/wash` (AI-Drawn Blocky "Pixel Art" Picture -> Clean True-Pixel Frames)
- `washPixelSheet(rgba, width, height, opts?)` -> `{ frames, sheet, cell, report }`. `opts`: `block?: number | [x, y]`, `grid?: [columns, rows]`, `key?: 'auto' | 'none' | '#RRGGBB' | [r, g, b]`, `keyTolerance?` (72), `keyHueTolerance?` (25), `despill?` (true), `speckSize?` (2), `layout?: [rows, columns]`, `mergeGap?` (3), `cell?: number | [w, h]`, `padding?` (1), `ground?: 'frame' | 'row'`, `anchorX?: 'body' | 'box'`, `sheetColumns?`.
- `report`: `block`, `phase`, `blockSource` (`'measured' | 'given' | 'unit'`), `coherence`, `unevenness`, `latticeFit`, `key`, `keyHex`, `backgroundPixels`, `fringePixelsRemoved`, `spillPixelsRecoloured`, `speckPixelsRemoved`, `strayPartsDropped`, `keyTintedPixelsLeft`, `cell`, `groundY`, `anchorX`, `warnings`, and `frames[i]`: `row`, `column`, `sourceBox`, `block`, `unevenness`, `latticeFit`, `box`, `shift`, `bodyX`, `lift`, `opaquePixels`, `clippedPixels`.
- `measureBlockGrid(rgba, width, height, opts?)` -> `{ block, phase, coherence }` (whole-picture estimate only).
- `renderPoseCard(frames, { layout?, size?, block?, key? })` -> big blocky reference card; `sliceSheetFrames(rgba, width, height, cell)`; `packWashFrames(frames, columns?)`.
- `renderWashPreview(image, { scale?, background? })`, `encodeApngRgba(frames, { delayMs?, loops? })`, `countKeyTintedPixels(image, key?, tolerance?)`, `createKeyTintTest(key, tolerance?, hueTolerance?)`.
- CLI: `craft wash <picture.png|jpg> --out-dir <dir> [--layout RxC] [--block n|x,y] [--grid CxR] [--key auto|none|#HEX] [--cell n|WxH] [--ground frame|row] [--anchor body|box] [--columns n] [--frames] [--preview-scale n] [--preview-bg #HEX] [--fps n] [--json]`.

## `@holtjs/craft/portrait25d` (Single-Image 17..19-Layer Native-Alpha 2.5D Deformable Portrait Auto-Rig Pipeline)
- Schema & Presets: `PORTRAIT_LAYERS_25D`, `PORTRAIT_EXTENDED_LAYERS_25D`, `PORTRAIT_PRESETS_25D`, `PORTRAIT_VOWELS_25D`, `GEMINI_INTERACTIONS_API_REVISION_25D`, `NATIVE_ALPHA_NOISE_FLOOR_25D`, `INTERACTIONS_ASPECT_RATIOS_25D`, `buildInteractionsDecompositionPrompts25D`, `buildDualScaleDecompositionPrompts25D`, `selectOptimalChromaKey25D`, `detectHeadCropBoxNorm25D`
- Multimodal Decomposer, Native Interactions Assembler, Image Codecs & Tweaks: `createMultimodalPortraitDecomposer25D`, `chooseInteractionsFrame25D`, `frameImageOnWhitePage25D`, `cropReturnedLayerFromPage25D`, `zeroTransparentNoiseAlpha25D`, `computeReferenceSquareFrameNorm25D`, `detectInteractionsHeadBoxPixels25D`, `ensureNativeNeckSeamOverlap25D`, `assembleInteractionsLayers25D`, `decodeImageRgbaAsync25D`, `decodeJpegRgba25D`, `encodeJpegRgba25D`, `decodePngRgbaAsync25D`, `extractChromaKeyAlpha25D`, `normalizeReferencePortrait25D`, `registerExtractedLayersToReference25D`, `decomposeCompositeSheetsToLayers25D`, `parsePortraitLayerTweaks25D`, `applyPortraitLayoutTweaks25D`, `createProceduralPortraitLayers25D`, `runPortraitAutoRigPipeline25D`
- CV, Meshing & Packing: `compute2dEdtSq25D`, `cleanPortraitLayerAlpha25D`, `bowyerWatsonDelaunay25D`, `triangulatePortraitLayer25D`, `synthesizeMouthVowelMorphs25D`, `packPortraitBundle25D`, `serializePortraitBundleJson25D`, `deserializePortraitBundle25D`
- Real-Time Deformer, Hair Inertia, Visemes & 13-Gate QA: `createPortraitRigState25D`, `resetPortraitRigState25D`, `stepPortraitPhysics25D`, `evaluateVisemeWeights25D`, `evaluatePortraitPoseDeform25D`, `verifyPortraitBundle25D`, `renderPortraitPoseRgba25D`, `renderPortraitQaSheet25D`

## `@holtjs/craft/ai3d` (Stylized Auto-Rigged 3D `.glb` Pipeline)
- Presets & Image Prep: `STYLE_PRESETS_3D`, `buildStylized3DPrompt`, `prepareReferenceImageFor3D`, `extractReferenceImagePalette`, `parseChibiCharacterDesignSpec3D`
- Binary `.glb` Synthesis, Inspection & Normalization: `createCozyChibiVillagerGlb`, `createStylizedQuadrupedGlb`, `inspectGlbBytes3D`, `normalizeGlbBytes3D`
- Cloud OpenAPI Auto-Rig Client: `createTripo3DClient`, `runStylizedCharacterPipeline3D`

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
