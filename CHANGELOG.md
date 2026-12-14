# Changelog

All notable changes to `@holtjs/craft` are documented in this file.

## [0.13.0] - 2026-12-14

### Added
- **`@holtjs/craft/wash` — wash an AI-drawn blocky "pixel art" picture into clean true-pixel sprite frames (`washPixelSheet`, CLI `craft wash`)**:
  - Measures the block size and phase from where colour edges fall (comb response over the edge profile, refined to sub-pixel, x and y separately) instead of dividing the picture size by an assumed count, so resized, cropped or non-square-scaled pictures restore correctly. A caller may still pass `block` or `grid`. Pictures that are already 1:1 are detected (`blockSource: 'unit'`).
  - Fits one block lattice per character that may bend a little to follow the real edges (image models draw uneven blocks), then takes the median colour of the middle of each block (robust to blur, JPEG and noise).
  - Removes the key-colour backdrop (default: dominant border colour) including tints and shades of it at the outline, recolours key-tinted outline pixels and spill sealed inside a sprite, and drops detached specks.
  - Finds the characters, orders them row by row, and places every frame in one cell on one ground line, centred on the head/torso mass (`anchorX: 'body'`); `ground: 'row'` keeps vertical motion.
  - Returns frames, a packed strip/sheet and a report (`block`, `latticeFit`, `unevenness`, pixels removed, per-frame box and shift, plain-language `warnings`).
  - Helpers: `measureBlockGrid`, `renderPoseCard` (true-pixel poses -> big reference card for an image model), `sliceSheetFrames`, `packWashFrames`, `renderWashPreview`, `encodeApngRgba` (looping animated PNG), `countKeyTintedPixels`.
  - Tests: a known 8-frame sheet baked by `rig3d`, blown up to 10 px blocks, then shifted, scaled by 0.95 / 0.98 / 1.03 / 1.07 / 1.06x0.94, blurred, noised and JPEG-compressed comes back with 0 wrong pixels (exact colours for shift, scale and blur 1; within 24/255 per channel under blur 2 + JPEG + noise).
- **CC0 mannequin pose library (`assets/mannequins/`, git repository only — not in the npm package)**: 24 grey mannequin sheets (4 body sizes x 8-direction / 4-direction x idle / walk / run) and 14 everyday action sheets copied unchanged from `cayden970207/nb3-pixel-character-craft` (art CC0 1.0), with a rewritten `catalog.json`. Credited in `NOTICE`.

## [0.12.2] - 2026-12-09

### Fixed
- **Constant-Thickness Parallel-Ribbon Eyelid Parameterization & Smooth Closed-Blink Crescent (`synthesizeEyeApertureMesh25D`, `buildAnatomicalEyeApertureCleanedLayer25D`, `measureEyeScleraAnatomy25D`)**:
  - Fitted the open upper-eyelid leading contour (`leftUpperContour` / `rightUpperContour`) directly to a regularized 3-term cosine arch over the artist's real `upper_lashes` lower edge across all 9 columns (eliminating the `inAp` corner kink inside anime eyelash wings) and paired it with a parallel upper socket anchor (`yTopOpen = yUpperOpen + lidRibbonH`, `yTopClosed = yClosed + lidRibbonH * 1.03`) so vertical strip thickness stays uniform (`1.03×` across all columns instead of `3.06×` center stretch vs `1.06×` wing stretch), eliminating the mid-lash `ω` wave on `2×`-zoomed closed blinks (`04 BLINK`).
  - Unioned `measureEyeScleraAnatomy25D` vertical aperture bounds with `iris_left` / `iris_right` and kept the lower eyelid stationary during pure blinks while sweeping the upper eyelid curtain cleanly below the bottom iris rim (`-1.00 * eApRy`).

## [0.12.1] - 2026-12-09

### Fixed & Added
- **2D Orthographic Face-Centered Live2D Cranial Deformer (`evaluatePortraitPoseDeform25D`)**:
  - Replaced neck-centered perspective projection (`persp = 1 / (1 - z / 2.6)`) with an orthographic face-centered cranial ellipsoid solver measured directly from `face_base`, eye centers, and mouth anchors (`faceCx`, `faceCy`, `faceRx`, `faceRy`).
  - Eliminates vertical diagonal eye/cheek parallelogram shear on pure horizontal yaw (`dy === 0.000px` across eyes, irises, and cheeks at `±28°` yaw when `pitch = 0, roll = 0`).
  - Scales outer `face_base` jaw follow proportionally to measured `faceRy` (`2.4%` of half-face height instead of a fixed chibi constant) and anchors pitch rotation to the upper-face dome (`nodRelief = 0` on skin, subtle upward chin foreshortening + jawline width retention, cylindrical upper-neck stem taper in `ensureNativeNeckSeamOverlap25D`), eliminating long-face chin stretching and collar float on `yaw +28°` and `pitch +18°`.
- **Co-Registered Zero-Notch 49-Vertex Mouth Rig & `alpha < 20` Noise Floor (`synthesizeMouthVowelMorphs25D`, `buildAnatomicalMouthCleanedLayer25D`, `NATIVE_ALPHA_NOISE_FLOOR_25D = 20`)**:
  - Inpaints any residual dark closed-mouth pixels directly on `face_base` behind the mouth, stores the artist's closed lip stroke on a transparent `2×7` base submesh (`Submesh 0`), and renders the `5×7` framed watercolor oral cavity (`Submesh 1`, collapsed to exact zero-area line at rest) cleanly on top when opening `A/I/U/E/O` vowels, eliminating downward skin-flap V-notches on `VOWEL A` and outer corner marks on `VOWEL O`/`U`.
  - Raised default `NATIVE_ALPHA_NOISE_FLOOR_25D` from `16` to `20` to strip faint transparent-PNG border micro-noise around eyelashes and lips cleanly out of the box.
- **12-Knob Deformer Fine-Tuning Schema & CLI `--tune` (`PortraitDeformTune25D`, `parsePortraitDeformTune25D`, `resolvePortraitDeformTune25D`)**:
  - Added user-facing deformation multipliers (`turnScale`, `nodScale`, `rollScale`, `depthParallax`, `cheekProfile`, `jawDrop`, `mouthOpenScale`, `mouthWidthScale`, `eyeGazeScale`, `browScale`, `hairSway`, `bodyFollow`, all defaulting to `1.0`), persisted losslessly in `rig-layout.json` and `portrait25d.json` and configurable instantaneously via `craft rig-25d --repack --tune "jawDrop=0.6,depthParallax=1.15,turnScale=0.95"`.

## [0.12.0] - 2026-12-09

### Added & Changed
- **Native Gemini `Interactions API` 10-Layer Registered `RGBA PNG` Decomposition (`POST /v1beta/interactions`, `Api-Revision: 2026-05-20`) (`@holtjs/craft/portrait25d` & `@holtjs/craft/cli`)**:
  - `createMultimodalPortraitDecomposer25D` and `craft rig-25d` now default to `apiMode: 'interactions'`, requesting **10 full-canvas registered transparent `RGBA PNG` body layers at `2K`** (`thinking_level: "high"`) followed by **10 zoomed `1024×1024` (`1K`) facial `RGBA PNG` layers** cropped directly from Pass 1's measured `head_intact` bounding box (`max(w, h) * 1.16`), completely eliminating `3×3`/`4×2` grid slicing, chroma-key backdrop fringes, and heuristic registration search (`0.0px` pixel offset!).
  - Added aspect-ratio page framing (`chooseInteractionsFrame25D`, `frameImageOnWhitePage25D`, `cropReturnedLayerFromPage25D`, `computeReferenceSquareFrameNorm25D`) across all 14 supported aspect ratios so `3:4`, `9:16`, `4:3`, and non-standard portrait dimensions preserve exact `1:1` isotropic proportions without horizontal stretching.
  - Added `zeroTransparentNoiseAlpha25D` (`NATIVE_ALPHA_NOISE_FLOOR_25D = 16`), `buildInteractionsDecompositionPrompts25D` (strictly omitting backdrop color words in native transparent mode), `detectInteractionsHeadBoxPixels25D`, `ensureNativeNeckSeamOverlap25D` (erasing top V-notch chin strokes while extending hidden neck skin behind the jaw and collar), and `assembleInteractionsLayers25D`.
- **Extended 19-Layer 3D Ear/Nose Parallax & Measured Alpha-Pixel Eye/Lash/Mouth Anatomy (`PORTRAIT_EXTENDED_LAYERS_25D`, `packPortraitBundle25D`)**:
  - Added optional native-alpha `'ears'` (`depthOffset: -0.02`, tucking naturally behind the far cheek during `±30°` yaw) and `'nose'` (`depthOffset: +0.215`, 3D nose-bridge parallax) alongside all 17 core layers, 100% compatible with `@holtjs/stage`'s `deserializeCraftPortraitBundle25D` and `PortraitRigRenderer25D`.
  - Measured per-eye `leftEyeCenter`, `rightEyeCenter`, `scleraRadii`, asymmetric `leftApRx`/`rightApRx`, and inner/outer canthus tilt directly from real `eye_sclera` alpha pixels, composited the artist's real Pass-2 `upper_lashes`, `lower_lashes`, and closed `mouth` pixels seamlessly onto bilinearly sampled `face_base` skin curtains (`0` color clamping, `0` synthetic catchlight circle overlay), and made `computeVertexDeformWeights25D` relative to measured `faceWorldRect` and layer bounds so `3:4` half-body necks and accessories deform naturally without collar detachment.
  - Cached raw `raw/interactions-body-00..09.png` and `raw/interactions-face-00..09.png` + `layers/{upper_lashes,lower_lashes}.png` in `craft rig-25d`, enabling zero-API `--repack`, `--repack --rekey` (`0.0px` registration drift), `--tweak` across all 19 layer IDs, and single-pass `--only-pass body|head` (`360s` default timeout for `interactions`, full `--api-mode generate-content` backwards compatibility).

## [0.11.1] - 2026-12-09

### Fixed
- **Zero-Mosaic Inpainted Base Layers & Feathered Eyelid Cheek Guards (`applyOpticalAnchorStack25D`)**: Removed the `12×12` spatial block bias diffusion grid and disabled reference pixel-stamping onto occluded/inpainted base layers (`face_base`, `torso`, `cloak_back`, `back_hair`), keeping smooth model-inpainted skin & clothing completely free of coarse block patches and eliminating pale rectangular stickers on lower-eyelid cheek guards (`buildAnatomicalEyeApertureCleanedLayer25D`).
- **Protruding Cranium Crown Clip & Hollow `back_hair` Face-Cutout Inpainting (`trimFaceBaseCrownUnderHair25D`, `fillBackHairInteriorHollow25D`)**: Smoothly feathers away excess bald skull pixels on `face_base` above the `(front_hair ∪ back_hair)` crown contour (while locking `maxBottomY` above the collar/scarf), and automatically bridges & vertically smooths hollow face-cutout holes inside `back_hair` so `±28°` head turns always reveal continuous rear hair behind the cheeks.
- **Exact Cell-to-World Affine Layout Lock on `--repack --rekey` & Hardened Gate 13 Head Recall (`decomposeCompositeSheetsToLayers25D`, `verifyPortraitBundle25D`)**: `--repack --rekey` now maps re-trimmed cell crops (`inFrameBoxNorm`) through the existing `rig-layout.json` cell-to-world affine transform (`preserveLayout`, `0.0px` layer shift when tuning `--despill` or `--alpha-trim`), while Gate 13 (`13-reference-rest-pose-alignment`) now also enforces head-zone foreground recall (`>= 86%`) and anatomical `face_base`-under-hair / `face_base`-above-torso ordering.

## [0.11.0] - 2026-12-09

### Added & Fixed
- **Studio-Fidelity 2.5D Live2D Auto-Rig: Optical-Anchor Pixel Lock, Dual-Zone Anatomical Mouth, Painter's-Aperture Wink/Smile Eye Rig & Crown-Locked 3D Hair Parallax (`@holtjs/craft/portrait25d` & `@holtjs/craft/cli`)**:
  - **Optimal Non-Magenta Chroma Backdrop & Luminance-Preserving Warm-Skin-Safe Despill (`selectOptimalChromaKey25D`, `extractChromaKeyAlpha25D`)**: Replaced `#FF00FF` magenta backdrop selection with pure chroma green (`#00FF00`), royal blue (`#0048FF`), and pure cyan (`#00FFFF`), eliminating chromatic overlap with warm anime skin, blush, and coral lips; upgraded `extractChromaKeyAlpha25D` with luminance-preserving uniform-hue scaling and warm-skin/coral-lip protection so even legacy `#FF00FF` 4:2:0 JPEG sheets at `--despill 1.55` never shift warm facial skin or lips toward yellow-green.
  - **1:1 In-Frame Coordinate Lock & Isotropic `[0.96, 1.04]` Aspect Lock (`inFrameBoxNorm`, `sliceCompositeSheetLayer25D`, `matchLayerBoxToReferenceGrid25D`)**: Extracts direct in-cell `[0..1]` pixel bounding boxes mapped through `passBoxNorm` as a coordinate prior alongside `1024×1024` reference upload (`2K` output request with automatic HTTP 400 fallback) and locks aspect ratios to `[0.96, 1.04]`, preventing `--rekey --alpha-trim` adjustments from stretching facial proportions.
  - **`1024×1024` Optical-Anchor Reference Pixel Lock & Neck-Chin Line Eraser (`applyOpticalAnchorStack25D`, `ensureNeckChinPlug25D`)**: Upsamples extracted layers up to `576px` max side, locks visible unoccluded rest pixels (`86%` blend, excluding animated eye/brow/mouth sockets on `face_base`) to crisp `1024×1024` reference art while diffusing a `12×12` Laplace color-bias field into occluded inpainted regions, and replaces spurious horizontal chin-shadow lines on `neck` with a `face_base`-matched cel-shaded neck cylinder.
  - **Dual-Zone 49-Vertex 2-Submesh Anatomical Mouth Rig (`synthesizeMouthVowelMorphs25D`, `smileMorph`)**: Separates a tucked `3×7` watercolor oral cavity (tapered upper teeth dome, dark oral roof shadow, coral tongue, and inner anime lip contour) behind parting `2×7` upper and `2×7` lower cheek-matched lip skin flaps with a gentle closed anime smile curve (`A, I, U, E, O` + `smileMorph`).
  - **80-Vertex Painter's-Aperture Wink, Blink & Gaze-Clipping Eye Rig + Crown-Locked 3D Hair Depth (`eyeMorphs: { blinkLeft, blinkRight, smile }`, `evaluatePortraitPoseDeform25D`)**: Synthesizes dual specular catchlights, cheek-matched lower-eyelid gaze-clipping guards (`0` iris overflow at extreme gaze), and closing upper-eyelid skin curtains with double-eyelid creases and curved dark upper eyelashes supporting independent left/right eye winks (`blinkLeft`, `blinkRight`) and `smile` cheek squint, plus crown-locked 3D hair parallax (`strandT = 0` shared skull crown) eliminating hairline splits across `±20°..±35°` yaw.
  - **Idempotent `--tweak` (`dx > 0 = right, dy > 0 = up`)**: `craft rig-25d --repack --tweak` now keeps `placementBoxNorm` in `rig-layout.json` immutable as the auto-aligned base box and stores user tweaks in `offset` / `scale` / `visible` idempotently across repeated runs.

## [0.10.2] - 2026-12-09

### Added & Fixed
- **Front-to-Back Occlusion-Aware Layer Registration, 2D-EDT 5px Chroma Despill & Gate 13 Reference Alignment (`@holtjs/craft/portrait25d`)**:
  - Added `registerExtractedLayersToReference25D`, `decomposeCompositeSheetsToLayers25D`, `normalizeReferencePortrait25D`, and `detectHeadCropBoxNorm25D` aligning all 17 extracted layers against the reference portrait with smoothed coarse-to-fine pyramid matching, outward-normal exterior boundary contrast, automatic duplicate torso-sleeve carving (`0` four-arm overlaps), and automatic lower-chin collar-spill trimming on `face_base`.
  - Upgraded `extractChromaKeyAlpha25D` (`ChromaKeyOptions25D`: `chromaTolerance`, `despillStrength`, `alphaTrimPx`, `chromaKeyHex`) with an exact 2D-EDT `5.0px` boundary band interior-guided color replacement pass that strips JPEG `4:2:0` magenta/green/cyan outline bleed even on fully opaque (`alpha = 1`) border pixels.
  - Added **Gate 13 (`13-reference-rest-pose-alignment`)** to `verifyPortraitBundle25D(bundle, { referenceImage })`, enforcing `>= 72%` rest-pose silhouette IoU and `>= 75%` RGB consistency against the reference portrait.
  - Added pure-TS baseline JPEG encoder `encodeJpegRgba25D` (`~85 KB` `768×768` reference upload instead of `~3 MB` PNG), per-request `timeoutMs` (`75s` default) + automatic HTTP retries (`maxHttpRetries = 2`), live `stderr` stage timing logs (`onProgress`), and `2×`-supersampled `384×384` `renderPortraitQaSheet25D` cells.
- **Zero-API Local Fine-Tuning Workspace (`--repack` / `--tweak` / `--rekey`) & Single-Pass Redo (`--only-pass body|head`) in `craft rig-25d` (`@holtjs/craft/cli`)**:
  - `craft rig-25d` now automatically persists editable `layers/<layerId>.png`, `raw/{reference,body-sheet,head-sheet}.jpg`, and `rig-layout.json` (`holt.portrait25d.layout.v1`) alongside `atlas.png`, `portrait25d.json`, and `contact-sheet.png`.
  - Added `--repack` + `--tweak "<layer>:dx=...,dy=...,scale=...,visible=..."` (`parsePortraitLayerTweaks25D`, `applyPortraitLayoutTweaks25D`) for `< 0.5s` zero-API local re-packing after editing `rig-layout.json` or replacing any `layers/*.png`.
  - Added `--repack --rekey` (`--despill`, `--chroma-tolerance`, `--alpha-trim`, `--chroma-key`) for `< 1s` zero-API local chroma re-extraction from cached `raw/*-sheet.*`, and `--only-pass body|head` (`--head-crop`, `--hint`) to re-run a single API pass while reusing the other cached sheet.
  - Added `--api-key-env <VAR>`, `--api-key-stdin`, `--no-contact-sheet`, `preset: "custom"` metadata when `--in` is used, and structured `{ ok: false, command, error }` JSON on `stdout` whenever `--json` fails.

## [0.10.1] - 2026-12-09

### Added & Fixed
- **Pure-TS Baseline/Progressive JPEG Decoder & Native `3×3` / `4×2` Chroma-Sheet Decomposition (`@holtjs/craft/portrait25d`)**:
  - Added zero-dependency ISO/IEC 10918-1 `SOF0`/`SOF2` `4:2:0`/`4:4:4` JPEG RGBA decoder (`decodeJpegRgba25D`, `decodeImageRgbaAsync25D`), optimal chroma backdrop selector (`selectOptimalChromaKey25D`), `gemini-nano-banana-3` default model, and `craft rig-25d --help`.

## [0.10.0] - 2026-12-09

### Added
- **Single-Image 2.5D Layered Portrait Auto-Rig Pipeline & `craft rig-25d` CLI (`@holtjs/craft/portrait25d`, 11th subpath)**:
  - **17-Layer Dual-Scale Decomposition (`PORTRAIT_LAYERS_25D`, `buildDualScaleDecompositionPrompts25D`, `createMultimodalPortraitDecomposer25D`)**: Two-pass (`Step 1: 9 body layers keeping head intact` + `Step 2: 2× zoomed head close-up 8 facial/bang layers`) multimodal image API decomposition & occluded neck/forehead/sclera/oral-cavity completion client, paired with an isomorphic zero-dependency RFC-2083 PNG RGBA decoder (`decodePngRgbaAsync25D`) and 3 offline procedural cel-shaded character presets (`PORTRAIT_PRESETS_25D`: `'scholar-mage'`, `'island-ranger'`, `'cyber-idol'`, `createProceduralPortraitLayers25D`).
  - **Pure-TS 2D EDT Alpha Hygiene, Bowyer-Watson Delaunay Meshing & 21-Vertex 5-Vowel (`A/I/U/E/O`) Mouth Morphs (`compute2dEdtSq25D`, `cleanPortraitLayerAlpha25D`, `bowyerWatsonDelaunay25D`, `triangulatePortraitLayer25D`, `synthesizeMouthVowelMorphs25D`)**: Separable `O(W·H)` 2D Euclidean Distance Transform, RGB color dilation across transparent borders (`0` dark bilinear halos), contour-adaptive CCW Delaunay triangulation, and a `7×3 = 21`-vertex lip/oral-cavity morph grid across `A, I, U, E, O`.
  - **3D Cranial-Ellipsoid + Jaw Projection, Multi-Strand Hair Inertia & 12-Gate Extreme-Pose Verifier (`evaluatePortraitPoseDeform25D`, `stepPortraitPhysics25D`, `resetPortraitRigState25D`, `verifyPortraitBundle25D`, `renderPortraitQaSheet25D`, `runPortraitAutoRigPipeline25D`)**: Smooth cosine cranial dome 3D perspective foreshortening, anti-convergence sclera-clamped binocular gaze, 6-strand damped spring-pendulum hair/ribbon/cape physics with deterministic `reset()` for 60fps video capture, 12 automated geometric & extreme-pose (`yaw ±30°`, `pitch ±20°`, `blink`, `5 vowels`) non-foldover QA gates, pure-CPU barycentric pose rasterizer, and `npx @holtjs/craft rig-25d` CLI subcommand.

## [0.9.0] - 2026-12-09

### Added & Changed
- **First-Class `Skill + CLI` Asset Workflow (`craft` binary + `@holtjs/craft/cli`, 10th subpath)**:
  - Added executable `craft` CLI (`bin/craft.mjs` + `runCraftCli` / `parseCraftCliArgs` / `createInMemoryCraftCliIo` in `@holtjs/craft/cli`) supporting `craft presets`, `craft bake-hd`, `craft bake-pixel`, `craft ai3d`, and `craft inspect-glb` with deterministic `--json` output and automatic `contact-sheet.png` visual QA generation.
  - Converged `@holtjs/craft/ai3d` to a pure runtime-agnostic library + CLI workflow by replacing SDK-specific tool wrappers with generic `parseChibiCharacterDesignSpec3D`.

## [0.8.1] - 2026-12-08

### Fixed
- **Embedded sRGB Palette Atlas Texture (`baseColorTexture`) in Procedural Skinned `.glb` Generators (`@holtjs/craft/ai3d`)**:
  - `createCozyChibiVillagerGlb` and `createStylizedQuadrupedGlb` now bake discrete part colors into an embedded `4×4`-padded sRGB PNG `baseColorTexture` with exact cell-center `TEXCOORD_0` coordinates instead of vertex-only `COLOR_0`, ensuring zero-bleed matte swatches across Blender, Three.js, QuickLook, and `@holtjs/stage`.

## [0.8.0] - 2026-12-08

### Added
- **End-to-End Stylized 3D Character & Companion Pipeline (`@holtjs/craft/ai3d`, 9th subpath, zero forced runtime dependencies)**:
  - **Stylized 3D Presets & Reference Image Preprocessor (`STYLE_PRESETS_3D`, `buildStylized3DPrompt`, `prepareReferenceImageFor3D`, `extractReferenceImagePalette`)**: Built-in `'cozy-island-chibi'` (`2.1:1` rounded head-to-body ratio, `35°` A-pose limb separation, warm matte clay/cloth finish), `'stylized-quadruped-companion'`, `'lowpoly-adventure'`, and `'cozy-island-prop'` presets, paired with auto-cropped `1:1` studio square PNG padding and regional photo color extraction.
  - **Tripo3D OpenAPI (`v3` & `v2`) Async Text/Image -> Model -> Auto-Rig -> Retarget Pipeline (`createTripo3DClient`, `runStylizedCharacterPipeline3D`)**: Zero-dependency `fetch` client orchestrating reference PNG upload, `image-to-model` / `text-to-model`, `animations/rig` (`biped` / `quadruped`, `tripo` / `mixamo` / `vrm`), optional `animations/retarget`, polling, and `.glb` download.
  - **Zero-Dependency Binary `.glb` Inspector, Normalizer & Procedural Skinned `.glb` Generators (`inspectGlbBytes3D`, `normalizeGlbBytes3D`, `createCozyChibiVillagerGlb`, `createStylizedQuadrupedGlb`)**: Audits and rewrites binary `.glb` bounds (`minY = 0` grounding, uniform `targetHeightMeters` scaling, cozy matte `roughnessFactor` & `KHR_materials_specular` calibration without disturbing skin `inverseBindMatrices`), plus instant offline 19-bone cozy chibi villager & 16-bone quadruped wolf/dog `.glb` synthesis with embedded `idle` / `walk` / `wave` / `talk` keyframe clips.
  - **Character Design Spec Normalization**: Structured JSON design parser for cozy chibi villager proportions, headwear, and hex palette swatches.

## [0.7.0] - 2026-12-07

### Changed
- **Standardized Generic Preset Identifiers & Documentation**:
  - Renamed `HD_ISO_PRESETS` ( smooth 2:1 isometric HD 3D presets in `@holtjs/craft/hd3d`, `examples/hd-iso-sheet.mjs`) and `PIXEL_FANTASY_PRESETS` (dark-fantasy pixel-art presets in `@holtjs/craft/rig3d`, `examples/pixel-fantasy-sheet.mjs`) to clean domain-neutral identifiers and self-contained algorithmic documentation.

## [0.6.1] - 2026-12-05

### Added & Fixed
- **Automatic Edge-Texel Extrusion in Atlas Packers & Dual-Grid Sheet Baker (`extrudeRectRgba`, `packSpriteAtlas`, `packMultiSpriteAtlas`, `bakePixelDualGridSheet`, `src/atlas.ts` & `src/tilemap.ts`)**:
  - `packSpriteAtlas()` and `packMultiSpriteAtlas()` now automatically extrude each frame's outermost edge and corner texels (diffuse + normal map) into the inter-frame gutter (`extrude` defaults to `Math.floor(padding / 2)` = `1px` per side when `padding = 2`, and widens `padding` to `2 * extrude` when `extrude` is explicitly specified), preventing `FilterMode.LINEAR` transparent or neighbor-frame bleed on rotated/scaled quads.
  - Added exported `extrudeRectRgba()` helper in `@holtjs/craft/atlas` and `extrude` option on `bakePixelDualGridSheet()` in `@holtjs/craft/tilemap`.

## [0.6.0] - 2026-12-05

### Added
- **Automatic Multi-Page `<= 4096x4096` Sprite Atlas Packing (`packMultiSpriteAtlas`, `registerMultiAtlasOnStage`, `baker.packAtlas({ width, maxHeight })`, `src/atlas.ts` & `src/three.ts`)**:
  - Added `packMultiSpriteAtlas(items, { maxWidth: 4096, maxHeight: 4096, ... })` and `registerMultiAtlasOnStage(...)` in `@holtjs/craft/atlas`, splitting large sprite sets cleanly across `1..N` bounded GPU pages and emitting `page: 0..N-1` per frame for `@holtjs/stage@>=0.13.0`.
  - Upgraded `baker.packAtlas(items, { width, maxHeight, gap })`, `baker.bakeGroups(..., { maxAtlasHeight })`, and `registerThreeAtlasOnStage(...)` in `@holtjs/craft/three` to paginate diffuse, camera-space normal, and emissive atlases across `atlas.pages` (`json.pageSizes` + per-frame `page` when `pages.length > 1`, 100% backwards-compatible when `pages.length === 1`).
- **Zero-Dependency Indexed PNG8 (`PLTE` + `tRNS`) RGBA Palette Quantizer (`encodePng8Rgba`, `quantizeRgbaPalette`, `.toPng8()`, `src/pixel.ts`, `src/atlas.ts`, `src/three.ts`)**:
  - Added variance-weighted Median-Cut RGBA palette quantization (`quantizeRgbaPalette`) with exact `alpha = 0` transparent index reservation + alpha-sorted `tRNS` compaction, and pure-TS `colorType = 3` `encodePng8Rgba` (`atlas.toPng8(maxColors?)`), shrinking stylized pixel / HD3D / Three.js sprite atlases by ~3x–5x with zero external dependencies.

## [0.5.0] - 2026-12-04

### Added
- **3D Z-Holdout Equipment Baking (`baker.bakeEquipment` & `renderSprite(..., { holdout })`, `src/three.ts`)**:
  - `renderSprite()` now accepts `holdout` (single `Object3D` or array) and handles targets parented inside character rigs: non-target body meshes swap to a dedicated depth-only holdout material (`colorWrite: false, depthWrite: true, renderOrder: -10`) across color, camera-space normal, and emissive passes so fingers, forearms, and torsos occlude held weapons per-pixel while still casting 3D directional shadows onto the weapon.
  - Added `baker.bakeEquipment(charDef, tools, opts?)` baking directional equipment layers (`<tool>/<clip>/d<dir>/f<frame>`) with per-clip/per-frame `grip(tool, clip, phase, frame, rig)` callbacks (e.g. spear carried at `38°` in `walk` vs leveled `0°` in `thrust`), tight silhouette cropping, and identical ground-origin `ax/ay` alignment for one-line pairing with `SpriteObject.bindEquipment()` in `@holtjs/stage@>=0.10.0`.
- **Full 2x2 Projected Basis Hand Socket (`charKit.handBasisSocket` & 8-tuple `[x, y, angleRad, zBias, ux, uy, vx, vy]`, `src/three.ts`, `src/atlas.ts`)**:
  - Extended `ThreeSocketInput` with optional `bladeTip` and added `charKit.handBasisSocket(rig, localShaftAxis?, localBladeAxis?)` projecting both the dimensionless 2D shaft basis `(ux, uy)` (exact orthographic foreshortening `||u|| <= 1`) and orthogonalized blade/transverse basis `(vx, vy)` (exact `45°/30°` non-orthogonal isometric shear) while keeping indices `0..3` 100% compatible with `v0.4.0`.

## [0.4.0] - 2026-12-04

### Added
- **Oriented 3D->2D Socket Projection (`[x, y, angleRad, zBias]` & `charKit.handSocket`, `src/three.ts`, `src/atlas.ts`)**:
  - Extended `ThreeRenderSpriteOptions.anchors` and `ThreeCharacterModelDef.build().anchors` to accept oriented `ThreeSocketInput` (`{ pos, tip, ref? }`) alongside legacy `ThreeVec3Like` points (`handAnchor` remains `[x, y]` for 100% backwards compatibility).
  - Added `charKit.handSocket(rig, localAxis?)` projecting `handR`'s exact 2D screen-space tool-shaft angle `angleRad` (`atan2(dy, dx)`) and camera-space front/back body occlusion `zBias` (`+1` in front of `hips`, `-1` behind `hips`), preserved cleanly across `trimRenderedSprite()` silhouette cropping and `registerThreeAtlasOnStage()`.

## [0.3.1] - 2026-12-04

### Added
- **Seamless `@holtjs/stage@>=0.7.0` Frame Pivot, Socket & Auto-Animation Registration (`src/three.ts`, `src/atlas.ts`)**:
  - `registerThreeAtlasOnStage()` now forwards exact trimmed per-frame pivots (`ax`, `ay`), named sockets (`anchors`), `emissiveCenter` / `emissivePower`, baker clip metadata (`char`, `clip`, `dir`, `frame`, `frames`, `loop`), and `atlasYaw` / `atlasPitch` / `atlasScale` directly onto Stage `Texture` & `Frame` instances, and supports `{ createAnims: true, clips }` to compile all directional animations in one call (remaining 100% backwards-compatible with 6-arg `Texture.add` on older `@holtjs/stage`).
  - `registerAtlasOnStage()` now forwards `pivotX` / `pivotY` to Stage `Frame`s and automatically registers `${textureKey}_normal` when `atlas.normalRgba` is present.

## [0.3.0] - 2026-12-04

### Added
- **`@holtjs/craft/three`** (`10.0 kB` gz — GPU / Headless-WebGL2 Three.js 2:1 Isometric Mesh, Rig & GLB Sprite Atlas Baker; `three` as optional peer dependency, keeping `@holtjs/craft` core 0-dep):
  - `createThreeBaker(THREE, config?)`: `45°/30°` orthographic rig aligned 1:1 with `@holtjs/stage/projection` (`Camera25D`), invariant sun/fill vector math across multi-height batches, direct `gl.readPixels` extraction (zero 2D `<canvas>` DOM dependency), smooth Euclidean dark ink silhouette outlines (`addSilhouetteOutlineRgba`), **automatic tight alpha silhouette cropping** (`trimRenderedSprite` — ~50–75% atlas area reduction while shifting `ax/ay`, `anchors`, and `emissiveCenter` in exact lockstep), **camera-space GPU normal map pass** (`bakeNormals: true`), and **self-lit emissive glow mask pass** (`bakeEmissive: true` -> `toEmissivePng()` + per-frame `emissiveCenter` & `emissivePower`).
  - `createThreeKit(THREE)` & `createThreeCharKit(THREE)`: Complete procedural 3D modelling & chibi humanoid rig kit (`box`, `cyl`, `cone`, `ball`, `limb`, `blob`, `sblob` with zero-addon vertex welding, `tube`, `blade`, `frond`, `flame`, `log`, `torus`, `prism`, `span`, `beam`, `bar`, `logBetween`, `frameBox`, `face`, `centre`, `icon`, `cap`, `ring`, `rag`, `spike`, 2-bone leg IK `solveLeg`, `humanoid`, `apply`, `gait`, `handAnchor`, `boot`, and `THREE_CRAFT_PALETTE`), with `at(obj, x, y, z)` preserving pre-baked rotations when `rx/ry/rz` are omitted.
  - `registerThreeAtlasOnStage(scene, textureKey, atlas, createCanvas)`: One-line registration of color + `_normal` + `_emissive` atlases and named sub-frames onto a `@holtjs/stage` `Scene`.
  - Added `%` glyph to `@holtjs/craft/inspect` bitmap font and added `examples/three-baker-sheet.mjs` (`pnpm run example:three`).

## [0.2.0] - 2026-12-04

### Added
- **`@holtjs/craft/hd3d`** (`18.9 kB` gz — zero-Three.js Smooth 2:1 Isometric HD 3D Sprite & Terrain Baker):
  - `renderHdCharacterCell` & `bakeHdCharacterSheet`: 3×3 SSAA anti-aliased `45°/30°` 2:1 isometric character baker (`96×96` default cells) with exact analytical local-gradient surface normals, saturated Blinn-Phong + hemisphere + rim lighting, smooth Euclidean dark ink silhouette + depth-crease outlines, soft 2:1 ground AO contact shadows, and **true 3D camera-space tangent normal maps** (`normalRgba`).
  - `renderHdPropSprite` & `renderHdPropSheet`: Smooth high-resolution 1-dir / 4-dir 2:1 isometric world prop baker with paired analytical normal maps.
  - `bakeHdDualGridSheet`: Seamless hand-painted `64×64` 16-tile Oskar Stålberg Dual-Grid terrain baker with periodic fBM noise, beveled flagstones, sunlit transition lips, and smooth dark ink borders.
  - `HD_ISO_PRESETS`: Ready-to-bake saturated 2:1 isometric presets (`explorerBody`, `tombMummyBody`, `cosmetics.{goldenPickaxe,expeditionTorch}`, `clips.{swing,shamble}`, `props.{pharaohObelisk,ballistaTurret,fortressWall,stylizedTree}`).
  - Added `examples/hd-iso-sheet.mjs` (`pnpm run example:hd-iso`).

## [0.1.0] - 2026-12-04

### Added
- Initial release of **`@holtjs/craft`** (6 zero-dependency, zero-DOM ESM subpaths):
  - `@holtjs/craft/pixel`: `PixelCanvas`, `derivePixelRamp`, `derivePaletteVariants`, `compilePixelGrid`, and pure-TS Fixed-Huffman LZ77 `encodePngRgba`.
  - `@holtjs/craft/rig3d`: Analytical 3D→2D character, custom humanoid/monster, cosmetic, and `26°` oblique decor-prop rasterizer (~0.4 ms/frame), 9 projected 2D sockets, `bakeDirectionalCharacterSheet`, and `PIXEL_FANTASY_PRESETS`.
  - `@holtjs/craft/tilemap`: Textured 16-tile Oskar Stålberg Dual-Grid (`bakePixelDualGridSheet`), 47-tile Blob (`bakePixelBlob47Sheet`), and 3×3 Sobel normal-map baker (`bakeNormalMapRgba`).
  - `@holtjs/craft/atlas`: Shelf sprite & normal-map atlas packer (`packSpriteAtlas`) + `registerAtlasOnStage`.
  - `@holtjs/craft/inspect`: Nearest-neighbor checkerboard contact sheet & socket/baseline inspector (`renderContactSheet`).
  - Bundled `skills/craft/SKILL.md`, `skills/craft/references/subpaths.md`, `llms.txt`, and `examples/pixel-fantasy-sheet.mjs`.
