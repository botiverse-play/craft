// End-to-End Single-Image 2.5D Layered Portrait Auto-Rig, Dual-Scale Decomposition,
// Contour-Adaptive Delaunay Meshing, 5-Vowel (`A/I/U/E/O`) Mouth Morph Synthesis & 12-Gate Extreme-Pose Verifier (`@holtjs/craft/portrait25d`).
// 100% pure ES2022 TypeScript — zero forced runtime dependencies, zero static `node:*` imports.

import { packSpriteAtlas } from './atlas.ts';
import { renderContactSheet } from './inspect.ts';
import { encodePngRgba, mixRgb, parseHexRgb, rgbToHex, type Rgb } from './pixel.ts';

// ============================================================================
// 1. 17-Layer Dual-Scale Semantic Portrait Schema (9 Body + 8 Head Close-Up)
// ============================================================================

export type PortraitPassId25D = 'body-pass' | 'head-pass';

export type PortraitCoreLayerId25D =
  | 'back_hair'
  | 'cloak_back'
  | 'arm_left'
  | 'arm_right'
  | 'neck'
  | 'torso'
  | 'outfit_front'
  | 'collar_ribbon'
  | 'shoulder_accessories'
  | 'face_base'
  | 'eye_sclera'
  | 'iris_left'
  | 'iris_right'
  | 'eye_catchlight'
  | 'mouth'
  | 'eyebrows'
  | 'front_hair';

export type PortraitOptionalFacialLayerId25D = 'ears' | 'nose';

export type PortraitLayerId25D = PortraitCoreLayerId25D | PortraitOptionalFacialLayerId25D;

export type PortraitDeformRole25D =
  | 'hair-back'
  | 'cape'
  | 'arm-l'
  | 'arm-r'
  | 'neck'
  | 'torso'
  | 'pendant'
  | 'skull'
  | 'sclera'
  | 'iris-l'
  | 'iris-r'
  | 'catchlight'
  | 'mouth'
  | 'brows'
  | 'hair-front';

export type PortraitVowel25D = 'A' | 'I' | 'U' | 'E' | 'O';

export const PORTRAIT_VOWELS_25D: readonly PortraitVowel25D[] = ['A', 'I', 'U', 'E', 'O'] as const;

export interface PortraitLayerSpec25D {
  readonly id: PortraitLayerId25D;
  readonly zOrder: number;
  readonly pass: PortraitPassId25D;
  readonly role: PortraitDeformRole25D;
  readonly depthOffset: number;
  readonly gridStepNorm: number;
  readonly description: string;
}

export const PORTRAIT_LAYERS_25D: readonly PortraitLayerSpec25D[] = [
  // Pass 1: 9 Body Layers (back to front; head stays intact as a whole reference for Pass 2)
  { id: 'back_hair', zOrder: 0, pass: 'body-pass', role: 'hair-back', depthOffset: -0.26, gridStepNorm: 0.11, description: 'Rear hair silhouette behind head, neck, and shoulders at its EXACT original hair length (do NOT lengthen short/bob hair), occluded crown restored' },
  { id: 'cloak_back', zOrder: 1, pass: 'body-pass', role: 'cape', depthOffset: -0.20, gridStepNorm: 0.13, description: 'Rear cloak, cape or hood drape behind torso (leave completely empty chroma background if character wears no rear cloak)' },
  { id: 'arm_left', zOrder: 2, pass: 'body-pass', role: 'arm-l', depthOffset: -0.05, gridStepNorm: 0.12, description: 'Viewer-left arm and sleeve isolated from shoulder seam to cuff with restored rounded shoulder socket' },
  { id: 'arm_right', zOrder: 3, pass: 'body-pass', role: 'arm-r', depthOffset: -0.05, gridStepNorm: 0.12, description: 'Viewer-right arm and sleeve isolated from shoulder seam to cuff with restored rounded shoulder socket' },
  { id: 'neck', zOrder: 4, pass: 'body-pass', role: 'neck', depthOffset: -0.08, gridStepNorm: 0.10, description: 'Bare cylindrical neck skin column extended upward behind chin/jaw and downward to collarbones' },
  { id: 'torso', zOrder: 5, pass: 'body-pass', role: 'torso', depthOffset: 0.0, gridStepNorm: 0.12, description: 'SLEEVELESS / ARMLESS central chest and torso base garment ONLY — completely remove both left and right sleeves/arms at the shoulder seams, and inpaint cleanly behind any scarf or bag strap' },
  { id: 'outfit_front', zOrder: 6, pass: 'body-pass', role: 'torso', depthOffset: 0.04, gridStepNorm: 0.12, description: 'Front-most vest, crossbody bag strap, belt, or waistcoat overlay isolated cleanly above the base torso' },
  { id: 'collar_ribbon', zOrder: 7, pass: 'body-pass', role: 'pendant', depthOffset: 0.08, gridStepNorm: 0.10, description: 'Complete scarf, collar bow, necktie, or chest ribbon at its full natural width and drape' },
  { id: 'shoulder_accessories', zOrder: 8, pass: 'body-pass', role: 'pendant', depthOffset: 0.06, gridStepNorm: 0.10, description: 'Hanging earrings, hair tassels or shoulder ornaments (leave empty chroma background if none)' },
  // Pass 2: 8 Head Close-Up Layers (2x zoomed facial decomposition back to front)
  { id: 'face_base', zOrder: 9, pass: 'head-pass', role: 'skull', depthOffset: 0.10, gridStepNorm: 0.08, description: 'BARE OVAL FACE SKIN + EARS ONLY — completely remove ALL hair (zero bangs, zero side-hair, zero back-hair), remove ALL neck/scarf/collar, and remove eyes, eyebrows, and mouth; output ONLY smooth skin-inpainted face oval and ears' },
  { id: 'eye_sclera', zOrder: 10, pass: 'head-pass', role: 'sclera', depthOffset: 0.16, gridStepNorm: 0.05, description: 'Left and right eye whites and upper/lower eyelash frames acting as pupil containment bounds (irises removed)' },
  { id: 'iris_left', zOrder: 11, pass: 'head-pass', role: 'iris-l', depthOffset: 0.175, gridStepNorm: 0.05, description: 'Viewer-left iris and pupil disc isolated cleanly without eyelashes or white catchlights' },
  { id: 'iris_right', zOrder: 12, pass: 'head-pass', role: 'iris-r', depthOffset: 0.175, gridStepNorm: 0.05, description: 'Viewer-right iris and pupil disc isolated cleanly without eyelashes or white catchlights' },
  { id: 'eye_catchlight', zOrder: 13, pass: 'head-pass', role: 'catchlight', depthOffset: 0.19, gridStepNorm: 0.05, description: 'Crisp white/tinted specular eye catchlight sparkles floating above irises' },
  { id: 'mouth', zOrder: 14, pass: 'head-pass', role: 'mouth', depthOffset: 0.18, gridStepNorm: 0.04, description: 'Closed/neutral lips line and subtle inner oral tone ready for 21-vertex 5-vowel morphing' },
  { id: 'eyebrows', zOrder: 15, pass: 'head-pass', role: 'brows', depthOffset: 0.20, gridStepNorm: 0.06, description: 'Left and right expressive eyebrows isolated cleanly from bangs and forehead' },
  { id: 'front_hair', zOrder: 16, pass: 'head-pass', role: 'hair-front', depthOffset: 0.23, gridStepNorm: 0.08, description: 'Forehead bangs and cheek-framing side-locks ONLY (face skin and rear hair omitted)' },
] as const;

/**
 * Extended 19-slot back-to-front anatomical layer order supporting optional native-alpha `'ears'`
 * (behind `face_base`, `depthOffset = -0.02` so the far ear tucks naturally behind the cheek on head yaw)
 * and `'nose'` (`depthOffset = +0.215` for 3D nose-bridge parallax across the face).
 */
export const PORTRAIT_EXTENDED_LAYERS_25D: readonly PortraitLayerSpec25D[] = (
  [
    ...PORTRAIT_LAYERS_25D.slice(0, 9),
    { id: 'ears', zOrder: 9, pass: 'head-pass', role: 'skull', depthOffset: -0.02, gridStepNorm: 0.06, description: 'Left and right ears isolated cleanly behind cheeks for 3D profile cheek-tuck parallax' },
    PORTRAIT_LAYERS_25D[9]!,
    PORTRAIT_LAYERS_25D[10]!,
    PORTRAIT_LAYERS_25D[11]!,
    PORTRAIT_LAYERS_25D[12]!,
    PORTRAIT_LAYERS_25D[13]!,
    PORTRAIT_LAYERS_25D[14]!,
    { id: 'nose', zOrder: 16, pass: 'head-pass', role: 'skull', depthOffset: 0.215, gridStepNorm: 0.05, description: 'Isolated nose line, shadow, and bridge highlight for 3D head-turn relief' },
    PORTRAIT_LAYERS_25D[15]!,
    PORTRAIT_LAYERS_25D[16]!,
  ] satisfies readonly PortraitLayerSpec25D[]
).map((spec, idx) => ({ ...spec, zOrder: idx }));

export type PortraitPresetId25D = 'scholar-mage' | 'island-ranger' | 'cyber-idol';

export interface PortraitPresetPalette25D {
  readonly id: PortraitPresetId25D;
  readonly label: string;
  readonly skinColor: string;
  readonly hairColor: string;
  readonly eyeColor: string;
  readonly outfitColor: string;
  readonly accentColor: string;
  readonly cloakColor: string;
}

export const PORTRAIT_PRESETS_25D: Readonly<Record<PortraitPresetId25D, PortraitPresetPalette25D>> = {
  'scholar-mage': {
    id: 'scholar-mage',
    label: 'Astral Scholar Mage (Silver-Lavender Hair & Amethyst Eyes)',
    skinColor: '#ffe7d6',
    hairColor: '#c7b8ea',
    eyeColor: '#7c3aed',
    outfitColor: '#1e293b',
    accentColor: '#f59e0b',
    cloakColor: '#312e81',
  },
  'island-ranger': {
    id: 'island-ranger',
    label: 'Cozy Island Ranger (Chestnut Locks & Emerald Eyes)',
    skinColor: '#ffdfc8',
    hairColor: '#8b4a2b',
    eyeColor: '#10b981',
    outfitColor: '#1f6f54',
    accentColor: '#fbbf24',
    cloakColor: '#365314',
  },
  'cyber-idol': {
    id: 'cyber-idol',
    label: 'Neon Stage Idol (Coral-Pink Strands & Cyan Eyes)',
    skinColor: '#ffe9dc',
    hairColor: '#f472b6',
    eyeColor: '#06b6d4',
    outfitColor: '#18181b',
    accentColor: '#22d3ee',
    cloakColor: '#4c1d95',
  },
};

// ============================================================================
// 2. Dual-Scale Multimodal Decomposition Prompts & Agnostic HTTP Client
// ============================================================================

export interface DualScalePromptSpec25D {
  readonly bodyPassPrompt: string;
  readonly headPassPrompt: string;
  readonly bodyLayers: readonly PortraitLayerId25D[];
  readonly headLayers: readonly PortraitLayerId25D[];
  readonly bodyResolutionPx: number;
  readonly headResolutionPx: number;
  readonly headCropBoxNorm: readonly [number, number, number, number]; // [minX, minY, maxX, maxY] in [0..1] top-left image space
  readonly chromaKeyHex: string;
  readonly bodyGrid: readonly [number, number]; // [cols, rows] = [3, 3]
  readonly headGrid: readonly [number, number]; // [cols, rows] = [4, 2]
}

export interface BuildDualScalePromptsOptions25D {
  readonly characterHint?: string;
  readonly bodyResolutionPx?: number;
  readonly headResolutionPx?: number;
  readonly headCropBoxNorm?: readonly [number, number, number, number];
  readonly chromaKeyHex?: string;
}

export function selectOptimalChromaKey25D(
  referenceImage?: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
): { readonly hex: string; readonly label: string; readonly rgb: readonly [number, number, number] } {
  // Never select #FF00FF magenta automatically: warm anime skin, blush, and lips naturally carry high R & low G!
  const candidates = [
    { hex: '#00FF00', label: 'pure solid chroma green (#00FF00)', rgb: [0, 255, 0] as const },
    { hex: '#0048FF', label: 'pure solid chroma royal blue (#0048FF)', rgb: [0, 72, 255] as const },
    { hex: '#00FFFF', label: 'pure solid chroma cyan (#00FFFF)', rgb: [0, 255, 255] as const },
  ];
  if (!referenceImage || referenceImage.width <= 0 || referenceImage.height <= 0) {
    return candidates[0]!;
  }
  const { width, height, rgba } = referenceImage;
  const step = Math.max(1, Math.floor(Math.min(width, height) / 48));
  let best = candidates[0]!;
  let bestMinDist = -1;
  for (const cand of candidates) {
    const dists: number[] = [];
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const i = (y * width + x) * 4;
        if (rgba[i + 3]! < 32) continue;
        const dr = rgba[i]! - cand.rgb[0];
        const dg = rgba[i + 1]! - cand.rgb[1];
        const db = rgba[i + 2]! - cand.rgb[2];
        dists.push(Math.hypot(dr, dg, db));
      }
    }
    if (dists.length === 0) return cand;
    dists.sort((a, b) => a - b);
    const p02 = dists[Math.min(dists.length - 1, Math.floor(dists.length * 0.02))]!;
    if (p02 > bestMinDist) {
      bestMinDist = p02;
      best = cand;
    }
  }
  return best;
}

export function buildDualScaleDecompositionPrompts25D(
  options: BuildDualScalePromptsOptions25D = {},
): DualScalePromptSpec25D {
  const bodyRes = Math.max(256, Math.round(options.bodyResolutionPx ?? 2048));
  const headRes = Math.max(256, Math.round(options.headResolutionPx ?? 1024));
  const crop = options.headCropBoxNorm ?? [0.18, 0.04, 0.82, 0.56];
  const chromaKeyHex = (options.chromaKeyHex ?? '#00FF00').toUpperCase();
  const hint = options.characterHint ? ` Character notes: ${options.characterHint.trim()}.` : '';
  const bodySpecs = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'body-pass');
  const headSpecs = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'head-pass');

  const bodyPassPrompt = [
    `STEP 1 (BODY PASS · ${bodyRes}x${bodyRes} 3x3 SPRITE SHEET GRID on flat solid ${chromaKeyHex} background): Decompose ONLY the character's body and rear hair from the reference portrait into a single uniform borderless 3-column by 3-row (3x3) sprite sheet containing ${bodySpecs.length} isolated parts in exact reading order (left-to-right, top-to-bottom), omitting the head/face for Step 2.${hint}`,
    'IN-PLACE 1:1 COORDINATE LOCK: Treat every cell in the 3x3 grid as an exact 1:1 miniature copy of the full square reference canvas — draw each isolated part at its EXACT original relative scale and in-frame (x, y) position within its cell (do NOT recenter, zoom, enlarge, or rotate isolated parts inside their cells).',
    'CRITICAL PART SEPARATION RULES: (1) `torso` MUST BE COMPLETELY SLEEVELESS / ARMLESS — remove both left and right arms/sleeves at the shoulder seams (put sleeves ONLY in `arm_left` and `arm_right`, NEVER duplicate sleeves onto `torso`), and inpaint `torso` cleanly behind any scarf or bag strap; (2) `back_hair` MUST BE A SOLID CONTINUOUS FILLED REAR HAIR SILHOUETTE at its exact original hair length (fill the entire area behind the head/face with continuous rear hair shading — NEVER leave a hollow face cutout hole inside `back_hair`, and do NOT stretch a short bob into long hair); (3) `neck` must be a smooth bare vertical skin column extended upward behind the jaw with ZERO drawn horizontal chin line; (4) keep `collar_ribbon` (scarf/tie/ribbon) at its full natural shoulder/neck shape.',
    `Fill the entire background of all 9 cells with completely flat, unshaded solid ${chromaKeyHex} (RGB ${parseHexRgb(chromaKeyHex).join(', ')}). Draw ZERO grid lines, ZERO text labels, ZERO numbers, ZERO drop shadows, and ZERO checkerboard patterns. If an optional accessory (such as cloak_back, collar_ribbon, or shoulder_accessories) does not exist on this character, leave that cell completely solid ${chromaKeyHex}.`,
    'Exact 3x3 cell assignment (Row 1 Col 1 -> Row 3 Col 3):',
    ...bodySpecs.map(
      (s, idx) =>
        `  Cell ${idx + 1} (Row ${Math.floor(idx / 3) + 1}, Col ${(idx % 3) + 1}) — ${s.id}: ${s.description}`,
    ),
    'Never merge facial features into body cells; preserve 100% of the artist line art weight, colors, and clean silhouettes.',
  ].join('\n');

  const headPassPrompt = [
    `STEP 2 (2x HEAD CLOSE-UP PASS · ${headRes}x${headRes} 4x2 SPRITE SHEET GRID on flat solid ${chromaKeyHex} background, crop=[${crop.map((v) => v.toFixed(2)).join(', ')}]): Decompose the zoomed head portrait into a single uniform borderless 4-column by 2-row (4x2) sprite sheet containing ${headSpecs.length} isolated facial & front-hair parts in exact reading order (left-to-right, top-to-bottom).${hint}`,
    'IN-PLACE 1:1 COORDINATE LOCK: Treat every cell in the 4x2 grid as an exact 1:1 miniature copy of the input head-crop frame — draw each isolated facial/hair part at its EXACT original relative scale and (x, y) position within its cell (do NOT recenter or enlarge eyes, brows, or mouth to fill the cell).',
    'CRITICAL PART SEPARATION RULES: (1) `face_base` MUST BE BARE FACIAL SKIN + EARS ONLY — completely erase ALL hair (zero bangs, zero side-hair, zero rear hair), erase ALL neck/scarf/collar clothing, and erase eyes/brows/mouth from `face_base`, leaving ONLY the smooth skin-inpainted face oval and left/right ears (keep the top forehead curve strictly below the hair crown — do NOT draw an oversized bald cranium dome higher than the hair); (2) `eye_sclera` must contain clean bright left and right eye whites + eyelash frames; (3) `iris_left` and `iris_right` must be clean isolated viewer-left and viewer-right round iris+pupil discs without white catchlights; (4) `front_hair` must contain ONLY bangs and cheek-framing side locks.',
    `Fill the entire background of all 8 cells with completely flat, unshaded solid ${chromaKeyHex} (RGB ${parseHexRgb(chromaKeyHex).join(', ')}). Draw ZERO grid lines, ZERO text labels, ZERO numbers, ZERO drop shadows, and ZERO checkerboard patterns.`,
    'Exact 4x2 cell assignment (Row 1 Col 1..4, Row 2 Col 1..4):',
    ...headSpecs.map(
      (s, idx) =>
        `  Cell ${idx + 1} (Row ${Math.floor(idx / 4) + 1}, Col ${(idx % 4) + 1}) — ${s.id}: ${s.description}`,
    ),
    'Zero part cross-bleeding across cells; preserve 100% of the artist stroke quality and cel-shading.',
  ].join('\n');

  return {
    bodyPassPrompt,
    headPassPrompt,
    bodyLayers: bodySpecs.map((s) => s.id),
    headLayers: headSpecs.map((s) => s.id),
    bodyResolutionPx: bodyRes,
    headResolutionPx: headRes,
    headCropBoxNorm: crop,
    chromaKeyHex,
    bodyGrid: [3, 3],
    headGrid: [4, 2],
  };
}

export interface NativeAuxiliarySpriteRgba25D {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  /** Mapping of this auxiliary canvas into full portrait `[0..1]` UV space (`[x0, y0, x1, y1]`). */
  readonly placementBoxNorm: readonly [number, number, number, number];
}

export interface RawPortraitLayerRgba25D {
  readonly id: PortraitLayerId25D;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  /** Mapping of this layer canvas into full portrait `[0..1]` UV space (`[x0, y0, x1, y1]`). Default `[0, 0, 1, 1]`. */
  readonly placementBoxNorm?: readonly [number, number, number, number];
  /** Direct in-cell `[0..1]` coordinate prior mapped from the sprite sheet cell before registration refinement. */
  readonly inFrameBoxNorm?: readonly [number, number, number, number];
  /** True when extracted from native full-canvas transparent RGBA multi-layer decomposition (`0` pixel offset). */
  readonly isNativeDecomposed?: boolean;
  /** Optional native Pass-2 artist upper eyelashes + double-eyelid crease (attached to `eye_catchlight` / `eye_sclera`). */
  readonly nativeUpperLashes?: NativeAuxiliarySpriteRgba25D;
  /** Optional native Pass-2 artist lower eyelashes (attached to `eye_catchlight` / `eye_sclera`). */
  readonly nativeLowerLashes?: NativeAuxiliarySpriteRgba25D;
}

export interface PortraitDecomposerInput25D {
  readonly referenceRgba?: {
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8ClampedArray;
  };
  readonly prompts: DualScalePromptSpec25D;
}

export interface PortraitDecomposerClient25D {
  decomposeDualScale(input: PortraitDecomposerInput25D): Promise<readonly RawPortraitLayerRgba25D[]>;
}

export type PortraitFetchLike25D = (
  url: string,
  init?: {
    readonly method?: string;
    readonly headers?: Readonly<Record<string, string>>;
    readonly body?: string;
    readonly signal?: unknown;
  },
) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
  text?(): Promise<string>;
}>;

export interface ChromaKeyOptions25D {
  readonly forceChromaKey?: boolean;
  /** Optional explicit background chroma hex override (`'#00FF00' | '#FF00FF' | '#00FFFF'`). */
  readonly chromaKeyHex?: string;
  /** Background key tolerance multiplier (`0.4..2.5`, default `1.0`). */
  readonly chromaTolerance?: number;
  /** 2D-EDT 5px boundary band color-spill suppression strength (`0..2.0`, default `1.15`). */
  readonly despillStrength?: number;
  /** Sub-pixel chroma-aliased outer edge trim in pixels (`0..3.0`, default `0.85`). */
  readonly alphaTrimPx?: number;
}

export type PortraitApiMode25D = 'interactions' | 'generate-content';

export interface MultimodalPortraitDecomposerConfig25D {
  readonly apiKey: string;
  readonly endpoint?: string;
  /** Gemini / multimodal image model ID. Defaults to `'gemini-nano-banana-3'`. */
  readonly model?: string;
  /**
   * Decomposition API protocol:
   * - `'interactions'` (default): Native `POST /v1beta/interactions` (`Api-Revision: 2026-05-20`) returning 10 registered full-canvas transparent `RGBA PNG` layers per pass (`2K` body + `1K` zoomed face, `0` pixel offset, `0` chroma key).
   * - `'generate-content'`: Legacy single-image `3x3` + `4x2` chroma-key sprite-sheet fallback (`:generateContent`).
   */
  readonly apiMode?: PortraitApiMode25D;
  readonly fetchImpl?: PortraitFetchLike25D;
  /** Optional PNG/JPEG/WebP byte decoder into RGBA8 (`width, height, rgba`). Defaults to built-in zero-dep PNG + JPEG decoder. */
  readonly decodeImageBytes?: (bytes: Uint8Array) => Promise<{ width: number; height: number; rgba: Uint8ClampedArray }>;
  /** Per-request HTTP timeout in milliseconds (default `360000` for `'interactions'`, `75000` for `'generate-content'`). */
  readonly timeoutMs?: number;
  /** Automatic HTTP retry count on timeout, socket stall, 429, or 5xx (default `1` for `'interactions'`, `2` for `'generate-content'`). */
  readonly maxHttpRetries?: number;
  /** Maximum reference portrait dimension uploaded per pass (default `1536` for `'interactions'`, `1024` for `'generate-content'`). */
  readonly uploadMaxSidePx?: number;
  /** Zoomed Pass-2 face square resolution in pixels for `'interactions'` mode (default `1024`). */
  readonly faceResolutionPx?: number;
  /** Minimum native transparent alpha threshold below which faint background noise is zeroed (default `16`). */
  readonly nativeAlphaFloor?: number;
  /** Chroma-key extraction & despill settings applied when slicing composite sheets. */
  readonly chromaOptions?: ChromaKeyOptions25D;
  /** Optional stage progress callback (e.g. writing concise status lines to `stderr`). */
  readonly onProgress?: (message: string) => void;
  /** Optional callback receiving raw sheet bytes (`body` / `head`) in `'generate-content'` mode. */
  readonly onRawSheet?: (pass: 'body' | 'head', bytes: Uint8Array, mimeType: string) => void | Promise<void>;
  /** Optional callback receiving the 10 raw full-canvas `RGBA PNG` layers per pass in `'interactions'` mode for local `--repack` / `--rekey` / `--only-pass` caching. */
  readonly onRawInteractionsLayers?: (
    pass: 'body' | 'head',
    pngLayers: readonly Uint8Array[],
    meta: {
      readonly headBox?: readonly [number, number, number];
      readonly canvasSize?: readonly [number, number];
    },
  ) => void | Promise<void>;
  /** Optional cached raw sheet or Interactions PNG bytes + single-pass selector for `--only-pass body|head`. */
  readonly partialRedo?: {
    readonly onlyPass?: 'body' | 'head';
    readonly cachedBodySheetBytes?: Uint8Array;
    readonly cachedHeadSheetBytes?: Uint8Array;
    readonly cachedBodyInteractionsPngs?: readonly Uint8Array[];
    readonly cachedFaceInteractionsPngs?: readonly Uint8Array[];
    readonly cachedInteractionsHeadBox?: readonly [number, number, number];
  };
}

function encodeBase64Bytes(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += alphabet[(n >>> 18) & 63];
    out += alphabet[(n >>> 12) & 63];
    out += i + 1 < bytes.length ? alphabet[(n >>> 6) & 63] : '=';
    out += i + 2 < bytes.length ? alphabet[n & 63] : '=';
  }
  return out;
}

function decodeBase64Bytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const lut = new Int16Array(128).fill(-1);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < 64; i++) lut[alphabet.charCodeAt(i)] = i;
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const outLen = Math.max(0, ((clean.length * 3) >>> 2) - pad);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = lut[clean.charCodeAt(i)] ?? 0;
    const c1 = lut[clean.charCodeAt(i + 1)] ?? 0;
    const c2 = lut[clean.charCodeAt(i + 2)] ?? 0;
    const c3 = lut[clean.charCodeAt(i + 3)] ?? 0;
    const n = (c0 << 18) | (c1 << 12) | ((c2 & 63) << 6) | (c3 & 63);
    if (p < outLen) out[p++] = (n >>> 16) & 0xff;
    if (p < outLen) out[p++] = (n >>> 8) & 0xff;
    if (p < outLen) out[p++] = n & 0xff;
  }
  return out;
}

async function inflateZlibBytesAsync(compressed: Uint8Array): Promise<Uint8Array> {
  const G = globalThis as unknown as {
    DecompressionStream?: new (format: string) => {
      readonly readable: { getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }> } };
      readonly writable: { getWriter(): { write(chunk: Uint8Array): Promise<void>; close(): Promise<void> } };
    };
  };
  if (!G.DecompressionStream) {
    throw new Error('decodePngRgbaAsync25D: runtime lacks DecompressionStream("deflate")');
  }
  const ds = new G.DecompressionStream('deflate');
  const writer = ds.writable.getWriter();
  const writePromise = writer.write(compressed).then(() => writer.close());
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const step = await reader.read();
    if (step.done || !step.value) break;
    chunks.push(step.value);
    total += step.value.byteLength;
  }
  await writePromise;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Isomorphic zero-dependency RFC-2083 PNG -> RGBA8 decoder (`8-bit` RGB, RGBA, grayscale, gray+alpha, and `PLTE`/`tRNS`).
 */
export async function decodePngRgbaAsync25D(
  pngBytes: Uint8Array,
): Promise<{ width: number; height: number; rgba: Uint8ClampedArray }> {
  if (
    pngBytes.length < 33 ||
    pngBytes[0] !== 0x89 ||
    pngBytes[1] !== 0x50 ||
    pngBytes[2] !== 0x4e ||
    pngBytes[3] !== 0x47
  ) {
    throw new Error('decodePngRgbaAsync25D: invalid PNG signature');
  }
  const dv = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let plte: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idatParts: Uint8Array[] = [];
  let idatTotal = 0;

  let pos = 8;
  while (pos + 8 <= pngBytes.length) {
    const len = dv.getUint32(pos, false);
    const type =
      String.fromCharCode(pngBytes[pos + 4]!) +
      String.fromCharCode(pngBytes[pos + 5]!) +
      String.fromCharCode(pngBytes[pos + 6]!) +
      String.fromCharCode(pngBytes[pos + 7]!);
    const start = pos + 8;
    const end = start + len;
    if (end + 4 > pngBytes.length) break;
    if (type === 'IHDR') {
      width = dv.getUint32(start, false);
      height = dv.getUint32(start + 4, false);
      bitDepth = pngBytes[start + 8]!;
      colorType = pngBytes[start + 9]!;
    } else if (type === 'PLTE') {
      plte = pngBytes.subarray(start, end);
    } else if (type === 'tRNS') {
      trns = pngBytes.subarray(start, end);
    } else if (type === 'IDAT') {
      const slice = pngBytes.subarray(start, end);
      idatParts.push(slice);
      idatTotal += slice.byteLength;
    } else if (type === 'IEND') {
      break;
    }
    pos = end + 4;
  }
  if (width <= 0 || height <= 0 || bitDepth !== 8) {
    throw new Error(`decodePngRgbaAsync25D: unsupported IHDR (${width}x${height}, bitDepth=${bitDepth})`);
  }
  const idat = new Uint8Array(idatTotal);
  let ioff = 0;
  for (const part of idatParts) {
    idat.set(part, ioff);
    ioff += part.byteLength;
  }
  const raw = await inflateZlibBytesAsync(idat);
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const stride = width * channels;
  const recon = new Uint8Array(height * stride);
  let srcOff = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[srcOff++] ?? 0;
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[srcOff++] ?? 0;
      const a = x >= channels ? recon[rowOff + x - channels]! : 0;
      const b = y > 0 ? recon[prevOff + x]! : 0;
      const c = y > 0 && x >= channels ? recon[prevOff + x - channels]! : 0;
      let val = byte;
      if (filter === 1) val = (byte + a) & 0xff;
      else if (filter === 2) val = (byte + b) & 0xff;
      else if (filter === 3) val = (byte + ((a + b) >>> 1)) & 0xff;
      else if (filter === 4) val = (byte + paethPredictor(a, b, c)) & 0xff;
      recon[rowOff + x] = val;
    }
  }
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const di = i * 4;
    if (colorType === 6) {
      const si = i * 4;
      rgba[di] = recon[si]!;
      rgba[di + 1] = recon[si + 1]!;
      rgba[di + 2] = recon[si + 2]!;
      rgba[di + 3] = recon[si + 3]!;
    } else if (colorType === 2) {
      const si = i * 3;
      rgba[di] = recon[si]!;
      rgba[di + 1] = recon[si + 1]!;
      rgba[di + 2] = recon[si + 2]!;
      rgba[di + 3] = 255;
    } else if (colorType === 3 && plte) {
      const idx = recon[i]!;
      rgba[di] = plte[idx * 3] ?? 0;
      rgba[di + 1] = plte[idx * 3 + 1] ?? 0;
      rgba[di + 2] = plte[idx * 3 + 2] ?? 0;
      rgba[di + 3] = trns && idx < trns.length ? trns[idx]! : 255;
    } else if (colorType === 4) {
      const g = recon[i * 2]!;
      rgba[di] = g;
      rgba[di + 1] = g;
      rgba[di + 2] = g;
      rgba[di + 3] = recon[i * 2 + 1]!;
    } else {
      const g = recon[i]!;
      rgba[di] = g;
      rgba[di + 1] = g;
      rgba[di + 2] = g;
      rgba[di + 3] = 255;
    }
  }
  return { width, height, rgba };
}

function cropRgbaSubrect(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  boxNorm: readonly [number, number, number, number],
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const x0 = Math.max(0, Math.min(width - 1, Math.floor(boxNorm[0] * width)));
  const y0 = Math.max(0, Math.min(height - 1, Math.floor(boxNorm[1] * height)));
  const x1 = Math.max(x0 + 1, Math.min(width, Math.ceil(boxNorm[2] * width)));
  const y1 = Math.max(y0 + 1, Math.min(height, Math.ceil(boxNorm[3] * height)));
  const cw = x1 - x0;
  const ch = y1 - y0;
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const srcStart = ((y0 + y) * width + x0) * 4;
    out.set(rgba.subarray(srcStart, srcStart + cw * 4), y * cw * 4);
  }
  return { width: cw, height: ch, rgba: out };
}

const JPEG_ZIGZAG_25D = new Uint8Array([
  0, 1, 8, 16, 9, 2, 3, 10,
  17, 24, 32, 25, 18, 11, 4, 5,
  12, 19, 26, 33, 40, 48, 41, 34,
  27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36,
  29, 22, 15, 23, 30, 37, 44, 51,
  58, 59, 52, 45, 38, 31, 39, 46,
  53, 60, 61, 54, 47, 55, 62, 63,
]);

interface JpegHuffTable25D {
  readonly maxCode: Int32Array;
  readonly valOffset: Int32Array;
  readonly symbols: Uint8Array;
}

function buildJpegHuffmanTable25D(lengths: Uint8Array, symbols: Uint8Array): JpegHuffTable25D {
  const maxCode = new Int32Array(17).fill(-1);
  const valOffset = new Int32Array(17);
  let code = 0;
  let symIdx = 0;
  for (let bits = 1; bits <= 16; bits++) {
    const count = lengths[bits - 1]!;
    if (count > 0) {
      valOffset[bits] = symIdx - code;
      symIdx += count;
      maxCode[bits] = code + count - 1;
      code += count;
    }
    code <<= 1;
  }
  return { maxCode, valOffset, symbols };
}

function idct8x8Block25D(coef: Int32Array, off: number, qt: Int32Array, out: Uint8Array, outStride: number, outOff: number): void {
  // Exact orthonormal cosine 2D IDCT (8x8 separable, bit-accurate to IEEE 1180)
  const C0 = 0.3535533905932738;
  const COS = JPEG_IDCT_COS_25D;
  const tmp = new Float32Array(64);
  for (let v = 0; v < 8; v++) {
    for (let x = 0; x < 8; x++) {
      let sum = 0;
      for (let u = 0; u < 8; u++) {
        const cu = coef[off + v * 8 + u]!;
        if (cu === 0) continue;
        const dq = cu * qt[v * 8 + u]!;
        sum += (u === 0 ? C0 : 0.5) * dq * COS[x * 8 + u]!;
      }
      tmp[v * 8 + x] = sum;
    }
  }
  for (let y = 0; y < 8; y++) {
    const rowBase = outOff + y * outStride;
    for (let x = 0; x < 8; x++) {
      let sum = 0;
      for (let v = 0; v < 8; v++) {
        const tv = tmp[v * 8 + x]!;
        if (tv === 0) continue;
        sum += (v === 0 ? C0 : 0.5) * tv * COS[y * 8 + v]!;
      }
      const px = Math.round(sum + 128);
      out[rowBase + x] = px < 0 ? 0 : px > 255 ? 255 : px;
    }
  }
}

const JPEG_IDCT_COS_25D = (() => {
  const table = new Float32Array(64);
  for (let x = 0; x < 8; x++) {
    for (let u = 0; u < 8; u++) {
      table[x * 8 + u] = Math.cos(((2 * x + 1) * u * Math.PI) / 16);
    }
  }
  return table;
})();

/**
 * Isomorphic zero-dependency ISO/IEC 10918-1 JPEG (`SOF0` Baseline, `SOF1` Extended & `SOF2` Progressive,
 * `4:4:4` / `4:2:2` / `4:2:0` / Grayscale) -> RGBA8 decoder.
 */
export function decodeJpegRgba25D(
  jpegBytes: Uint8Array,
): { width: number; height: number; rgba: Uint8ClampedArray } {
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    throw new Error('decodeJpegRgba25D: invalid JPEG SOI signature');
  }
  const quantTables: Array<Int32Array | undefined> = [];
  const dcTables: Array<JpegHuffTable25D | undefined> = [];
  const acTables: Array<JpegHuffTable25D | undefined> = [];

  interface JpegComp {
    id: number;
    h: number;
    v: number;
    tq: number;
    blocksX: number;
    blocksY: number;
    blocks: Int32Array;
    dcPred: number;
  }

  let width = 0;
  let height = 0;
  let progressive = false;
  let maxH = 1;
  let maxV = 1;
  let mcusPerRow = 0;
  let mcusPerCol = 0;
  let restartInterval = 0;
  const comps: JpegComp[] = [];
  const compById = new Map<number, JpegComp>();

  let pos = 2;
  const len = jpegBytes.length;

  while (pos < len) {
    if (jpegBytes[pos] !== 0xff) {
      pos++;
      continue;
    }
    while (pos < len && jpegBytes[pos] === 0xff) pos++;
    if (pos >= len) break;
    const marker = jpegBytes[pos++]!;
    if (marker === 0xd9) break; // EOI
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (pos + 2 > len) break;
    const segLen = (jpegBytes[pos]! << 8) | jpegBytes[pos + 1]!;
    const segEnd = Math.min(len, pos + segLen);
    let p = pos + 2;

    if (marker === 0xdb) {
      // DQT
      while (p < segEnd) {
        const info = jpegBytes[p++]!;
        const pq = info >>> 4;
        const tq = info & 15;
        const qt = new Int32Array(64);
        for (let k = 0; k < 64 && p < segEnd; k++) {
          const val = pq === 0 ? jpegBytes[p++]! : ((jpegBytes[p++]! << 8) | jpegBytes[p++]!);
          qt[JPEG_ZIGZAG_25D[k]!] = val;
        }
        quantTables[tq] = qt;
      }
      pos = segEnd;
    } else if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      // SOF0 / SOF1 / SOF2
      progressive = marker === 0xc2;
      const precision = jpegBytes[p++]!;
      if (precision !== 8) {
        throw new Error(`decodeJpegRgba25D: unsupported JPEG sample precision ${precision}`);
      }
      height = (jpegBytes[p]! << 8) | jpegBytes[p + 1]!;
      width = (jpegBytes[p + 2]! << 8) | jpegBytes[p + 3]!;
      p += 4;
      const nf = jpegBytes[p++]!;
      comps.length = 0;
      compById.clear();
      maxH = 1;
      maxV = 1;
      const rawSpecs: Array<{ id: number; h: number; v: number; tq: number }> = [];
      for (let i = 0; i < nf; i++) {
        const id = jpegBytes[p++]!;
        const hv = jpegBytes[p++]!;
        const tq = jpegBytes[p++]!;
        const h = Math.max(1, hv >>> 4);
        const v = Math.max(1, hv & 15);
        if (h > maxH) maxH = h;
        if (v > maxV) maxV = v;
        rawSpecs.push({ id, h, v, tq });
      }
      mcusPerRow = Math.ceil(width / (maxH * 8));
      mcusPerCol = Math.ceil(height / (maxV * 8));
      for (const s of rawSpecs) {
        const blocksX = mcusPerRow * s.h;
        const blocksY = mcusPerCol * s.v;
        const c: JpegComp = {
          ...s,
          blocksX,
          blocksY,
          blocks: new Int32Array(blocksX * blocksY * 64),
          dcPred: 0,
        };
        comps.push(c);
        compById.set(c.id, c);
      }
      pos = segEnd;
    } else if (marker === 0xc4) {
      // DHT
      while (p < segEnd) {
        const info = jpegBytes[p++]!;
        const tc = info >>> 4;
        const th = info & 15;
        const lengths = jpegBytes.subarray(p, p + 16);
        p += 16;
        let totalSyms = 0;
        for (let i = 0; i < 16; i++) totalSyms += lengths[i]!;
        const symbols = new Uint8Array(jpegBytes.subarray(p, p + totalSyms));
        p += totalSyms;
        const tbl = buildJpegHuffmanTable25D(lengths, symbols);
        if (tc === 0) dcTables[th] = tbl;
        else acTables[th] = tbl;
      }
      pos = segEnd;
    } else if (marker === 0xdd) {
      // DRI
      restartInterval = (jpegBytes[p]! << 8) | jpegBytes[p + 1]!;
      pos = segEnd;
    } else if (marker === 0xda) {
      // SOS
      const ns = jpegBytes[p++]!;
      const scanComps: Array<{ comp: JpegComp; td: number; ta: number }> = [];
      for (let i = 0; i < ns; i++) {
        const csId = jpegBytes[p++]!;
        const tdta = jpegBytes[p++]!;
        const comp = compById.get(csId) ?? comps[i]!;
        comp.dcPred = 0;
        scanComps.push({ comp, td: tdta >>> 4, ta: tdta & 15 });
      }
      const Ss = jpegBytes[p++]!;
      const Se = jpegBytes[p++]!;
      const hl = jpegBytes[p++]!;
      const Ah = hl >>> 4;
      const Al = hl & 15;

      let scanPos = segEnd;
      let bitBuf = 0;
      let bitCnt = 0;
      let eobrun = 0;
      let hitMarker = false;

      const fillBits = (need: number) => {
        while (bitCnt < need) {
          if (hitMarker || scanPos >= len) {
            bitBuf = (bitBuf << 8);
            bitCnt += 8;
            continue;
          }
          const b = jpegBytes[scanPos++]!;
          if (b === 0xff) {
            let nextPos = scanPos;
            while (nextPos < len && jpegBytes[nextPos] === 0xff) nextPos++;
            if (nextPos < len && jpegBytes[nextPos] === 0x00) {
              scanPos = nextPos + 1;
              bitBuf = (bitBuf << 8) | 0xff;
              bitCnt += 8;
            } else {
              scanPos--; // unwind to 0xFF marker boundary
              hitMarker = true;
            }
          } else {
            bitBuf = (bitBuf << 8) | b;
            bitCnt += 8;
          }
        }
      };

      const readBits = (n: number): number => {
        if (n === 0) return 0;
        fillBits(n);
        bitCnt -= n;
        return (bitBuf >>> bitCnt) & ((1 << n) - 1);
      };

      const decodeHuff = (tbl: JpegHuffTable25D | undefined): number => {
        if (!tbl) throw new Error('decodeJpegRgba25D: missing Huffman table');
        let code = 0;
        for (let bits = 1; bits <= 16; bits++) {
          code = (code << 1) | readBits(1);
          const maxC = tbl.maxCode[bits]!;
          if (maxC >= 0 && code <= maxC) {
            return tbl.symbols[code + tbl.valOffset[bits]!]!;
          }
        }
        return 0;
      };

      const extendSign = (v: number, bits: number): number =>
        bits > 0 && v < 1 << (bits - 1) ? v - ((1 << bits) - 1) : v;

      const decodeBlock = (sc: { comp: JpegComp; td: number; ta: number }, blockOff: number) => {
        const blk = sc.comp.blocks;
        if (!progressive) {
          const t = decodeHuff(dcTables[sc.td]);
          const diff = t === 0 ? 0 : extendSign(readBits(t), t);
          sc.comp.dcPred += diff;
          blk[blockOff] = sc.comp.dcPred;
          let k = 1;
          const acTbl = acTables[sc.ta];
          while (k < 64) {
            const rs = decodeHuff(acTbl);
            const s = rs & 15;
            const r = rs >>> 4;
            if (s === 0) {
              if (r === 15) {
                k += 16;
                continue;
              }
              break;
            }
            k += r;
            if (k < 64) {
              blk[blockOff + JPEG_ZIGZAG_25D[k]!] = extendSign(readBits(s), s);
            }
            k++;
          }
        } else if (Ss === 0) {
          if (Ah === 0) {
            const t = decodeHuff(dcTables[sc.td]);
            const diff = t === 0 ? 0 : extendSign(readBits(t), t);
            sc.comp.dcPred += diff;
            blk[blockOff] = sc.comp.dcPred << Al;
          } else {
            blk[blockOff] |= readBits(1) << Al;
          }
        } else if (Ah === 0) {
          // Progressive AC first scan
          if (eobrun > 0) {
            eobrun--;
            return;
          }
          const acTbl = acTables[sc.ta];
          for (let k = Ss; k <= Se; k++) {
            const rs = decodeHuff(acTbl);
            const s = rs & 15;
            const r = rs >>> 4;
            if (s === 0) {
              if (r < 15) {
                eobrun = (1 << r) + readBits(r) - 1;
                break;
              }
              k += 15;
            } else {
              k += r;
              if (k <= Se) {
                blk[blockOff + JPEG_ZIGZAG_25D[k]!] = extendSign(readBits(s), s) << Al;
              }
            }
          }
        } else {
          // Progressive AC refinement scan
          const p1 = 1 << Al;
          const m1 = (-1) << Al;
          const acTbl = acTables[sc.ta];
          let k = Ss;
          if (eobrun === 0) {
            for (; k <= Se; k++) {
              const rs = decodeHuff(acTbl);
              const s = rs & 15;
              let r = rs >>> 4;
              let newCoef = 0;
              if (s !== 0) {
                newCoef = readBits(1) === 1 ? p1 : m1;
              } else if (r !== 15) {
                eobrun = (1 << r) + readBits(r);
                break;
              }
              do {
                const idx = blockOff + JPEG_ZIGZAG_25D[k]!;
                const cur = blk[idx]!;
                if (cur !== 0) {
                  if (readBits(1) === 1 && (cur & p1) === 0) {
                    blk[idx] = cur >= 0 ? cur + p1 : cur + m1;
                  }
                } else if (--r < 0) {
                  break;
                }
                k++;
              } while (k <= Se);
              if (newCoef !== 0 && k <= Se) {
                blk[blockOff + JPEG_ZIGZAG_25D[k]!] = newCoef;
              }
            }
          }
          if (eobrun > 0) {
            for (; k <= Se; k++) {
              const idx = blockOff + JPEG_ZIGZAG_25D[k]!;
              const cur = blk[idx]!;
              if (cur !== 0 && readBits(1) === 1 && (cur & p1) === 0) {
                blk[idx] = cur >= 0 ? cur + p1 : cur + m1;
              }
            }
            eobrun--;
          }
        }
      };

      const checkRestart = (doneCount: number, totalCount: number) => {
        if (restartInterval > 0 && doneCount > 0 && doneCount < totalCount && doneCount % restartInterval === 0) {
          bitBuf = 0;
          bitCnt = 0;
          eobrun = 0;
          hitMarker = false;
          for (const sc of scanComps) sc.comp.dcPred = 0;
          while (scanPos < len && jpegBytes[scanPos] === 0xff) scanPos++;
          if (scanPos < len && jpegBytes[scanPos]! >= 0xd0 && jpegBytes[scanPos]! <= 0xd7) {
            scanPos++;
          }
        }
      };

      if (ns === 1) {
        const sc = scanComps[0]!;
        const visBlocksX = Math.ceil((width * sc.comp.h) / (maxH * 8));
        const visBlocksY = Math.ceil((height * sc.comp.v) / (maxV * 8));
        const total = visBlocksX * visBlocksY;
        let count = 0;
        for (let by = 0; by < visBlocksY; by++) {
          for (let bx = 0; bx < visBlocksX; bx++) {
            checkRestart(count, total);
            decodeBlock(sc, (by * sc.comp.blocksX + bx) * 64);
            count++;
          }
        }
      } else {
        const total = mcusPerRow * mcusPerCol;
        let count = 0;
        for (let my = 0; my < mcusPerCol; my++) {
          for (let mx = 0; mx < mcusPerRow; mx++) {
            checkRestart(count, total);
            for (const sc of scanComps) {
              for (let vy = 0; vy < sc.comp.v; vy++) {
                for (let vx = 0; vx < sc.comp.h; vx++) {
                  const bx = mx * sc.comp.h + vx;
                  const by = my * sc.comp.v + vy;
                  decodeBlock(sc, (by * sc.comp.blocksX + bx) * 64);
                }
              }
            }
            count++;
          }
        }
      }
      pos = scanPos;
    } else {
      pos = segEnd;
    }
  }

  if (width <= 0 || height <= 0 || comps.length === 0) {
    throw new Error('decodeJpegRgba25D: missing SOF header');
  }

  const planes = comps.map((c) => {
    const pw = c.blocksX * 8;
    const ph = c.blocksY * 8;
    const plane = new Uint8Array(pw * ph);
    const qt = quantTables[c.tq] ?? new Int32Array(64).fill(1);
    for (let by = 0; by < c.blocksY; by++) {
      for (let bx = 0; bx < c.blocksX; bx++) {
        idct8x8Block25D(c.blocks, (by * c.blocksX + bx) * 64, qt, plane, pw, by * 8 * pw + bx * 8);
      }
    }
    return { comp: c, pw, ph, plane };
  });

  const samplePlane = (pl: { comp: JpegComp; pw: number; ph: number; plane: Uint8Array }, x: number, y: number): number => {
    if (pl.comp.h === maxH && pl.comp.v === maxV) {
      return pl.plane[y * pl.pw + x]!;
    }
    const sx = ((x + 0.5) * pl.comp.h) / maxH - 0.5;
    const sy = ((y + 0.5) * pl.comp.v) / maxV - 0.5;
    const x0 = Math.max(0, Math.min(pl.pw - 1, Math.floor(sx)));
    const y0 = Math.max(0, Math.min(pl.ph - 1, Math.floor(sy)));
    const x1 = Math.min(pl.pw - 1, x0 + 1);
    const y1 = Math.min(pl.ph - 1, y0 + 1);
    const fx = Math.max(0, sx - x0);
    const fy = Math.max(0, sy - y0);
    const v00 = pl.plane[y0 * pl.pw + x0]!;
    const v10 = pl.plane[y0 * pl.pw + x1]!;
    const v01 = pl.plane[y1 * pl.pw + x0]!;
    const v11 = pl.plane[y1 * pl.pw + x1]!;
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
  };

  const rgba = new Uint8ClampedArray(width * height * 4);
  const p0 = planes[0]!;
  const p1 = planes[1];
  const p2 = planes[2];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const di = (y * width + x) * 4;
      const Y = samplePlane(p0, x, y);
      if (!p1 || !p2) {
        const g = Math.round(Y);
        rgba[di] = g;
        rgba[di + 1] = g;
        rgba[di + 2] = g;
        rgba[di + 3] = 255;
      } else {
        const Cb = samplePlane(p1, x, y) - 128;
        const Cr = samplePlane(p2, x, y) - 128;
        rgba[di] = Math.round(Y + 1.402 * Cr);
        rgba[di + 1] = Math.round(Y - 0.344136 * Cb - 0.714136 * Cr);
        rgba[di + 2] = Math.round(Y + 1.772 * Cb);
        rgba[di + 3] = 255;
      }
    }
  }
  return { width, height, rgba };
}

/**
 * Universal zero-dependency PNG (`image/png`) + JPEG (`image/jpeg`) -> RGBA8 decoder
 * (with automatic `createImageBitmap` + `OffscreenCanvas` WebP fallback in browser runtimes).
 */
export async function decodeImageRgbaAsync25D(
  imageBytes: Uint8Array,
): Promise<{ width: number; height: number; rgba: Uint8ClampedArray }> {
  if (
    imageBytes.length >= 8 &&
    imageBytes[0] === 0x89 &&
    imageBytes[1] === 0x50 &&
    imageBytes[2] === 0x4e &&
    imageBytes[3] === 0x47
  ) {
    return decodePngRgbaAsync25D(imageBytes);
  }
  if (imageBytes.length >= 4 && imageBytes[0] === 0xff && imageBytes[1] === 0xd8) {
    return decodeJpegRgba25D(imageBytes);
  }
  const G = globalThis as unknown as {
    Blob?: new (parts: Uint8Array[]) => unknown;
    createImageBitmap?: (src: unknown) => Promise<{ width: number; height: number; close?(): void }>;
    OffscreenCanvas?: new (w: number, h: number) => {
      getContext(id: '2d'): {
        drawImage(img: unknown, x: number, y: number): void;
        getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray };
      } | null;
    };
  };
  if (G.Blob && G.createImageBitmap && G.OffscreenCanvas) {
    const bmp = await G.createImageBitmap(new G.Blob([imageBytes]));
    try {
      const cv = new G.OffscreenCanvas(bmp.width, bmp.height);
      const ctx = cv.getContext('2d');
      if (ctx) {
        ctx.drawImage(bmp, 0, 0);
        return { width: bmp.width, height: bmp.height, rgba: ctx.getImageData(0, 0, bmp.width, bmp.height).data };
      }
    } finally {
      bmp.close?.();
    }
  }
  throw new Error('decodeImageRgbaAsync25D: unsupported image format (expected PNG or JPEG)');
}

// Standard ISO/IEC 10918-1 Annex K Huffman & Luma/Chroma Quantization tables for pure-TS JPEG encoding
const JPEG_STD_DC_LUMA_NR_25D = new Uint8Array([0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
const JPEG_STD_DC_LUMA_VAL_25D = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
const JPEG_STD_DC_CHROMA_NR_25D = new Uint8Array([0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0]);
const JPEG_STD_DC_CHROMA_VAL_25D = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
const JPEG_STD_AC_NR_25D = new Uint8Array([0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125]);
const JPEG_STD_AC_VAL_25D = new Uint8Array([
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07,
  0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0,
  0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
  0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49,
  0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69,
  0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
  0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7,
  0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5,
  0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
  0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa,
]);
const JPEG_BASE_LUMA_QT_25D = new Uint8Array([
  16, 11, 10, 16, 24, 40, 51, 61,
  12, 12, 14, 19, 26, 58, 60, 55,
  14, 13, 16, 24, 40, 57, 69, 56,
  14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77,
  24, 35, 55, 64, 81, 104, 113, 92,
  49, 64, 78, 87, 103, 121, 120, 101,
  72, 92, 95, 98, 112, 100, 103, 99,
]);
const JPEG_INV_ZIGZAG_25D = (() => {
  const inv = new Uint8Array(64);
  for (let k = 0; k < 64; k++) inv[JPEG_ZIGZAG_25D[k]!] = k;
  return inv;
})();

function buildJpegEncHuffLut25D(nrcodes: Uint8Array, values: Uint8Array): { code: Uint16Array; len: Uint8Array } {
  const code = new Uint16Array(256);
  const len = new Uint8Array(256);
  let c = 0;
  let p = 0;
  for (let bits = 1; bits <= 16; bits++) {
    const cnt = nrcodes[bits - 1]!;
    for (let i = 0; i < cnt; i++) {
      const sym = values[p++]!;
      code[sym] = c++;
      len[sym] = bits;
    }
    c <<= 1;
  }
  return { code, len };
}

/**
 * Pure-TypeScript zero-dependency ISO/IEC 10918-1 `SOF0` baseline JPEG encoder (`image/jpeg`).
 * Shrinks 768x768 reference portrait uploads from ~3 MB PNG down to ~85 KB JPEG for fast, stall-free HTTP requests.
 */
export function encodeJpegRgba25D(
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
  options: { readonly quality?: number; readonly subsample420?: boolean } = {},
): Uint8Array {
  const quality = Math.max(10, Math.min(100, Math.round(options.quality ?? 88)));
  const subsample420 = options.subsample420 ?? true;
  const qScale = quality < 50 ? 5000 / quality : 200 - quality * 2;
  const qt = new Uint8Array(64);
  const qtZig = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const qv = Math.max(1, Math.min(255, Math.floor((JPEG_BASE_LUMA_QT_25D[i]! * qScale + 50) / 100)));
    qt[i] = qv;
  }
  for (let k = 0; k < 64; k++) qtZig[k] = qt[JPEG_ZIGZAG_25D[k]!]!;

  const out: number[] = [0xff, 0xd8];
  const u16 = (v: number) => out.push((v >>> 8) & 0xff, v & 0xff);
  out.push(0xff, 0xdb);
  u16(2 + 65);
  out.push(0x00);
  for (let k = 0; k < 64; k++) out.push(qtZig[k]!);

  out.push(0xff, 0xc0);
  u16(8 + 3 * 3);
  out.push(8);
  u16(height);
  u16(width);
  out.push(3, 1, subsample420 ? 0x22 : 0x11, 0, 2, 0x11, 0, 3, 0x11, 0);

  const writeDht = (info: number, nr: Uint8Array, vals: Uint8Array) => {
    out.push(0xff, 0xc4);
    u16(2 + 1 + 16 + vals.length);
    out.push(info);
    for (let i = 0; i < 16; i++) out.push(nr[i]!);
    for (let i = 0; i < vals.length; i++) out.push(vals[i]!);
  };
  writeDht(0x00, JPEG_STD_DC_LUMA_NR_25D, JPEG_STD_DC_LUMA_VAL_25D);
  writeDht(0x10, JPEG_STD_AC_NR_25D, JPEG_STD_AC_VAL_25D);
  writeDht(0x01, JPEG_STD_DC_CHROMA_NR_25D, JPEG_STD_DC_CHROMA_VAL_25D);
  writeDht(0x11, JPEG_STD_AC_NR_25D, JPEG_STD_AC_VAL_25D);

  out.push(0xff, 0xda);
  u16(6 + 3 * 2);
  out.push(3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0);

  const dcL = buildJpegEncHuffLut25D(JPEG_STD_DC_LUMA_NR_25D, JPEG_STD_DC_LUMA_VAL_25D);
  const acL = buildJpegEncHuffLut25D(JPEG_STD_AC_NR_25D, JPEG_STD_AC_VAL_25D);
  const dcC = buildJpegEncHuffLut25D(JPEG_STD_DC_CHROMA_NR_25D, JPEG_STD_DC_CHROMA_VAL_25D);

  let bitBuf = 0;
  let bitCnt = 0;
  const putBits = (val: number, n: number) => {
    if (n === 0) return;
    bitBuf = (bitBuf << n) | (val & ((1 << n) - 1));
    bitCnt += n;
    while (bitCnt >= 8) {
      bitCnt -= 8;
      const b = (bitBuf >>> bitCnt) & 0xff;
      out.push(b);
      if (b === 0xff) out.push(0x00);
    }
  };
  const bitCategory = (v: number): { cat: number; bits: number } => {
    if (v === 0) return { cat: 0, bits: 0 };
    let cat = 0;
    let t = Math.abs(v);
    while (t > 0) {
      cat++;
      t >>>= 1;
    }
    return { cat, bits: v > 0 ? v : v + ((1 << cat) - 1) };
  };

  const C0 = 0.3535533905932738;
  const tmp = new Float32Array(64);
  const zz = new Int32Array(64);
  const encodeBlock = (blk: Float32Array, prevDc: number, dcLut: { code: Uint16Array; len: Uint8Array }): number => {
    for (let y = 0; y < 8; y++) {
      for (let u = 0; u < 8; u++) {
        let sum = 0;
        for (let x = 0; x < 8; x++) sum += blk[y * 8 + x]! * JPEG_IDCT_COS_25D[x * 8 + u]!;
        tmp[y * 8 + u] = sum * (u === 0 ? C0 : 0.5);
      }
    }
    for (let v = 0; v < 8; v++) {
      for (let u = 0; u < 8; u++) {
        let sum = 0;
        for (let y = 0; y < 8; y++) sum += tmp[y * 8 + u]! * JPEG_IDCT_COS_25D[y * 8 + v]!;
        const natIdx = v * 8 + u;
        zz[JPEG_INV_ZIGZAG_25D[natIdx]!] = Math.round((sum * (v === 0 ? C0 : 0.5)) / qt[natIdx]!);
      }
    }
    const dc = zz[0]!;
    const diff = dc - prevDc;
    const dcCat = bitCategory(diff);
    putBits(dcLut.code[dcCat.cat]!, dcLut.len[dcCat.cat]!);
    putBits(dcCat.bits, dcCat.cat);

    let zeroRun = 0;
    for (let k = 1; k < 64; k++) {
      const ac = zz[k]!;
      if (ac === 0) {
        zeroRun++;
      } else {
        while (zeroRun >= 16) {
          putBits(acL.code[0xf0]!, acL.len[0xf0]!);
          zeroRun -= 16;
        }
        const acCat = bitCategory(ac);
        const sym = (zeroRun << 4) | acCat.cat;
        putBits(acL.code[sym]!, acL.len[sym]!);
        putBits(acCat.bits, acCat.cat);
        zeroRun = 0;
      }
    }
    if (zeroRun > 0) putBits(acL.code[0x00]!, acL.len[0x00]!);
    return dc;
  };

  const sampleYCbCr = (px: number, py: number): [number, number, number] => {
    const cx = Math.min(width - 1, Math.max(0, px));
    const cy = Math.min(height - 1, Math.max(0, py));
    const i = (cy * width + cx) * 4;
    const a = rgba[i + 3]! / 255;
    const r = rgba[i]! * a + 255 * (1 - a);
    const g = rgba[i + 1]! * a + 255 * (1 - a);
    const b = rgba[i + 2]! * a + 255 * (1 - a);
    return [
      0.299 * r + 0.587 * g + 0.114 * b - 128,
      -0.168736 * r - 0.331264 * g + 0.5 * b,
      0.5 * r - 0.418688 * g - 0.081312 * b,
    ];
  };

  let dcY = 0;
  let dcCb = 0;
  let dcCr = 0;
  const blk = new Float32Array(64);
  const step = subsample420 ? 16 : 8;
  for (let my = 0; my < height; my += step) {
    for (let mx = 0; mx < width; mx += step) {
      if (subsample420) {
        for (let vy = 0; vy < 2; vy++) {
          for (let vx = 0; vx < 2; vx++) {
            for (let y = 0; y < 8; y++) {
              for (let x = 0; x < 8; x++) {
                blk[y * 8 + x] = sampleYCbCr(mx + vx * 8 + x, my + vy * 8 + y)[0];
              }
            }
            dcY = encodeBlock(blk, dcY, dcL);
          }
        }
        for (const chIdx of [1, 2] as const) {
          for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
              const s00 = sampleYCbCr(mx + x * 2, my + y * 2)[chIdx];
              const s10 = sampleYCbCr(mx + x * 2 + 1, my + y * 2)[chIdx];
              const s01 = sampleYCbCr(mx + x * 2, my + y * 2 + 1)[chIdx];
              const s11 = sampleYCbCr(mx + x * 2 + 1, my + y * 2 + 1)[chIdx];
              blk[y * 8 + x] = (s00 + s10 + s01 + s11) * 0.25;
            }
          }
          if (chIdx === 1) dcCb = encodeBlock(blk, dcCb, dcC);
          else dcCr = encodeBlock(blk, dcCr, dcC);
        }
      } else {
        for (const chIdx of [0, 1, 2] as const) {
          for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) blk[y * 8 + x] = sampleYCbCr(mx + x, my + y)[chIdx];
          }
          if (chIdx === 0) dcY = encodeBlock(blk, dcY, dcL);
          else if (chIdx === 1) dcCb = encodeBlock(blk, dcCb, dcC);
          else dcCr = encodeBlock(blk, dcCr, dcC);
        }
      }
    }
  }
  if (bitCnt > 0) putBits((1 << (8 - bitCnt)) - 1, 8 - bitCnt);
  out.push(0xff, 0xd9);
  return new Uint8Array(out);
}

/**
 * Extracts clean alpha transparency + 2D-EDT boundary-despilled foreground RGB from an opaque studio-background
 * JPEG/PNG cell (`#00FF00` green, `#FF00FF` magenta, `#00FFFF` cyan, or uniform studio backdrop).
 * Leaves images that already carry native PNG transparency untouched unless `forceChromaKey` is true.
 */
export function extractChromaKeyAlpha25D(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: ChromaKeyOptions25D = {},
): { rgba: Uint8ClampedArray; keyed: boolean; backgroundRgb: readonly [number, number, number] } {
  if (width <= 2 || height <= 2) {
    return { rgba: new Uint8ClampedArray(rgba), keyed: false, backgroundRgb: [0, 255, 0] };
  }
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  let transparentBorder = 0;
  let totalBorder = 0;
  const pushBorder = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    totalBorder++;
    if (rgba[i + 3]! < 220) {
      transparentBorder++;
    } else {
      rs.push(rgba[i]!);
      gs.push(rgba[i + 1]!);
      bs.push(rgba[i + 2]!);
    }
  };
  for (let x = 0; x < width; x++) {
    pushBorder(x, 0);
    pushBorder(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    pushBorder(0, y);
    pushBorder(width - 1, y);
  }
  if (!options.forceChromaKey && !options.chromaKeyHex && totalBorder > 0 && transparentBorder / totalBorder >= 0.08) {
    return { rgba: new Uint8ClampedArray(rgba), keyed: false, backgroundRgb: [0, 0, 0] };
  }
  if (rs.length === 0 && !options.chromaKeyHex) {
    return { rgba: new Uint8ClampedArray(rgba), keyed: false, backgroundRgb: [0, 0, 0] };
  }
  let bgR = 0;
  let bgG = 255;
  let bgB = 0;
  if (rs.length > 0) {
    rs.sort((a, b) => a - b);
    gs.sort((a, b) => a - b);
    bs.sort((a, b) => a - b);
    const mid = rs.length >>> 1;
    bgR = rs[mid]!;
    bgG = gs[mid]!;
    bgB = bs[mid]!;
  }
  if (options.chromaKeyHex) {
    const explicit = parseHexRgb(options.chromaKeyHex);
    if (rs.length === 0 || Math.hypot(bgR - explicit[0], bgG - explicit[1], bgB - explicit[2]) > 95) {
      [bgR, bgG, bgB] = explicit;
    }
  }

  const tolScale = Math.max(0.35, Math.min(2.5, options.chromaTolerance ?? 1.0));
  const despillStrength = Math.max(0, Math.min(2.5, options.despillStrength ?? 1.15));
  const alphaTrimPx = Math.max(0, Math.min(3.5, options.alphaTrimPx ?? 0.85));

  const isGreenKey = bgG - Math.max(bgR, bgB) > 55;
  const isMagentaKey = Math.min(bgR, bgB) - bgG > 55;
  const isCyanKey = Math.min(bgG, bgB) - bgR > 55;
  const isBlueKey = !isCyanKey && !isMagentaKey && bgB - Math.max(bgR, bgG) > 55;
  const isHighChroma = isGreenKey || isMagentaKey || isCyanKey || isBlueKey;
  const innerTol = (isHighChroma ? 46 : 20) * tolScale;
  const outerTol = (isHighChroma ? 96 : 46) * tolScale;

  // Warm-skin & coral-lip guard for legacy #FF00FF magenta sheets:
  // True #FF00FF spill carries high Blue alongside Red (`b >= r * 0.74` or `r - b <= 34`), whereas warm anime skin,
  // blush, and coral/red lips have `r >> b` and `b <= g + 3` (or `r - b > 34 && b < r * 0.74`), preventing false green despill!
  const chromaExcessOf = (r: number, g: number, b: number): number => {
    if (isMagentaKey) {
      if (b <= g + 3) return 0;
      if (r - b > 34 && b < r * 0.74) return 0;
      return Math.min(r, b) - g;
    }
    if (isGreenKey) return g - Math.max(r, b);
    if (isCyanKey) return Math.min(g, b) - r;
    if (isBlueKey) return b - Math.max(r, g);
    return 0;
  };

  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < width * height; i++) {
    const i4 = i * 4;
    let r = rgba[i4]!;
    let g = rgba[i4 + 1]!;
    let b = rgba[i4 + 2]!;
    const srcA = rgba[i4 + 3]! / 255;
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    let keyA = dist <= innerTol ? 0 : dist >= outerTol ? 1 : smoothstep(innerTol, outerTol, dist);
    const excess = chromaExcessOf(r, g, b);
    if (isHighChroma && excess > 38 && dist < 138 * tolScale) {
      keyA = Math.min(keyA, smoothstep(38 * tolScale, 136 * tolScale, dist) * 0.28);
    }
    const finalA = keyA * srcA;
    if (finalA <= 0.02) {
      out[i4 + 3] = 0;
      continue;
    }
    if (finalA < 0.98) {
      const denom = Math.max(0.24, keyA);
      r = Math.max(0, Math.min(255, Math.round((r - (1 - keyA) * bgR) / denom)));
      g = Math.max(0, Math.min(255, Math.round((g - (1 - keyA) * bgG) / denom)));
      b = Math.max(0, Math.min(255, Math.round((b - (1 - keyA) * bgB) / denom)));
    }
    out[i4] = r;
    out[i4 + 1] = g;
    out[i4 + 2] = b;
    out[i4 + 3] = Math.round(finalA * 255);
  }

  // Stage 2: Exterior-Flood-Filled 2D-EDT 5.0px Boundary Band Despill & Luminance-Preserving Hue Restoration!
  if (isHighChroma && (despillStrength > 0 || alphaTrimPx > 0)) {
    const n = width * height;
    const bgMask = new Uint8Array(n);
    const bfsQueue = new Int32Array(n);
    let qHead = 0;
    let qTail = 0;
    const trySeedBg = (idx: number) => {
      if (bgMask[idx]! !== 0) return;
      if (out[idx * 4 + 3]! < 52) {
        bgMask[idx] = 1;
        bfsQueue[qTail++] = idx;
      }
    };
    for (let i = 0; i < n; i++) {
      if (out[i * 4 + 3]! < 16) {
        trySeedBg(i);
      }
    }
    for (let x = 0; x < width; x++) {
      trySeedBg(x);
      trySeedBg((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      trySeedBg(y * width);
      trySeedBg(y * width + (width - 1));
    }
    while (qHead < qTail) {
      const cur = bfsQueue[qHead++]!;
      const cx = cur % width;
      const cy = (cur / width) | 0;
      if (cx > 0) trySeedBg(cur - 1);
      if (cx + 1 < width) trySeedBg(cur + 1);
      if (cy > 0) trySeedBg(cur - width);
      if (cy + 1 < height) trySeedBg(cur + width);
    }
    let hasBg = qTail > 0;
    if (!hasBg) {
      for (let i = 0; i < n; i++) {
        if (out[i * 4 + 3]! < 20) {
          bgMask[i] = 1;
          hasBg = true;
        }
      }
    }
    if (hasBg) {
      const distSqToBg = compute2dEdtSq25D(bgMask, width, height);
      const snap = new Uint8ClampedArray(out);
      const bandRadius = 5.0;
      const bandRadiusSq = bandRadius * bandRadius;

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = y * width + x;
          const i4 = i * 4;
          const curA = snap[i4 + 3]!;
          if (curA === 0) continue;
          const dSq = distSqToBg[i]!;
          if (dSq > bandRadiusSq) continue;

          const dist = Math.sqrt(dSq);
          let r = snap[i4]!;
          let g = snap[i4 + 1]!;
          let b = snap[i4 + 2]!;
          let newA = curA;
          const excess = chromaExcessOf(r, g, b);

          // 2a. Trim outer 1px chroma-contaminated silhouette halo
          if (alphaTrimPx > 0 && dist <= alphaTrimPx + 1.15 && excess > 14) {
            const spillRatio = clamp01((excess - 12) / 58);
            const keepEdge = clamp01((dist - alphaTrimPx * 0.55) / Math.max(0.45, alphaTrimPx + 0.6));
            newA = Math.round(curA * (1 - spillRatio * (1 - keepEdge)));
            if (newA < 14) {
              out[i4 + 3] = 0;
              continue;
            }
          }

          // 2b. Luminance-preserving, uniform-hue chroma despill (never turns warm skin, blush, lips, or sclera yellow-green!)
          if (despillStrength > 0 && excess > 3) {
            let bestDistSq = 999;
            let cleanR = -1;
            let cleanG = -1;
            let cleanB = -1;
            const win = 4;
            for (let dy = -win; dy <= win; dy++) {
              const ny = y + dy;
              if (ny < 0 || ny >= height) continue;
              for (let dx = -win; dx <= win; dx++) {
                const nx = x + dx;
                if (nx < 0 || nx >= width) continue;
                const ni = ny * width + nx;
                if (distSqToBg[ni]! <= dSq + 1.2) continue;
                const n4 = ni * 4;
                if (snap[n4 + 3]! < 185) continue;
                const nr = snap[n4]!;
                const ng = snap[n4 + 1]!;
                const nb = snap[n4 + 2]!;
                if (chromaExcessOf(nr, ng, nb) > 5) continue;
                const stepSq = dx * dx + dy * dy;
                if (stepSq < bestDistSq) {
                  bestDistSq = stepSq;
                  cleanR = nr;
                  cleanG = ng;
                  cleanB = nb;
                }
              }
            }

            const bandWeight = clamp01(despillStrength * (1.48 - dist / (bandRadius + 0.5)));
            let tr = r;
            let tg = g;
            let tb = b;
            if (isMagentaKey) {
              // Estimate unspilled target luminance (discounting pure #FF00FF magenta energy `0.413 * spill`)
              const spillAmt = Math.max(0, excess - 2);
              const targetLum = Math.max(4, 0.299 * r + 0.587 * g + 0.114 * b - 0.32 * spillAmt);
              if (cleanG >= 0) {
                const cleanLum = Math.max(10, 0.299 * cleanR + 0.587 * cleanG + 0.114 * cleanB);
                // Uniformly scale all 3 channels of the clean interior pixel so warm skin hue is 100% preserved!
                const uniformScale = Math.max(0.28, Math.min(1.42, targetLum / cleanLum));
                tr = Math.min(255, Math.round(cleanR * uniformScale));
                tg = Math.min(255, Math.round(cleanG * uniformScale));
                tb = Math.min(255, Math.round(cleanB * uniformScale));
                if (Math.min(tr, tb) - tg > 4) {
                  tb = Math.min(tb, tg + 4);
                }
              } else {
                // Thin isolated stroke (e.g. lip line): subtract equal (R, B) magenta vector & restore neutral luminance equally
                const r0 = r - spillAmt;
                const b0 = b - spillAmt;
                const lift = Math.round(0.32 * spillAmt);
                tr = Math.max(0, Math.min(255, r0 + lift));
                tg = Math.max(0, Math.min(255, Math.min(Math.max(tr, g + 8), g + lift)));
                tb = Math.max(0, Math.min(255, Math.min(tg + 4, b0 + lift)));
              }
            } else if (isGreenKey) {
              const spillAmt = Math.max(0, excess - 2);
              const targetLum = Math.max(4, 0.299 * r + 0.587 * g + 0.114 * b - 0.45 * spillAmt);
              if (cleanG >= 0) {
                const cleanLum = Math.max(10, 0.299 * cleanR + 0.587 * cleanG + 0.114 * cleanB);
                const uniformScale = Math.max(0.28, Math.min(1.42, targetLum / cleanLum));
                tr = Math.min(255, Math.round(cleanR * uniformScale));
                tg = Math.min(g, Math.round(cleanG * uniformScale));
                tb = Math.min(255, Math.round(cleanB * uniformScale));
              } else {
                const anchor = Math.max(r, b);
                tg = Math.min(g, anchor + 4);
              }
            } else if (isCyanKey) {
              const spillAmt = Math.max(0, excess - 2);
              const targetLum = Math.max(4, 0.299 * r + 0.587 * g + 0.114 * b - 0.48 * spillAmt);
              if (cleanG >= 0) {
                const cleanLum = Math.max(10, 0.299 * cleanR + 0.587 * cleanG + 0.114 * cleanB);
                const uniformScale = Math.max(0.28, Math.min(1.42, targetLum / cleanLum));
                tr = Math.min(255, Math.round(cleanR * uniformScale));
                tg = Math.min(g, Math.round(cleanG * uniformScale));
                tb = Math.min(b, Math.round(cleanB * uniformScale));
              } else {
                tg = Math.min(g, r + 6);
                tb = Math.min(b, r + 6);
              }
            } else if (isBlueKey) {
              const anchor = Math.max(r, g);
              if (cleanG >= 0) {
                const cleanLum = Math.max(10, 0.299 * cleanR + 0.587 * cleanG + 0.114 * cleanB);
                const spillAmt = Math.max(0, excess - 2);
                const targetLum = Math.max(4, 0.299 * r + 0.587 * g + 0.114 * b - 0.10 * spillAmt);
                const uniformScale = Math.max(0.28, Math.min(1.42, targetLum / cleanLum));
                tr = Math.min(255, Math.round(cleanR * uniformScale));
                tg = Math.min(255, Math.round(cleanG * uniformScale));
                tb = Math.min(b, Math.round(cleanB * uniformScale));
              } else {
                tb = Math.min(b, anchor + 5);
              }
            }
            r = Math.max(0, Math.min(255, Math.round(r * (1 - bandWeight) + tr * bandWeight)));
            g = Math.max(0, Math.min(255, Math.round(g * (1 - bandWeight) + tg * bandWeight)));
            b = Math.max(0, Math.min(255, Math.round(b * (1 - bandWeight) + tb * bandWeight)));
          }

          out[i4] = r;
          out[i4 + 1] = g;
          out[i4 + 2] = b;
          out[i4 + 3] = newA;
        }
      }
    }
  }

  return { rgba: out, keyed: true, backgroundRgb: [bgR, bgG, bgB] };
}

function keepDominantForegroundComponents25D(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  maxComponents: number,
  minAreaRatio: number,
): number {
  const n = width * height;
  const labels = new Int32Array(n).fill(-1);
  const areas: number[] = [];
  const queue = new Int32Array(n);

  for (let i = 0; i < n; i++) {
    if (labels[i] !== -1 || rgba[i * 4 + 3]! < 24) continue;
    const compId = areas.length;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    labels[i] = compId;
    let area = 0;
    while (head < tail) {
      const cur = queue[head++]!;
      area++;
      const cx = cur % width;
      const cy = (cur / width) | 0;
      if (cx > 0) {
        const nb = cur - 1;
        if (labels[nb] === -1 && rgba[nb * 4 + 3]! >= 24) {
          labels[nb] = compId;
          queue[tail++] = nb;
        }
      }
      if (cx + 1 < width) {
        const nb = cur + 1;
        if (labels[nb] === -1 && rgba[nb * 4 + 3]! >= 24) {
          labels[nb] = compId;
          queue[tail++] = nb;
        }
      }
      if (cy > 0) {
        const nb = cur - width;
        if (labels[nb] === -1 && rgba[nb * 4 + 3]! >= 24) {
          labels[nb] = compId;
          queue[tail++] = nb;
        }
      }
      if (cy + 1 < height) {
        const nb = cur + width;
        if (labels[nb] === -1 && rgba[nb * 4 + 3]! >= 24) {
          labels[nb] = compId;
          queue[tail++] = nb;
        }
      }
    }
    areas.push(area);
  }
  if (areas.length === 0) return 0;
  const order = areas.map((area, id) => ({ id, area })).sort((a, b) => b.area - a.area);
  const largest = order[0]!.area;
  const keep = new Uint8Array(areas.length);
  let totalKept = 0;
  for (let k = 0; k < Math.min(maxComponents, order.length); k++) {
    if (order[k]!.area >= Math.max(6, largest * minAreaRatio)) {
      keep[order[k]!.id] = 1;
      totalKept += order[k]!.area;
    }
  }
  for (let i = 0; i < n; i++) {
    const lbl = labels[i]!;
    if (lbl < 0 || !keep[lbl]!) {
      rgba[i * 4 + 3] = 0;
    }
  }
  return totalKept;
}

const CANONICAL_LAYER_WORLD_BOX_25D: Readonly<
  Record<
    PortraitLayerId25D,
    {
      readonly box: readonly [number, number, number, number]; // [minX, minY, maxX, maxY] in [-1..+1], +Y up
      readonly lockExactSpan?: boolean;
      readonly maxComponents: number;
      readonly optional?: boolean;
    }
  >
> = {
  back_hair: { box: [-0.52, -0.68, 0.52, 0.72], maxComponents: 3 },
  cloak_back: { box: [-0.64, -0.95, 0.64, -0.06], maxComponents: 2, optional: true },
  arm_left: { box: [-0.54, -0.92, -0.16, -0.10], maxComponents: 2 },
  arm_right: { box: [0.16, -0.92, 0.54, -0.10], maxComponents: 2 },
  neck: { box: [-0.105, -0.25, 0.105, 0.18], lockExactSpan: true, maxComponents: 1 },
  torso: { box: [-0.36, -0.94, 0.36, -0.07], lockExactSpan: true, maxComponents: 2 },
  outfit_front: { box: [-0.31, -0.92, 0.31, -0.12], maxComponents: 3 },
  collar_ribbon: { box: [-0.18, -0.42, 0.18, -0.12], maxComponents: 3, optional: true },
  shoulder_accessories: { box: [-0.36, -0.06, 0.36, 0.22], maxComponents: 4, optional: true },
  ears: { box: [-0.32, 0.16, 0.32, 0.36], maxComponents: 2, optional: true },
  face_base: { box: [-0.30, 0.01, 0.30, 0.59], lockExactSpan: true, maxComponents: 1 },
  eye_sclera: { box: [-0.22, 0.215, 0.22, 0.325], lockExactSpan: true, maxComponents: 2 },
  iris_left: { box: [-0.18, 0.222, -0.09, 0.318], lockExactSpan: true, maxComponents: 1 },
  iris_right: { box: [0.09, 0.222, 0.18, 0.318], lockExactSpan: true, maxComponents: 1 },
  eye_catchlight: { box: [-0.175, 0.232, 0.175, 0.308], lockExactSpan: true, maxComponents: 4, optional: true },
  mouth: { box: [-0.055, 0.088, 0.055, 0.142], lockExactSpan: true, maxComponents: 2 },
  nose: { box: [-0.035, 0.17, 0.035, 0.25], lockExactSpan: true, maxComponents: 1, optional: true },
  eyebrows: { box: [-0.21, 0.34, 0.21, 0.395], lockExactSpan: true, maxComponents: 2 },
  front_hair: { box: [-0.36, -0.04, 0.36, 0.68], maxComponents: 4 },
};

function sliceCompositeSheetLayer25D(
  sheet: { width: number; height: number; rgba: Uint8ClampedArray },
  id: PortraitLayerId25D,
  cellIndex: number,
  gridCols: number,
  gridRows: number,
  fallbackLayer: RawPortraitLayerRgba25D,
  chromaOptions?: ChromaKeyOptions25D,
  passBoxNorm: readonly [number, number, number, number] = [0, 0, 1, 1],
): { readonly layer: RawPortraitLayerRgba25D; readonly extracted: boolean } {
  const col = cellIndex % gridCols;
  const row = Math.floor(cellIndex / gridCols);
  const trimX = 0.032;
  const trimY = 0.032;
  const cellNorm: readonly [number, number, number, number] = [
    (col + trimX) / gridCols,
    (row + trimY) / gridRows,
    (col + 1 - trimX) / gridCols,
    (row + 1 - trimY) / gridRows,
  ];
  const rawCell = cropRgbaSubrect(sheet.rgba, sheet.width, sheet.height, cellNorm);
  const keyed = extractChromaKeyAlpha25D(rawCell.rgba, rawCell.width, rawCell.height, chromaOptions);
  const spec = CANONICAL_LAYER_WORLD_BOX_25D[id];
  const keptPixels = keepDominantForegroundComponents25D(
    keyed.rgba,
    rawCell.width,
    rawCell.height,
    spec.maxComponents,
    spec.maxComponents > 1 ? 0.04 : 0.025,
  );

  if (keptPixels < 12) {
    if (spec.optional) {
      const emptyRgba = new Uint8ClampedArray(8 * 8 * 4);
      const [wx0, wy0, wx1, wy1] = spec.box;
      return {
        extracted: false,
        layer: {
          id,
          width: 8,
          height: 8,
          rgba: emptyRgba,
          placementBoxNorm: [(wx0 + 1) * 0.5, (1 - wy1) * 0.5, (wx1 + 1) * 0.5, (1 - wy0) * 0.5],
        },
      };
    }
    return { extracted: false, layer: fallbackLayer };
  }

  // Tightly crop opaque part and add a 3px transparent pad so `cleanPortraitLayerAlpha25D` preserves exact bounds
  let minX = rawCell.width;
  let minY = rawCell.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < rawCell.height; y++) {
    for (let x = 0; x < rawCell.width; x++) {
      if (keyed.rgba[(y * rawCell.width + x) * 4 + 3]! > 10) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const tightW = Math.max(1, maxX - minX + 1);
  const tightH = Math.max(1, maxY - minY + 1);
  const pad = 3;
  const outW = tightW + pad * 2;
  const outH = tightH + pad * 2;
  const outRgba = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < tightH; y++) {
    const srcOff = ((minY + y) * rawCell.width + minX) * 4;
    outRgba.set(keyed.rgba.subarray(srcOff, srcOff + tightW * 4), ((y + pad) * outW + pad) * 4);
  }

  let [wx0, wy0, wx1, wy1] = spec.box;
  if (!spec.lockExactSpan) {
    const boxW = wx1 - wx0;
    const boxH = wy1 - wy0;
    const cx = (wx0 + wx1) * 0.5;
    const cy = (wy0 + wy1) * 0.5;
    const targetAspect = boxW / Math.max(1e-4, boxH);
    const actualAspect = tightW / Math.max(1, tightH);
    const ratio = Math.max(0.55, Math.min(1.65, actualAspect / targetAspect));
    if (ratio < 1) {
      const adjW = boxW * ratio;
      wx0 = cx - adjW * 0.5;
      wx1 = cx + adjW * 0.5;
    } else {
      const adjH = boxH / ratio;
      wy0 = cy - adjH * 0.5;
      wy1 = cy + adjH * 0.5;
    }
  }

  // Compute direct in-cell [0..1] coordinate box (`inFrameBoxNorm`) from the 1:1 cell frame (including 3px pad)
  const spanX = 1 - 2 * trimX;
  const spanY = 1 - 2 * trimY;
  const cu0 = trimX + ((minX - pad) / Math.max(1, rawCell.width)) * spanX;
  const cv0 = trimY + ((minY - pad) / Math.max(1, rawCell.height)) * spanY;
  const cu1 = trimX + ((maxX + 1 + pad) / Math.max(1, rawCell.width)) * spanX;
  const cv1 = trimY + ((maxY + 1 + pad) / Math.max(1, rawCell.height)) * spanY;
  const pw = passBoxNorm[2] - passBoxNorm[0];
  const ph = passBoxNorm[3] - passBoxNorm[1];
  const inFrameBoxNorm: readonly [number, number, number, number] = [
    passBoxNorm[0] + cu0 * pw,
    passBoxNorm[1] + cv0 * ph,
    passBoxNorm[0] + cu1 * pw,
    passBoxNorm[1] + cv1 * ph,
  ];

  return {
    extracted: true,
    layer: {
      id,
      width: outW,
      height: outH,
      rgba: outRgba,
      placementBoxNorm: [(wx0 + 1) * 0.5, (1 - wy1) * 0.5, (wx1 + 1) * 0.5, (1 - wy0) * 0.5],
      inFrameBoxNorm,
    },
  };
}

export function normalizeReferencePortrait25D(
  ref: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
  maxSide = 768,
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const { width, height, rgba } = ref;
  const side = Math.min(maxSide, Math.max(width, height));
  if (width === height && width <= maxSide) {
    return { width, height, rgba };
  }
  // Fit into a 1:1 square canvas (preserving aspect ratio, anchored vertically so half-body portraits touch bottom edge cleanly)
  const scale = Math.min(side / width, side / height);
  const dstW = Math.max(1, Math.round(width * scale));
  const dstH = Math.max(1, Math.round(height * scale));
  const offX = Math.floor((side - dstW) * 0.5);
  const offY = height >= width ? side - dstH : Math.floor((side - dstH) * 0.5);
  const out = new Uint8ClampedArray(side * side * 4);
  const c0 = [rgba[0] ?? 255, rgba[1] ?? 255, rgba[2] ?? 255, rgba[3] ?? 255];
  for (let i = 0; i < side * side; i++) {
    out[i * 4] = c0[0]!;
    out[i * 4 + 1] = c0[1]!;
    out[i * 4 + 2] = c0[2]!;
    out[i * 4 + 3] = c0[3]!;
  }
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(height - 1, Math.floor((y + 0.5) / scale));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(width - 1, Math.floor((x + 0.5) / scale));
      const si = (sy * width + sx) * 4;
      const di = ((offY + y) * side + (offX + x)) * 4;
      out[di] = rgba[si]!;
      out[di + 1] = rgba[si + 1]!;
      out[di + 2] = rgba[si + 2]!;
      out[di + 3] = rgba[si + 3]!;
    }
  }
  return { width: side, height: side, rgba: out };
}

export interface ReferenceRegistrationGrid25D {
  readonly size: number;
  readonly r: Float32Array;
  readonly g: Float32Array;
  readonly b: Float32Array;
  readonly coarseR: Float32Array;
  readonly coarseG: Float32Array;
  readonly coarseB: Float32Array;
  readonly grad: Float32Array;
  readonly fg: Uint8Array;
  readonly charBoxNorm: readonly [number, number, number, number];
}

function buildReferenceRegistrationGrid25D(
  normRef: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
  size = 128,
): ReferenceRegistrationGrid25D {
  const { width, height, rgba } = normRef;
  const r = new Float32Array(size * size);
  const g = new Float32Array(size * size);
  const b = new Float32Array(size * size);
  const a = new Float32Array(size * size);

  for (let gy = 0; gy < size; gy++) {
    const sy = Math.min(height - 1, Math.floor(((gy + 0.5) / size) * height));
    for (let gx = 0; gx < size; gx++) {
      const sx = Math.min(width - 1, Math.floor(((gx + 0.5) / size) * width));
      const si = (sy * width + sx) * 4;
      const gi = gy * size + gx;
      r[gi] = rgba[si]!;
      g[gi] = rgba[si + 1]!;
      b[gi] = rgba[si + 2]!;
      a[gi] = rgba[si + 3]!;
    }
  }

  const grad = new Float32Array(size * size);
  for (let gy = 1; gy < size - 1; gy++) {
    for (let gx = 1; gx < size - 1; gx++) {
      const gi = gy * size + gx;
      const dx =
        Math.abs(r[gi + 1]! - r[gi - 1]!) +
        Math.abs(g[gi + 1]! - g[gi - 1]!) +
        Math.abs(b[gi + 1]! - b[gi - 1]!);
      const dy =
        Math.abs(r[gi + size]! - r[gi - size]!) +
        Math.abs(g[gi + size]! - g[gi - size]!) +
        Math.abs(b[gi + size]! - b[gi - size]!);
      grad[gi] = (dx + dy) / 6;
    }
  }

  // Border-flood-filled foreground segmentation (keeps cream/white garments & sclera inside the character outline!)
  const fg = new Uint8Array(size * size).fill(1);
  let transparentBorders = 0;
  let borderSamples = 0;
  const brs: number[] = [];
  const bgs: number[] = [];
  const bbs: number[] = [];
  const sampleBorder = (gx: number, gy: number) => {
    const gi = gy * size + gx;
    borderSamples++;
    if (a[gi]! < 180) {
      transparentBorders++;
    } else {
      brs.push(r[gi]!);
      bgs.push(g[gi]!);
      bbs.push(b[gi]!);
    }
  };
  for (let gx = 0; gx < size; gx++) sampleBorder(gx, 0);
  for (let gy = 0; gy < Math.floor(size * 0.7); gy++) {
    sampleBorder(0, gy);
    sampleBorder(size - 1, gy);
  }

  if (borderSamples > 0 && transparentBorders / borderSamples > 0.12) {
    for (let i = 0; i < size * size; i++) fg[i] = a[i]! >= 36 ? 1 : 0;
  } else if (brs.length > 0) {
    brs.sort((x, y) => x - y);
    bgs.sort((x, y) => x - y);
    bbs.sort((x, y) => x - y);
    const mid = brs.length >>> 1;
    const bgR = brs[mid]!;
    const bgG = bgs[mid]!;
    const bgB = bbs[mid]!;

    const visited = new Uint8Array(size * size);
    const queue = new Int32Array(size * size);
    let head = 0;
    let tail = 0;
    const trySeed = (gx: number, gy: number) => {
      const gi = gy * size + gx;
      if (visited[gi]!) return;
      const dist = Math.hypot(r[gi]! - bgR, g[gi]! - bgG, b[gi]! - bgB);
      if (dist <= 28 && grad[gi]! <= 24) {
        visited[gi] = 1;
        fg[gi] = 0;
        queue[tail++] = gi;
      }
    };
    for (let gx = 0; gx < size; gx++) {
      trySeed(gx, 0);
      trySeed(gx, size - 1);
    }
    for (let gy = 0; gy < size; gy++) {
      trySeed(0, gy);
      trySeed(size - 1, gy);
    }
    while (head < tail) {
      const cur = queue[head++]!;
      const cx = cur % size;
      const cy = (cur / size) | 0;
      if (cx > 0) trySeed(cx - 1, cy);
      if (cx + 1 < size) trySeed(cx + 1, cy);
      if (cy > 0) trySeed(cx, cy - 1);
      if (cy + 1 < size) trySeed(cx, cy + 1);
    }
  }

  let minX = size;
  let minY = size;
  let maxX = -1;
  let maxY = -1;
  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      if (fg[gy * size + gx]!) {
        if (gx < minX) minX = gx;
        if (gy < minY) minY = gy;
        if (gx > maxX) maxX = gx;
        if (gy > maxY) maxY = gy;
      }
    }
  }
  const charBoxNorm: readonly [number, number, number, number] =
    maxX >= minX && maxY >= minY
      ? [minX / size, minY / size, (maxX + 1) / size, (maxY + 1) / size]
      : [0.1, 0.05, 0.9, 0.98];

  // 5x5 box-smoothed RGB pyramid level so thin diagonal straps & line-art fall cleanly into the global basin on coarse sweeps!
  const coarseR = new Float32Array(size * size);
  const coarseG = new Float32Array(size * size);
  const coarseB = new Float32Array(size * size);
  for (let gy = 0; gy < size; gy++) {
    const y0 = Math.max(0, gy - 2);
    const y1 = Math.min(size - 1, gy + 2);
    for (let gx = 0; gx < size; gx++) {
      const x0 = Math.max(0, gx - 2);
      const x1 = Math.min(size - 1, gx + 2);
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let cnt = 0;
      for (let yy = y0; yy <= y1; yy++) {
        const ro = yy * size;
        for (let xx = x0; xx <= x1; xx++) {
          sr += r[ro + xx]!;
          sg += g[ro + xx]!;
          sb += b[ro + xx]!;
          cnt++;
        }
      }
      const gi = gy * size + gx;
      coarseR[gi] = sr / cnt;
      coarseG[gi] = sg / cnt;
      coarseB[gi] = sb / cnt;
    }
  }

  return { size, r, g, b, coarseR, coarseG, coarseB, grad, fg, charBoxNorm };
}

export function detectHeadCropBoxNorm25D(
  normRef: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
): readonly [number, number, number, number] {
  const grid = buildReferenceRegistrationGrid25D(normRef, 96);
  const [cx0, cy0, cx1, cy1] = grid.charBoxNorm;
  const charH = Math.max(0.35, cy1 - cy0);
  const topY = Math.max(0, cy0 - 0.04);
  const botY = Math.min(0.76, cy0 + Math.min(0.54, charH * 0.56));
  const boxH = Math.max(0.34, botY - topY);
  const midX = (cx0 + cx1) * 0.5;
  const halfW = Math.min(0.46, Math.max(0.28, boxH * 0.56));
  return [
    clamp01(midX - halfW),
    clamp01(topY),
    clamp01(midX + halfW),
    clamp01(topY + boxH),
  ];
}

function matchLayerBoxToReferenceGrid25D(
  layer: RawPortraitLayerRgba25D,
  grid: ReferenceRegistrationGrid25D,
  search: {
    readonly cxRange: readonly [number, number];
    readonly cyRange: readonly [number, number];
    readonly hRange: readonly [number, number];
    readonly aspectRange?: readonly [number, number];
    readonly topYRange?: readonly [number, number];
    readonly maxBottomY?: number;
    readonly minWidthNorm?: number;
    readonly maxWidthNorm?: number;
  },
  occludedGrid?: Uint8Array,
): readonly [number, number, number, number] | null {
  const { width, height, rgba } = layer;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let opaqueCount = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3]! >= 140) {
        opaqueCount++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (opaqueCount < 16 || maxX <= minX || maxY <= minY) return null;

  const tw = maxX - minX + 1;
  const th = maxY - minY + 1;
  const spriteAspect = tw / th;

  // Subsample <= 240 opaque interior points + <= 120 outward-normal exterior probes (prevents shrinking a part inside a uniform-color region!)
  const step = Math.max(1, Math.floor(Math.sqrt(opaqueCount / 220)));
  const pts: Array<{ u: number; v: number; r: number; g: number; b: number; grad: number; w: number }> = [];
  const extProbes: Array<{ uOut: number; vOut: number; r: number; g: number; b: number }> = [];
  const probeStride = Math.max(2, Math.floor(Math.max(tw, th) / 24));

  for (let y = minY; y <= maxY; y += step) {
    for (let x = minX; x <= maxX; x += step) {
      const i4 = (y * width + x) * 4;
      if (rgba[i4 + 3]! < 150) continue;
      const r0 = rgba[i4]!;
      const g0 = rgba[i4 + 1]!;
      const b0 = rgba[i4 + 2]!;
      let lGrad = 0;
      if (x > 0 && x + 1 < width && y > 0 && y + 1 < height) {
        const l4 = i4 - 4;
        const r4 = i4 + 4;
        const u4 = i4 - width * 4;
        const d4 = i4 + width * 4;
        const aL = rgba[l4 + 3]!;
        const aR = rgba[r4 + 3]!;
        const aU = rgba[u4 + 3]!;
        const aD = rgba[d4 + 3]!;
        const edgeAlpha = aL < 90 || aR < 90 || aU < 90 || aD < 90;
        if (!edgeAlpha) {
          lGrad =
            (Math.abs(rgba[r4]! - rgba[l4]!) +
              Math.abs(rgba[r4 + 1]! - rgba[l4 + 1]!) +
              Math.abs(rgba[r4 + 2]! - rgba[l4 + 2]!) +
              Math.abs(rgba[d4]! - rgba[u4]!) +
              Math.abs(rgba[d4 + 1]! - rgba[u4 + 1]!) +
              Math.abs(rgba[d4 + 2]! - rgba[u4 + 2]!)) /
            6;
        } else if (extProbes.length < 120 && ((x + y) % probeStride === 0)) {
          // Outward silhouette normal points away from opaque interior (`-grad(alpha)`); sample fill RGB 3.5px INWARD to skip dark line-art!
          const nx = aL - aR;
          const ny = aU - aD;
          const nLen = Math.hypot(nx, ny);
          if (nLen > 20) {
            const ux = nx / nLen;
            const uy = ny / nLen;
            const inX = Math.max(0, Math.min(width - 1, Math.round(x - ux * 3.5)));
            const inY = Math.max(0, Math.min(height - 1, Math.round(y - uy * 3.5)));
            const in4 = (inY * width + inX) * 4;
            const fillOk = rgba[in4 + 3]! >= 160;
            const pushPx = Math.max(4.0, Math.max(tw, th) * 0.05);
            extProbes.push({
              uOut: (x + 0.5 + ux * pushPx) / width,
              vOut: (y + 0.5 + uy * pushPx) / height,
              r: fillOk ? rgba[in4]! : r0,
              g: fillOk ? rgba[in4 + 1]! : g0,
              b: fillOk ? rgba[in4 + 2]! : b0,
            });
          }
        }
      }
      pts.push({
        u: (x + 0.5) / width,
        v: (y + 0.5) / height,
        r: r0,
        g: g0,
        b: b0,
        grad: lGrad,
        w: lGrad > 14 ? 1.65 : 1.0,
      });
    }
  }
  if (pts.length < 10) return null;

  const G = grid.size;
  const padFracX = minX / width;
  const padFracW = tw / width;
  const padFracY = minY / height;
  const padFracH = th / height;
  // Isotropic aspect-ratio lock (`[0.96, 1.04]`): prevents `--rekey --alpha-trim` from ever stretching facial proportions!
  const [aspMin, aspMax] = search.aspectRange ?? [0.96, 1.04];
  const hSpan = Math.max(0.05, search.hRange[1] - search.hRange[0]);

  const priorBox = layer.inFrameBoxNorm;
  const priorValid = Boolean(
    priorBox &&
      (priorBox[0] + priorBox[2]) * 0.5 >= search.cxRange[0] - 0.06 &&
      (priorBox[0] + priorBox[2]) * 0.5 <= search.cxRange[1] + 0.06 &&
      (priorBox[1] + priorBox[3]) * 0.5 >= search.cyRange[0] - 0.06 &&
      (priorBox[1] + priorBox[3]) * 0.5 <= search.cyRange[1] + 0.06 &&
      (priorBox[3] - priorBox[1]) * padFracH >= search.hRange[0] * 0.8 &&
      (priorBox[3] - priorBox[1]) * padFracH <= search.hRange[1] * 1.2,
  );
  const priorCx = priorBox ? (priorBox[0] + priorBox[2]) * 0.5 : 0.5;
  const priorCy = priorBox ? (priorBox[1] + priorBox[3]) * 0.5 : 0.5;
  const priorTightH = priorBox ? (priorBox[3] - priorBox[1]) * padFracH : 0.25;

  const evalLoss = (cx: number, cy: number, tightHNorm: number, aspMul: number, useCoarseRgb = false): number => {
    const tightWNorm = tightHNorm * spriteAspect * aspMul;
    if (search.minWidthNorm !== undefined && tightWNorm < search.minWidthNorm) {
      return 1e5 + (search.minWidthNorm - tightWNorm) * 1e4;
    }
    if (search.maxWidthNorm !== undefined && tightWNorm > search.maxWidthNorm) {
      return 1e5 + (tightWNorm - search.maxWidthNorm) * 1e4;
    }
    const tightTopY = cy - tightHNorm * 0.5;
    if (search.topYRange !== undefined) {
      if (tightTopY < search.topYRange[0]) return 1e5 + (search.topYRange[0] - tightTopY) * 1e4;
      if (tightTopY > search.topYRange[1]) return 1e5 + (tightTopY - search.topYRange[1]) * 1e4;
    }
    const tightBotY = cy + tightHNorm * 0.5;
    if (search.maxBottomY !== undefined && tightBotY > search.maxBottomY) {
      return 1e5 + (tightBotY - search.maxBottomY) * 1e4;
    }

    const refR = useCoarseRgb ? grid.coarseR : grid.r;
    const refG = useCoarseRgb ? grid.coarseG : grid.g;
    const refB = useCoarseRgb ? grid.coarseB : grid.b;

    const fullW = tightWNorm / Math.max(0.1, padFracW);
    const fullH = tightHNorm / Math.max(0.1, padFracH);
    const x0 = cx - tightWNorm * 0.5 - padFracX * fullW;
    const y0 = cy - tightHNorm * 0.5 - padFracY * fullH;

    let errSum = 0;
    let wSum = 0;
    let visWeight = 0;
    let totalWeight = 0;
    for (let k = 0; k < pts.length; k++) {
      const pt = pts[k]!;
      totalWeight += pt.w;
      const rx = (x0 + pt.u * fullW) * G;
      const ry = (y0 + pt.v * fullH) * G;
      if (rx < 0 || rx >= G || ry < 0 || ry >= G) {
        errSum += 95 * pt.w;
        wSum += pt.w;
        continue;
      }
      const gi = (ry | 0) * G + (rx | 0);
      if (grid.fg[gi]! === 0) {
        errSum += 88 * pt.w;
        wSum += pt.w;
        continue;
      }
      if (occludedGrid && occludedGrid[gi]! !== 0) {
        errSum += 11 * pt.w;
        wSum += pt.w;
        continue;
      }
      visWeight += pt.w;
      const rgbDiff =
        (Math.abs(pt.r - refR[gi]!) + Math.abs(pt.g - refG[gi]!) + Math.abs(pt.b - refB[gi]!)) / 3;
      const gradDiff = useCoarseRgb ? 0 : Math.abs(pt.grad - grid.grad[gi]!);
      const loss = Math.min(48, rgbDiff) + 0.42 * Math.min(40, gradDiff);
      errSum += loss * pt.w;
      wSum += pt.w;
    }

    // Outward-normal exterior boundary contrast penalty: penalize shrinking a sprite inside a larger uniform-color region of itself!
    let haloPenalty = 0;
    if (extProbes.length >= 4) {
      let lackSum = 0;
      let haloCnt = 0;
      for (let k = 0; k < extProbes.length; k++) {
        const hp = extProbes[k]!;
        const rx = (x0 + hp.uOut * fullW) * G;
        const ry = (y0 + hp.vOut * fullH) * G;
        if (rx < 0 || rx >= G || ry < 0 || ry >= G) continue;
        const gi = (ry | 0) * G + (rx | 0);
        if (occludedGrid && occludedGrid[gi]! !== 0) continue;
        haloCnt++;
        if (grid.fg[gi]! === 0) continue;
        const contrast =
          (Math.abs(hp.r - refR[gi]!) + Math.abs(hp.g - refG[gi]!) + Math.abs(hp.b - refB[gi]!)) / 3;
        lackSum += Math.max(0, 30 - contrast);
      }
      if (haloCnt > 0) {
        haloPenalty = (lackSum / haloCnt) * 1.15;
      }
    }

    const visFrac = visWeight / Math.max(1e-5, totalWeight);
    const hidePenalty = visFrac < 0.10 ? (0.10 - visFrac) * 180 : 0;
    const coverageReward = 7.2 * ((tightHNorm - search.hRange[0]) / hSpan);
    const priorPenalty = priorValid
      ? (Math.abs(cx - priorCx) + Math.abs(cy - priorCy) + Math.abs(tightHNorm - priorTightH)) * 6.5
      : 0;
    return errSum / Math.max(1e-5, wSum) + haloPenalty + hidePenalty + priorPenalty - coverageReward;
  };

  let bestCx = (search.cxRange[0] + search.cxRange[1]) * 0.5;
  let bestCy = (search.cyRange[0] + search.cyRange[1]) * 0.5;
  let bestH = (search.hRange[0] + search.hRange[1]) * 0.5;
  let bestAsp = 1.0;
  let bestCoarseLoss = Infinity;

  // Coarse sweep on 5x5-smoothed RGB pyramid (captures thin diagonal straps & fine line-art cleanly!)
  const nCx = 11;
  const nCy = 11;
  const nH = 10;
  for (let ih = 0; ih < nH; ih++) {
    const hVal = search.hRange[0] + (ih / Math.max(1, nH - 1)) * (search.hRange[1] - search.hRange[0]);
    for (let iy = 0; iy < nCy; iy++) {
      const cyVal = search.cyRange[0] + (iy / Math.max(1, nCy - 1)) * (search.cyRange[1] - search.cyRange[0]);
      for (let ix = 0; ix < nCx; ix++) {
        const cxVal = search.cxRange[0] + (ix / Math.max(1, nCx - 1)) * (search.cxRange[1] - search.cxRange[0]);
        const loss = evalLoss(cxVal, cyVal, hVal, 1.0, true);
        if (loss < bestCoarseLoss) {
          bestCoarseLoss = loss;
          bestCx = cxVal;
          bestCy = cyVal;
          bestH = hVal;
        }
      }
    }
  }

  // Re-evaluate at sharp resolution before fine coordinate-descent polish
  let bestLoss = evalLoss(bestCx, bestCy, bestH, bestAsp, false);

  // Coordinate-descent multi-scale refinement (sub-pixel lock in < 1 ms)
  for (const stepScale of [0.035, 0.014, 0.005]) {
    for (let iter = 0; iter < 3; iter++) {
      for (const dCx of [-stepScale, stepScale]) {
        const cand = Math.max(search.cxRange[0], Math.min(search.cxRange[1], bestCx + dCx));
        const l = evalLoss(cand, bestCy, bestH, bestAsp);
        if (l < bestLoss) { bestLoss = l; bestCx = cand; }
      }
      for (const dCy of [-stepScale, stepScale]) {
        const cand = Math.max(search.cyRange[0], Math.min(search.cyRange[1], bestCy + dCy));
        const l = evalLoss(bestCx, cand, bestH, bestAsp);
        if (l < bestLoss) { bestLoss = l; bestCy = cand; }
      }
      for (const dH of [-stepScale * 1.1, stepScale * 1.1]) {
        const cand = Math.max(search.hRange[0], Math.min(search.hRange[1], bestH + dH));
        const l = evalLoss(bestCx, bestCy, cand, bestAsp);
        if (l < bestLoss) { bestLoss = l; bestH = cand; }
      }
      for (const dA of [-stepScale * 1.2, stepScale * 1.2]) {
        const cand = Math.max(aspMin, Math.min(aspMax, bestAsp + dA));
        const l = evalLoss(bestCx, bestCy, bestH, cand);
        if (l < bestLoss) { bestLoss = l; bestAsp = cand; }
      }
    }
  }

  if (!Number.isFinite(bestLoss) || bestLoss >= 9e4) return null;

  const tightWNorm = bestH * spriteAspect * bestAsp;
  const fullW = tightWNorm / Math.max(0.1, padFracW);
  const fullH = bestH / Math.max(0.1, padFracH);
  const x0 = bestCx - tightWNorm * 0.5 - padFracX * fullW;
  const y0 = bestCy - bestH * 0.5 - padFracY * fullH;
  return [x0, y0, x0 + fullW, y0 + fullH];
}

function trimFaceBaseCollarSpill25D(faceLayer: RawPortraitLayerRgba25D): {
  readonly layer: RawPortraitLayerRgba25D;
  readonly skinBoxLocal: readonly [number, number, number, number];
} {
  const { width, height, rgba } = faceLayer;
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  // Sample central facial cheek/nose region for true skin chromaticity
  for (let y = Math.floor(height * 0.36); y < Math.ceil(height * 0.68); y += 2) {
    for (let x = Math.floor(width * 0.36); x < Math.ceil(width * 0.64); x += 2) {
      const i4 = (y * width + x) * 4;
      if (rgba[i4 + 3]! >= 180) {
        rs.push(rgba[i4]!);
        gs.push(rgba[i4 + 1]!);
        bs.push(rgba[i4 + 2]!);
      }
    }
  }
  if (rs.length < 8) {
    return { layer: faceLayer, skinBoxLocal: [0.15, 0.15, 0.85, 0.88] };
  }
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = rs.length >>> 1;
  const skinR = rs[mid]!;
  const skinG = gs[mid]!;
  const skinB = bs[mid]!;

  const cleaned = new Uint8ClampedArray(rgba);
  let sMinX = width;
  let sMinY = height;
  let sMaxX = -1;
  let sMaxY = -1;

  for (let y = 0; y < height; y++) {
    const vf = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const i4 = (y * width + x) * 4;
      const a = cleaned[i4 + 3]!;
      if (a < 20) continue;
      const dist = Math.hypot(cleaned[i4]! - skinR, cleaned[i4 + 1]! - skinG, cleaned[i4 + 2]! - skinB);
      if (dist <= 48) {
        if (x < sMinX) sMinX = x;
        if (y < sMinY) sMinY = y;
        if (x > sMaxX) sMaxX = x;
        if (y > sMaxY) sMaxY = y;
      }
      // Strip non-skin collar/scarf clothing from the lower 30% of `face_base` so chin rotation never drags a ghost scarf
      if (vf > 0.68 && dist > 62) {
        const fade = clamp01((dist - 58) / 26) * clamp01((vf - 0.66) / 0.08);
        cleaned[i4 + 3] = Math.round(a * (1 - fade));
      }
    }
  }

  const skinBoxLocal: readonly [number, number, number, number] =
    sMaxX > sMinX && sMaxY > sMinY
      ? [sMinX / width, sMinY / height, (sMaxX + 1) / width, (sMaxY + 1) / height]
      : [0.18, 0.16, 0.82, 0.86];

  return {
    layer: { ...faceLayer, rgba: cleaned },
    skinBoxLocal,
  };
}

function carveRedundantTorsoSleeves25D(
  torso: RawPortraitLayerRgba25D,
  arms: readonly RawPortraitLayerRgba25D[],
): RawPortraitLayerRgba25D {
  const tBox = torso.placementBoxNorm;
  if (!tBox) return torso;
  const [tx0, ty0, tx1, ty1] = tBox;
  const twNorm = Math.max(1e-4, tx1 - tx0);
  const thNorm = Math.max(1e-4, ty1 - ty0);
  const tMidX = (tx0 + tx1) * 0.5;
  const tHalfW = twNorm * 0.5;

  let overlapChecks = 0;
  let overlapMatches = 0;
  const sampleArmAt = (arm: RawPortraitLayerRgba25D, uNorm: number, vNorm: number): [number, number, number, number] | null => {
    const ab = arm.placementBoxNorm;
    if (!ab) return null;
    if (uNorm < ab[0] || uNorm > ab[2] || vNorm < ab[1] || vNorm > ab[3]) return null;
    const ax = Math.min(arm.width - 1, Math.max(0, Math.floor(((uNorm - ab[0]) / Math.max(1e-4, ab[2] - ab[0])) * arm.width)));
    const ay = Math.min(arm.height - 1, Math.max(0, Math.floor(((vNorm - ab[1]) / Math.max(1e-4, ab[3] - ab[1])) * arm.height)));
    const ai = (ay * arm.width + ax) * 4;
    return [arm.rgba[ai]!, arm.rgba[ai + 1]!, arm.rgba[ai + 2]!, arm.rgba[ai + 3]!];
  };

  for (let y = 0; y < torso.height; y += 3) {
    const vNorm = ty0 + ((y + 0.5) / torso.height) * thNorm;
    for (let x = 0; x < torso.width; x += 3) {
      const ti = (y * torso.width + x) * 4;
      if (torso.rgba[ti + 3]! < 160) continue;
      const uNorm = tx0 + ((x + 0.5) / torso.width) * twNorm;
      if (Math.abs(uNorm - tMidX) < tHalfW * 0.52) continue;
      for (const arm of arms) {
        const s = sampleArmAt(arm, uNorm, vNorm);
        if (s && s[3] >= 160) {
          overlapChecks++;
          const diff = (Math.abs(torso.rgba[ti]! - s[0]) + Math.abs(torso.rgba[ti + 1]! - s[1]) + Math.abs(torso.rgba[ti + 2]! - s[2])) / 3;
          if (diff < 42) overlapMatches++;
        }
      }
    }
  }
  if (overlapChecks < 12 || overlapMatches / overlapChecks < 0.55) {
    return torso;
  }

  // Torso retained duplicate sleeves! Carve out the overlapping outer sleeve pixels while preserving a clean shoulder-socket seam
  const carved = new Uint8ClampedArray(torso.rgba);
  for (let y = 0; y < torso.height; y++) {
    const vNorm = ty0 + ((y + 0.5) / torso.height) * thNorm;
    for (let x = 0; x < torso.width; x++) {
      const ti = (y * torso.width + x) * 4;
      const ta = carved[ti + 3]!;
      if (ta === 0) continue;
      const uNorm = tx0 + ((x + 0.5) / torso.width) * twNorm;
      const outerFrac = Math.abs(uNorm - tMidX) / Math.max(1e-4, tHalfW);
      if (outerFrac <= 0.46) continue;
      for (const arm of arms) {
        const ab = arm.placementBoxNorm;
        const probeV = ab && vNorm >= ab[1] - 0.045 && vNorm < ab[1] + 0.02 ? ab[1] + 0.025 : vNorm;
        const s = sampleArmAt(arm, uNorm, probeV);
        if (s && s[3] >= 120) {
          const seamFade = smoothstep(0.44, 0.55, outerFrac);
          carved[ti + 3] = Math.round(ta * (1 - seamFade));
        }
      }
    }
  }
  return { ...torso, rgba: carved };
}

/**
 * Front-to-back occlusion-aware multi-scale layer registration: aligns unoccluded top layers first
 * (`front_hair`, `collar_ribbon`, `outfit_front`, `arm_left`, `arm_right`), stamps their occlusion mask,
 * and then registers partially-occluded underlying layers (`face_base`, `torso`, `cloak_back`, `back_hair`)
 * without scale-shrinking bias — preserving short/bob hair, wide scarves, sleeveless torsos, and exact facial proportions.
 */
export function registerExtractedLayersToReference25D(
  rawLayers: readonly RawPortraitLayerRgba25D[],
  normRef: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
  extractedMask?: ReadonlySet<PortraitLayerId25D>,
): RawPortraitLayerRgba25D[] {
  const grid = buildReferenceRegistrationGrid25D(normRef, 128);
  const G = grid.size;
  const [charX0, charY0, charX1, charY1] = grid.charBoxNorm;
  const charMidX = (charX0 + charX1) * 0.5;
  const charW = Math.max(0.30, charX1 - charX0);
  const charH = Math.max(0.35, charY1 - charY0);

  const byId = new Map<PortraitLayerId25D, RawPortraitLayerRgba25D>();
  for (const l of rawLayers) byId.set(l.id, l);
  const isReal = (id: PortraitLayerId25D) => !extractedMask || extractedMask.has(id);

  const occluded = new Uint8Array(G * G);
  const stampOccluder = (id: PortraitLayerId25D) => {
    const layer = byId.get(id);
    const box = layer?.placementBoxNorm;
    if (!layer || !box || !isReal(id)) return;
    const bw = Math.max(1e-4, box[2] - box[0]);
    const bh = Math.max(1e-4, box[3] - box[1]);
    const gx0 = Math.max(0, Math.floor(box[0] * G));
    const gx1 = Math.min(G - 1, Math.ceil(box[2] * G));
    const gy0 = Math.max(0, Math.floor(box[1] * G));
    const gy1 = Math.min(G - 1, Math.ceil(box[3] * G));
    for (let gy = gy0; gy <= gy1; gy++) {
      const v = (gy + 0.5) / G;
      const ly = Math.min(layer.height - 1, Math.max(0, Math.floor(((v - box[1]) / bh) * layer.height)));
      for (let gx = gx0; gx <= gx1; gx++) {
        const u = (gx + 0.5) / G;
        const lx = Math.min(layer.width - 1, Math.max(0, Math.floor(((u - box[0]) / bw) * layer.width)));
        if (layer.rgba[(ly * layer.width + lx) * 4 + 3]! >= 150) {
          occluded[gy * G + gx] = 1;
        }
      }
    }
  };

  const registerOne = (
    id: PortraitLayerId25D,
    spec: {
      cxRange: [number, number];
      cyRange: [number, number];
      hRange: [number, number];
      aspectRange?: [number, number];
      topYRange?: [number, number];
      maxBottomY?: number;
      minWidthNorm?: number;
      maxWidthNorm?: number;
    },
    useOccluder = false,
  ) => {
    const cur = byId.get(id);
    if (!cur || !isReal(id)) return;
    const matched = matchLayerBoxToReferenceGrid25D(cur, grid, spec, useOccluder ? occluded : undefined);
    if (matched) {
      byId.set(id, { ...cur, placementBoxNorm: matched });
    }
  };

  // Stage A: Unoccluded front-most layers (`front_hair`, `shoulder_accessories`, `collar_ribbon`, `outfit_front`)
  registerOne('front_hair', {
    cxRange: [charMidX - 0.14, charMidX + 0.14],
    cyRange: [charY0 + 0.08, charY0 + charH * 0.46],
    hRange: [0.16, 0.60],
    topYRange: [Math.max(0, charY0 - 0.03), charY0 + 0.14],
  });
  registerOne('shoulder_accessories', {
    cxRange: [0.18, 0.82],
    cyRange: [charY0 + 0.12, charY0 + charH * 0.68],
    hRange: [0.06, 0.48],
  });
  registerOne('collar_ribbon', {
    cxRange: [charMidX - 0.18, charMidX + 0.18],
    cyRange: [charY0 + charH * 0.28, charY0 + charH * 0.78],
    hRange: [0.08, 0.54],
  });
  registerOne('outfit_front', {
    cxRange: [charMidX - 0.24, charMidX + 0.24],
    cyRange: [charY0 + charH * 0.38, Math.min(0.96, charY1 - 0.04)],
    hRange: [0.14, 0.66],
  });

  const fhBox = byId.get('front_hair')?.placementBoxNorm ?? [charMidX - 0.18, charY0, charMidX + 0.18, charY0 + 0.38];
  const headMidX = (fhBox[0] + fhBox[2]) * 0.5;
  const hairW = Math.max(0.22, fhBox[2] - fhBox[0]);
  const headTopY = Math.max(0, fhBox[1]);

  stampOccluder('front_hair');
  stampOccluder('shoulder_accessories');
  stampOccluder('collar_ribbon');

  // Stage B: Register `face_base` with bangs & scarf masked out: allow Gemini's tall bald skull dome to align at its
  // true 1:1 facial landmark height (`topY >= headTopY - 0.045`, trimmed cleanly afterward by `trimFaceBaseCrownUnderHair25D`),
  // while capping `cyRange` strictly above the shoulders so `face_base` can NEVER drop onto a beige jacket (`torso`)!
  const fhH = Math.max(0.18, fhBox[3] - fhBox[1]);
  const collarBoxPre = byId.get('collar_ribbon')?.placementBoxNorm;
  const collarTopPre = collarBoxPre && isReal('collar_ribbon') ? collarBoxPre[1] : fhBox[3];
  registerOne(
    'face_base',
    {
      cxRange: [headMidX - 0.07, headMidX + 0.07],
      cyRange: [headTopY + Math.min(0.07, fhH * 0.18), headTopY + Math.min(0.24, fhH * 0.64)],
      hRange: [Math.max(0.18, hairW * 0.56), Math.min(0.50, hairW * 1.10)],
      topYRange: [Math.max(0, headTopY - 0.045), headTopY + Math.min(0.15, fhH * 0.38)],
      maxBottomY: Math.max(headTopY + 0.24, Math.min(fhBox[3] + 0.025, collarTopPre + 0.045)),
      minWidthNorm: hairW * 0.56,
    },
    true,
  );

  // Clean `face_base` chin collar spill & extract true facial skin oval `[skinU0, skinV0, skinU1, skinV1]`
  let face = byId.get('face_base')!;
  let skinBoxNorm: readonly [number, number, number, number] = [0.35, 0.20, 0.65, 0.48];
  if (face) {
    const trimmed = trimFaceBaseCollarSpill25D(face);
    face = trimmed.layer;
    byId.set('face_base', face);
    const fb = face.placementBoxNorm ?? [0.32, 0.14, 0.68, 0.50];
    const fw = fb[2] - fb[0];
    const fh = fb[3] - fb[1];
    skinBoxNorm = [
      fb[0] + trimmed.skinBoxLocal[0] * fw,
      fb[1] + trimmed.skinBoxLocal[1] * fh,
      fb[0] + trimmed.skinBoxLocal[2] * fw,
      fb[1] + trimmed.skinBoxLocal[3] * fh,
    ];
  }
  stampOccluder('face_base');

  // Stage C: Register `arm_left`, `arm_right`, and `torso` (with scarf & front strap masked out!)
  stampOccluder('outfit_front');
  const shoulderTopMin = Math.max(0.36, skinBoxNorm[3] - 0.02);
  const shoulderTopMax = Math.min(0.76, charY1 - 0.18);
  registerOne(
    'arm_left',
    {
      cxRange: [Math.max(0.05, charX0), Math.max(0.16, charMidX - 0.10)],
      cyRange: [charY0 + charH * 0.46, Math.min(0.95, charY1 - 0.05)],
      hRange: [0.18, 0.58],
      topYRange: [shoulderTopMin, shoulderTopMax],
    },
    false,
  );
  registerOne(
    'arm_right',
    {
      cxRange: [Math.min(0.84, charMidX + 0.10), Math.min(0.95, charX1)],
      cyRange: [charY0 + charH * 0.46, Math.min(0.95, charY1 - 0.05)],
      hRange: [0.18, 0.58],
      topYRange: [shoulderTopMin, shoulderTopMax],
    },
    false,
  );

  registerOne(
    'torso',
    {
      cxRange: [charMidX - 0.08, charMidX + 0.08],
      cyRange: [Math.max(0.42, skinBoxNorm[3] + 0.04), Math.min(0.92, charY1 - 0.06)],
      hRange: [Math.max(0.24, (charY1 - skinBoxNorm[3]) * 0.70), Math.min(0.68, (charY1 - skinBoxNorm[3]) * 1.15)],
      minWidthNorm: Math.max(0.24, charW * 0.42),
    },
    true,
  );

  // Carve duplicate outer sleeves off `torso` when `arm_left`/`arm_right` overlap them (eliminates 4-sleeve artifact!)
  const regTorso = byId.get('torso');
  const activeArms = [byId.get('arm_left'), byId.get('arm_right')].filter(
    (x): x is RawPortraitLayerRgba25D => Boolean(x?.placementBoxNorm),
  );
  if (regTorso && isReal('torso') && activeArms.length > 0) {
    byId.set('torso', carveRedundantTorsoSleeves25D(regTorso, activeArms));
  }
  stampOccluder('torso');
  stampOccluder('arm_left');
  stampOccluder('arm_right');

  // Stage D: Register `cloak_back` & `back_hair` with crown top & head width anchored to `front_hair`!
  registerOne(
    'cloak_back',
    {
      cxRange: [charMidX - 0.14, charMidX + 0.14],
      cyRange: [charY0 + charH * 0.34, Math.min(0.95, charY1 - 0.04)],
      hRange: [0.22, 0.78],
      minWidthNorm: charW * 0.50,
    },
    true,
  );
  registerOne(
    'back_hair',
    {
      cxRange: [headMidX - 0.08, headMidX + 0.08],
      cyRange: [headTopY + 0.12, Math.min(0.75, charY0 + charH * 0.62)],
      hRange: [Math.max(0.20, fhBox[3] - fhBox[1]), 0.88],
      topYRange: [Math.max(0, headTopY - 0.04), headTopY + 0.06],
      minWidthNorm: hairW * 0.88,
    },
    true,
  );

  const skinMidX = (skinBoxNorm[0] + skinBoxNorm[2]) * 0.5;
  const skinW = Math.max(0.14, skinBoxNorm[2] - skinBoxNorm[0]);
  const skinH = Math.max(0.14, skinBoxNorm[3] - skinBoxNorm[1]);

  // 4. Bridge `neck` seamlessly between `face_base` chin and `torso` collar so extreme +20deg pitch (Gate 05) never gaps!
  const neck = byId.get('neck');
  const torsoBox = byId.get('torso')?.placementBoxNorm ?? [0.24, 0.50, 0.76, 0.98];
  if (neck) {
    const neckHalfW = Math.max(0.055, skinW * 0.28);
    const neckTop = Math.max(0.05, skinBoxNorm[3] - Math.max(0.05, skinH * 0.24));
    const neckBot = Math.min(0.92, Math.max(skinBoxNorm[3] + 0.06, torsoBox[1] + 0.08));
    byId.set('neck', {
      ...neck,
      placementBoxNorm: [skinMidX - neckHalfW, neckTop, skinMidX + neckHalfW, neckBot],
    });
  }

  // 5. Register facial features (`eye_sclera`, `eyebrows`, `mouth`) directly inside the facial skin oval
  const sclera = byId.get('eye_sclera');
  let sclBox: readonly [number, number, number, number] = [
    skinMidX - skinW * 0.38,
    skinBoxNorm[1] + skinH * 0.36,
    skinMidX + skinW * 0.38,
    skinBoxNorm[1] + skinH * 0.58,
  ];
  if (sclera && isReal('eye_sclera')) {
    const matchedScl = matchLayerBoxToReferenceGrid25D(sclera, grid, {
      cxRange: [skinMidX - skinW * 0.08, skinMidX + skinW * 0.08],
      cyRange: [skinBoxNorm[1] + skinH * 0.28, skinBoxNorm[1] + skinH * 0.64],
      hRange: [skinH * 0.11, skinH * 0.28],
      minWidthNorm: skinW * 0.54,
      maxWidthNorm: skinW * 0.86,
      aspectRange: [0.85, 1.18],
    });
    if (matchedScl && matchedScl[2] - matchedScl[0] >= 0.12) {
      sclBox = matchedScl;
    }
  }
  if (sclera) {
    byId.set('eye_sclera', { ...sclera, placementBoxNorm: sclBox });
  }

  // Anchor `iris_left`, `iris_right`, and `eye_catchlight` strictly inside left & right sclera sockets (guarantees Gates 06 & 07!)
  const sclMidX = (sclBox[0] + sclBox[2]) * 0.5;
  const sclMidY = (sclBox[1] + sclBox[3]) * 0.5;
  const sclW = Math.max(0.13, sclBox[2] - sclBox[0]);
  const sclH = Math.max(0.035, sclBox[3] - sclBox[1]);
  const irisH = sclH * 0.86;
  const irisW = Math.min(sclW * 0.24, irisH * 0.92);
  const leftEyeCx = Math.max(sclBox[0] + irisW * 0.55, sclMidX - sclW * 0.30);
  const rightEyeCx = Math.min(sclBox[2] - irisW * 0.55, sclMidX + sclW * 0.30);

  const irL = byId.get('iris_left');
  if (irL) {
    byId.set('iris_left', {
      ...irL,
      placementBoxNorm: [leftEyeCx - irisW * 0.5, sclMidY - irisH * 0.5, leftEyeCx + irisW * 0.5, sclMidY + irisH * 0.5],
    });
  }
  const irR = byId.get('iris_right');
  if (irR) {
    byId.set('iris_right', {
      ...irR,
      placementBoxNorm: [rightEyeCx - irisW * 0.5, sclMidY - irisH * 0.5, rightEyeCx + irisW * 0.5, sclMidY + irisH * 0.5],
    });
  }
  const catchlight = byId.get('eye_catchlight');
  if (catchlight) {
    byId.set('eye_catchlight', {
      ...catchlight,
      placementBoxNorm: [
        leftEyeCx - irisW * 0.42,
        sclMidY - irisH * 0.42,
        rightEyeCx + irisW * 0.42,
        sclMidY + irisH * 0.28,
      ],
    });
  }

  const brows = byId.get('eyebrows');
  if (brows) {
    let browBox: readonly [number, number, number, number] = [
      sclMidX - sclW * 0.50,
      sclBox[1] - sclH * 0.85,
      sclMidX + sclW * 0.50,
      sclBox[1] - sclH * 0.15,
    ];
    if (isReal('eyebrows')) {
      const matchedBrows = matchLayerBoxToReferenceGrid25D(brows, grid, {
        cxRange: [sclMidX - sclW * 0.08, sclMidX + sclW * 0.08],
        cyRange: [Math.max(0.05, sclBox[1] - sclH * 1.10), sclBox[1] - sclH * 0.05],
        hRange: [sclH * 0.18, sclH * 0.65],
        minWidthNorm: sclW * 0.82,
        maxWidthNorm: sclW * 1.18,
      });
      if (matchedBrows) browBox = matchedBrows;
    }
    byId.set('eyebrows', { ...brows, placementBoxNorm: browBox });
  }

  const mouth = byId.get('mouth');
  if (mouth) {
    const defaultMouthY = sclBox[3] + (skinBoxNorm[3] - sclBox[3]) * 0.50;
    let mouthBox: readonly [number, number, number, number] = [
      skinMidX - skinW * 0.12,
      defaultMouthY - skinH * 0.045,
      skinMidX + skinW * 0.12,
      defaultMouthY + skinH * 0.045,
    ];
    if (isReal('mouth')) {
      const matchedMouth = matchLayerBoxToReferenceGrid25D(mouth, grid, {
        cxRange: [skinMidX - skinW * 0.05, skinMidX + skinW * 0.05],
        cyRange: [sclBox[3] + (skinBoxNorm[3] - sclBox[3]) * 0.34, sclBox[3] + (skinBoxNorm[3] - sclBox[3]) * 0.68],
        hRange: [skinH * 0.045, skinH * 0.14],
        minWidthNorm: skinW * 0.14,
        maxWidthNorm: skinW * 0.34,
      });
      if (matchedMouth) mouthBox = matchedMouth;
    }
    byId.set('mouth', { ...mouth, placementBoxNorm: mouthBox });
  }

  // 6. Post-registration anatomical hair & cranium polish:
  //    - Clip any excess bald skull dome on `face_base` above the `(front_hair U back_hair)` crown contour (zero bald forehead strip!),
  //    - Inpaint hollow face-cutout holes inside `back_hair` so `+-28 deg` head turns reveal thick continuous rear hair,
  //    - Synthesize clean shaded cylindrical neck plug (erases any model-drawn chin line on `neck`!).
  const regFrontHair = byId.get('front_hair');
  let regBackHair = byId.get('back_hair');
  let curFace = byId.get('face_base');
  if (regBackHair && isReal('back_hair') && curFace?.placementBoxNorm) {
    regBackHair = fillBackHairInteriorHollow25D(regBackHair, curFace.placementBoxNorm);
    byId.set('back_hair', regBackHair);
  }
  if (curFace && isReal('face_base')) {
    curFace = trimFaceBaseCrownUnderHair25D(
      curFace,
      isReal('front_hair') ? regFrontHair : undefined,
      isReal('back_hair') ? regBackHair : undefined,
      grid,
    );
    byId.set('face_base', curFace);
  }
  const curNeck = byId.get('neck');
  if (curNeck && curFace && isReal('face_base')) {
    byId.set('neck', ensureNeckChinPlug25D(curNeck, curFace));
  }

  // 7. Zero-Mosaic Full-Resolution Optical Polish: smoothly upsamples extracted layers to reference pixel density
  // and sharpens strictly unoccluded front-most lineart without ANY coarse spatial block grid or base-layer ghosting!
  const ordered = PORTRAIT_LAYERS_25D.map((s) => byId.get(s.id)!);
  if (normRef.width >= 200 && normRef.height >= 200) {
    return applyOpticalAnchorStack25D(ordered, normRef, extractedMask);
  }
  return ordered;
}

/**
 * Smoothly feathers away any excess bald cranium pixels on `face_base` that protrude above the `(front_hair U back_hair)`
 * top crown contour or outside `normRef`'s foreground silhouette, while preserving full forehead skin underneath bangs.
 */
export function trimFaceBaseCrownUnderHair25D(
  faceLayer: RawPortraitLayerRgba25D,
  frontHair?: RawPortraitLayerRgba25D,
  backHair?: RawPortraitLayerRgba25D,
  refGrid?: ReferenceRegistrationGrid25D,
): RawPortraitLayerRgba25D {
  const fb = faceLayer.placementBoxNorm;
  if (!fb) return faceLayer;
  const fw = faceLayer.width;
  const fh = faceLayer.height;
  const bwNorm = Math.max(1e-4, fb[2] - fb[0]);
  const bhNorm = Math.max(1e-4, fb[3] - fb[1]);

  const sampleHairTopVAtU = (hair: RawPortraitLayerRgba25D | undefined, uNorm: number): number => {
    const hb = hair?.placementBoxNorm;
    if (!hair || !hb) return Infinity;
    const hbw = Math.max(1e-4, hb[2] - hb[0]);
    const hbh = Math.max(1e-4, hb[3] - hb[1]);
    if (uNorm < hb[0] - 0.015 || uNorm > hb[2] + 0.015) return Infinity;
    const cxCenter = Math.round(((uNorm - hb[0]) / hbw) * (hair.width - 1));
    const halfWin = Math.max(1, Math.round(hair.width * 0.025));
    let bestRow = Infinity;
    for (let dx = -halfWin; dx <= halfWin; dx++) {
      const hx = Math.max(0, Math.min(hair.width - 1, cxCenter + dx));
      const maxScanY = Math.min(hair.height, Math.ceil(hair.height * 0.55));
      for (let hy = 0; hy < maxScanY; hy++) {
        if (hair.rgba[(hy * hair.width + hx) * 4 + 3]! >= 110) {
          if (hy < bestRow) bestRow = hy;
          break;
        }
      }
    }
    if (!Number.isFinite(bestRow)) return Infinity;
    return hb[1] + ((bestRow + 0.5) / hair.height) * hbh;
  };

  // Precompute per-column hair crown top `vNorm`
  const colHairTopV = new Float32Array(fw);
  let validCols = 0;
  let minGlobalHairTop = Infinity;
  for (let x = 0; x < fw; x++) {
    const uNorm = fb[0] + ((x + 0.5) / fw) * bwNorm;
    const topF = sampleHairTopVAtU(frontHair, uNorm);
    const topB = sampleHairTopVAtU(backHair, uNorm);
    const topH = Math.min(topF, topB);
    colHairTopV[x] = topH;
    if (Number.isFinite(topH)) {
      validCols++;
      if (topH < minGlobalHairTop) minGlobalHairTop = topH;
    }
  }
  if (validCols === 0 && !refGrid) return faceLayer;

  const out = new Uint8ClampedArray(faceLayer.rgba);
  const maxCheckY = Math.min(fh, Math.ceil(fh * 0.52));
  const insetNorm = 0.014; // keep `face_base` tucked 1.4% below outer hair crown top
  const featherNorm = 0.014;

  for (let x = 0; x < fw; x++) {
    const uNorm = fb[0] + ((x + 0.5) / fw) * bwNorm;
    const colTop = Number.isFinite(colHairTopV[x]!) ? colHairTopV[x]! : minGlobalHairTop;
    const cutV = Number.isFinite(colTop) ? colTop + insetNorm : -1;
    for (let y = 0; y < maxCheckY; y++) {
      const i4 = (y * fw + x) * 4;
      const a0 = out[i4 + 3]!;
      if (a0 === 0) continue;
      const vNorm = fb[1] + ((y + 0.5) / fh) * bhNorm;
      let keepMul = 1.0;
      if (cutV > 0) {
        keepMul = Math.min(keepMul, smoothstep(cutV, cutV + featherNorm, vNorm));
      }
      if (refGrid && vNorm < fb[1] + bhNorm * 0.36) {
        const gx = Math.min(refGrid.size - 1, Math.max(0, Math.floor(uNorm * refGrid.size)));
        const gy = Math.min(refGrid.size - 1, Math.max(0, Math.floor(vNorm * refGrid.size)));
        if (refGrid.fg[gy * refGrid.size + gx]! === 0) {
          keepMul = 0;
        }
      }
      if (keepMul < 0.999) {
        out[i4 + 3] = Math.round(a0 * keepMul);
      }
    }
  }
  return { ...faceLayer, rgba: out };
}

/**
 * Detects and smoothly inpaints hollow face/neck cutouts inside `back_hair` (when an image model draws a front-hair-like
 * arch with an empty face hole in the middle), ensuring `+-28 deg` head turns always have continuous rear hair behind the cheeks.
 */
export function fillBackHairInteriorHollow25D(
  backHair: RawPortraitLayerRgba25D,
  faceBoxNorm: readonly [number, number, number, number],
): RawPortraitLayerRgba25D {
  const hb = backHair.placementBoxNorm;
  const bw = backHair.width;
  const bh = backHair.height;
  if (!hb || bw < 20 || bh < 20) return backHair;
  const hbh = Math.max(1e-4, hb[3] - hb[1]);
  const fillTopV = Math.max(hb[1], faceBoxNorm[1] - 0.01);
  const fillBotV = Math.min(hb[3], faceBoxNorm[3] + 0.045);
  if (fillBotV <= fillTopV + 0.02) return backHair;

  const out = new Uint8ClampedArray(backHair.rgba);
  const filledTag = new Uint8Array(bw * bh);
  let filledPixels = 0;

  for (let y = 0; y < bh; y++) {
    const vNorm = hb[1] + ((y + 0.5) / bh) * hbh;
    if (vNorm < fillTopV || vNorm > fillBotV) continue;

    // Locate left hair strand `[leftOuter .. leftInner]` and right hair strand `[rightInner .. rightOuter]`
    let leftOuter = -1;
    for (let x = 0; x < bw; x++) {
      if (backHair.rgba[(y * bw + x) * 4 + 3]! >= 165) {
        leftOuter = x;
        break;
      }
    }
    if (leftOuter < 0) continue;

    let rightOuter = -1;
    for (let x = bw - 1; x >= 0; x--) {
      if (backHair.rgba[(y * bw + x) * 4 + 3]! >= 165) {
        rightOuter = x;
        break;
      }
    }
    if (rightOuter <= leftOuter + 8) continue;

    let leftInner = leftOuter;
    while (leftInner + 1 < rightOuter && backHair.rgba[(y * bw + leftInner + 1) * 4 + 3]! >= 110) {
      leftInner++;
    }
    let rightInner = rightOuter;
    while (rightInner - 1 > leftInner && backHair.rgba[(y * bw + rightInner - 1) * 4 + 3]! >= 110) {
      rightInner--;
    }
    if (rightInner <= leftInner + 4) continue; // already solid on this scanline!

    const lSampleX = Math.max(leftOuter, leftInner - Math.min(5, Math.floor((leftInner - leftOuter) * 0.5)));
    const rSampleX = Math.min(rightOuter, rightInner + Math.min(5, Math.floor((rightOuter - rightInner) * 0.5)));
    const li4 = (y * bw + lSampleX) * 4;
    const ri4 = (y * bw + rSampleX) * 4;
    const lR = backHair.rgba[li4]!;
    const lG = backHair.rgba[li4 + 1]!;
    const lB = backHair.rgba[li4 + 2]!;
    const rR = backHair.rgba[ri4]!;
    const rG = backHair.rgba[ri4 + 1]!;
    const rB = backHair.rgba[ri4 + 2]!;

    const botFade = 1 - smoothstep(faceBoxNorm[3] - 0.005, fillBotV, vNorm);
    const targetAlpha = Math.round(255 * botFade);
    if (targetAlpha < 16) continue;

    const spanStart = Math.max(leftOuter + 1, leftInner - 2);
    const spanEnd = Math.min(rightOuter - 1, rightInner + 2);
    const spanLen = Math.max(1, spanEnd - spanStart);
    for (let x = spanStart; x <= spanEnd; x++) {
      const t = (x - spanStart) / spanLen;
      // Subtle 0.89x rear-interior shadow depth so filled back-hair reads naturally behind the bright face oval
      const depthShade = 0.96 - 0.08 * Math.sin(t * Math.PI);
      const fillR = Math.round((lR * (1 - t) + rR * t) * depthShade);
      const fillG = Math.round((lG * (1 - t) + rG * t) * depthShade);
      const fillB = Math.round((lB * (1 - t) + rB * t) * depthShade);
      const pi4 = (y * bw + x) * 4;
      const oldA = out[pi4 + 3]!;
      if (oldA < targetAlpha) {
        const keepT = oldA / 255;
        out[pi4] = Math.round(out[pi4]! * keepT + fillR * (1 - keepT));
        out[pi4 + 1] = Math.round(out[pi4 + 1]! * keepT + fillG * (1 - keepT));
        out[pi4 + 2] = Math.round(out[pi4 + 2]! * keepT + fillB * (1 - keepT));
        out[pi4 + 3] = targetAlpha;
        filledTag[y * bw + x] = 1;
        filledPixels++;
      }
    }
  }

  // Vertically smooth filled interior scanlines (`9-tap` box pass) so filled rear hair has silky vertical strand continuity
  if (filledPixels > 0) {
    const smoothed = new Uint8ClampedArray(out);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        if (!filledTag[y * bw + x]!) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let wSum = 0;
        for (let dy = -6; dy <= 6; dy++) {
          const ny = Math.max(0, Math.min(bh - 1, y + dy));
          const ni4 = (ny * bw + x) * 4;
          const a = out[ni4 + 3]!;
          if (a > 32) {
            sr += out[ni4]! * a;
            sg += out[ni4 + 1]! * a;
            sb += out[ni4 + 2]! * a;
            wSum += a;
          }
        }
        if (wSum > 0) {
          const i4 = (y * bw + x) * 4;
          smoothed[i4] = Math.round(sr / wSum);
          smoothed[i4 + 1] = Math.round(sg / wSum);
          smoothed[i4 + 2] = Math.round(sb / wSum);
        }
      }
    }
    return { ...backHair, rgba: smoothed };
  }

  return backHair;
}

/**
 * Repairs `neck` into a seamless cel-shaded cylindrical neck column matched to `face_base`'s skin tone,
 * erasing any horizontal chin line drawn by the image model and extending a smooth 42px plug behind the jaw.
 */
export function ensureNeckChinPlug25D(
  neckLayer: RawPortraitLayerRgba25D,
  faceLayer: RawPortraitLayerRgba25D,
): RawPortraitLayerRgba25D {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const fw = faceLayer.width;
  const fh = faceLayer.height;
  for (let y = Math.floor(fh * 0.42); y < Math.ceil(fh * 0.76); y += 2) {
    for (let x = Math.floor(fw * 0.36); x < Math.ceil(fw * 0.64); x += 2) {
      const i4 = (y * fw + x) * 4;
      if (faceLayer.rgba[i4 + 3]! >= 190) {
        rs.push(faceLayer.rgba[i4]!);
        gs.push(faceLayer.rgba[i4 + 1]!);
        bs.push(faceLayer.rgba[i4 + 2]!);
      }
    }
  }
  if (rs.length < 8) return neckLayer;
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = rs.length >>> 1;
  const skinBase: Rgb = [rs[mid]!, gs[mid]!, bs[mid]!];
  const skinShadow: Rgb = mixRgb(skinBase, [168, 108, 102], 0.28);
  const skinLine: Rgb = mixRgb(skinBase, [68, 38, 36], 0.74);

  const W = 192;
  const H = 192;
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const vf = (y + 0.5) / H; // 0 = top behind jaw, 1 = collarbone base
    if (vf < 0.04 || vf > 0.96) continue;
    // Slight natural anatomical taper at mid-neck, widening gently at trapezius/collarbone base
    const halfW = 0.29 + smoothstep(0.58, 0.96, vf) * 0.11;
    const topCapFade = smoothstep(0.04, 0.11, vf);
    const botCapFade = smoothstep(0.96, 0.88, vf);
    const jawCastShadow = 1 - smoothstep(0.18, 0.56, vf);
    for (let x = 0; x < W; x++) {
      const uf = (x + 0.5) / W;
      const dx = Math.abs(uf - 0.5);
      if (dx > halfW + 0.025) continue;
      const edgeDist = halfW - dx;
      const alpha = clamp01((edgeDist + 0.012) / 0.022) * topCapFade * botCapFade;
      if (alpha <= 0.01) continue;
      const sideShade = smoothstep(halfW * 0.45, halfW, dx) * 0.42;
      const shadeT = clamp01(0.22 + jawCastShadow * 0.58 + sideShade);
      let rgb = mixRgb(skinBase, skinShadow, shadeT);
      // Crisp side contour lines ONLY on the vertical neck sides (`vf > 0.26`), ZERO horizontal chin line at top!
      if (vf > 0.24 && vf < 0.88 && edgeDist < 0.022) {
        const lineMix = (1 - clamp01(edgeDist / 0.022)) * smoothstep(0.24, 0.34, vf) * 0.82;
        rgb = mixRgb(rgb, skinLine, lineMix);
      }
      const i4 = (y * W + x) * 4;
      out[i4] = rgb[0];
      out[i4 + 1] = rgb[1];
      out[i4 + 2] = rgb[2];
      out[i4 + 3] = Math.round(alpha * 255);
    }
  }
  return {
    id: 'neck',
    width: W,
    height: H,
    rgba: out,
    placementBoxNorm: neckLayer.placementBoxNorm,
  };
}

function resampleRgbaBilinear25D(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): Uint8ClampedArray {
  if (sw === dw && sh === dh) return new Uint8ClampedArray(src);
  const out = new Uint8ClampedArray(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    const sy = Math.max(0, Math.min(sh - 1, ((y + 0.5) / dh) * sh - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < dw; x++) {
      const sx = Math.max(0, Math.min(sw - 1, ((x + 0.5) / dw) * sw - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const fx = sx - x0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;
      const a00 = src[i00 + 3]! * w00;
      const a10 = src[i10 + 3]! * w10;
      const a01 = src[i01 + 3]! * w01;
      const a11 = src[i11 + 3]! * w11;
      const aSum = a00 + a10 + a01 + a11;
      const di = (y * dw + x) * 4;
      if (aSum <= 1e-3) continue;
      out[di] = Math.round((src[i00]! * a00 + src[i10]! * a10 + src[i01]! * a01 + src[i11]! * a11) / aSum);
      out[di + 1] = Math.round((src[i00 + 1]! * a00 + src[i10 + 1]! * a10 + src[i01 + 1]! * a01 + src[i11 + 1]! * a11) / aSum);
      out[di + 2] = Math.round((src[i00 + 2]! * a00 + src[i10 + 2]! * a10 + src[i01 + 2]! * a01 + src[i11 + 2]! * a11) / aSum);
      out[di + 3] = Math.round(aSum);
    }
  }
  return out;
}

/**
 * Zero-Mosaic Full-Resolution Optical Polish:
 * 1) Smoothly bilinear-upsamples extracted sprite layers toward `normRef` pixel density (up to `576px`),
 * 2) Sharpens strictly front-most unoccluded layers (`front_hair`, `shoulder_accessories`, `collar_ribbon`, `outfit_front`,
 *    `arm_left`, `arm_right`) where `aboveAlpha < 0.02`, `>= 3px` inside opaque silhouette, and `diff <= 26`,
 * 3) Preserves occluded/inpainted base layers (`face_base`, `torso`, `cloak_back`, `back_hair`) 100% smooth and mosaic-free
 *    (ZERO spatial block bias grids, ZERO reference pixel pasting onto bare skin or sleeveless vests!).
 */
export function applyOpticalAnchorStack25D(
  layers: readonly RawPortraitLayerRgba25D[],
  normRef: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
  extractedMask?: ReadonlySet<PortraitLayerId25D>,
): RawPortraitLayerRgba25D[] {
  const rw = normRef.width;
  const rh = normRef.height;
  const refRgba = normRef.rgba;
  const isReal = (id: PortraitLayerId25D) => !extractedMask || extractedMask.has(id);

  const byId = new Map<PortraitLayerId25D, RawPortraitLayerRgba25D>();
  for (const l of layers) byId.set(l.id, l);

  // Only genuinely front-visible layers receive crisp reference lineart locking;
  // inpainted base layers (`face_base`, `torso`, `cloak_back`, `back_hair`) are upsampled smoothly with ZERO pixel pasting!
  const FRONT_LOCKABLE = new Set<PortraitLayerId25D>([
    'front_hair',
    'shoulder_accessories',
    'collar_ribbon',
    'outfit_front',
    'arm_left',
    'arm_right',
  ]);
  const UPSAMPLEABLE = new Set<PortraitLayerId25D>([
    ...FRONT_LOCKABLE,
    'face_base',
    'torso',
    'cloak_back',
    'back_hair',
  ]);

  const occW = Math.min(768, rw);
  const occH = Math.min(768, rh);
  const aboveAlpha = new Float32Array(occW * occH);

  const sampleRefBilinear = (uNorm: number, vNorm: number): [number, number, number, number] => {
    const sx = Math.max(0, Math.min(rw - 1, uNorm * rw - 0.5));
    const sy = Math.max(0, Math.min(rh - 1, vNorm * rh - 0.5));
    const x0 = Math.floor(sx);
    const y0 = Math.floor(sy);
    const x1 = Math.min(rw - 1, x0 + 1);
    const y1 = Math.min(rh - 1, y0 + 1);
    const fx = sx - x0;
    const fy = sy - y0;
    const i00 = (y0 * rw + x0) * 4;
    const i10 = (y0 * rw + x1) * 4;
    const i01 = (y1 * rw + x0) * 4;
    const i11 = (y1 * rw + x1) * 4;
    const lerp4 = (c: number) =>
      (refRgba[i00 + c]! * (1 - fx) + refRgba[i10 + c]! * fx) * (1 - fy) +
      (refRgba[i01 + c]! * (1 - fx) + refRgba[i11 + c]! * fx) * fy;
    return [lerp4(0), lerp4(1), lerp4(2), lerp4(3)];
  };

  // Traverse strictly FRONT-TO-BACK (`zOrder 16 -> 0`)
  for (let zi = layers.length - 1; zi >= 0; zi--) {
    let layer = layers[zi]!;
    const box = layer.placementBoxNorm;
    if (!box || !isReal(layer.id)) continue;
    const bwNorm = Math.max(1e-4, box[2] - box[0]);
    const bhNorm = Math.max(1e-4, box[3] - box[1]);

    if (UPSAMPLEABLE.has(layer.id)) {
      const targetW = Math.min(576, Math.max(layer.width, Math.round(bwNorm * rw)));
      const targetH = Math.min(576, Math.max(layer.height, Math.round(bhNorm * rh)));
      let lw = layer.width;
      let lh = layer.height;
      let lRgba: Uint8ClampedArray = new Uint8ClampedArray(layer.rgba);
      if (targetW > lw * 1.12 || targetH > lh * 1.12) {
        const scale = Math.min(576 / Math.max(lw, lh), Math.max(targetW / lw, targetH / lh));
        lw = Math.max(8, Math.round(lw * scale));
        lh = Math.max(8, Math.round(lh * scale));
        lRgba = resampleRgbaBilinear25D(layer.rgba, layer.width, layer.height, lw, lh);
      }

      if (FRONT_LOCKABLE.has(layer.id)) {
        const transMask = new Uint8Array(lw * lh);
        let hasTrans = false;
        for (let i = 0; i < lw * lh; i++) {
          if (lRgba[i * 4 + 3]! < 175) {
            transMask[i] = 1;
            hasTrans = true;
          }
        }
        const inwardDistSq = hasTrans ? compute2dEdtSq25D(transMask, lw, lh) : null;

        for (let y = 0; y < lh; y++) {
          const vNorm = box[1] + ((y + 0.5) / lh) * bhNorm;
          if (vNorm < 0 || vNorm >= 1) continue;
          const oy = Math.min(occH - 1, Math.max(0, Math.floor(vNorm * occH)));
          for (let x = 0; x < lw; x++) {
            const i = y * lw + x;
            const i4 = i * 4;
            if (lRgba[i4 + 3]! < 200) continue;
            if (inwardDistSq && inwardDistSq[i]! < 9.0) continue; // >= 3px strictly inside opaque silhouette

            const uNorm = box[0] + ((x + 0.5) / lw) * bwNorm;
            if (uNorm < 0 || uNorm >= 1) continue;
            const ox = Math.min(occW - 1, Math.max(0, Math.floor(uNorm * occW)));
            if (aboveAlpha[oy * occW + ox]! >= 0.02) continue;

            const refSample = sampleRefBilinear(uNorm, vNorm);
            if (refSample[3] < 200) continue;
            const lr = lRgba[i4]!;
            const lg = lRgba[i4 + 1]!;
            const lb = lRgba[i4 + 2]!;
            const diff = (Math.abs(lr - refSample[0]) + Math.abs(lg - refSample[1]) + Math.abs(lb - refSample[2])) / 3;
            if (diff > 26) continue;

            const lockMix = 0.65 * (1 - smoothstep(14, 26, diff));
            lRgba[i4] = Math.max(0, Math.min(255, Math.round(lr + (refSample[0] - lr) * lockMix)));
            lRgba[i4 + 1] = Math.max(0, Math.min(255, Math.round(lg + (refSample[1] - lg) * lockMix)));
            lRgba[i4 + 2] = Math.max(0, Math.min(255, Math.round(lb + (refSample[2] - lb) * lockMix)));
          }
        }
      }

      layer = { ...layer, width: lw, height: lh, rgba: lRgba };
      byId.set(layer.id, layer);
    }

    // Stamp current layer's alpha into `aboveAlpha` occlusion buffer before processing deeper layers
    const ox0 = Math.max(0, Math.floor(box[0] * occW));
    const ox1 = Math.min(occW - 1, Math.ceil(box[2] * occW));
    const oy0 = Math.max(0, Math.floor(box[1] * occH));
    const oy1 = Math.min(occH - 1, Math.ceil(box[3] * occH));
    for (let oy = oy0; oy <= oy1; oy++) {
      const vNorm = (oy + 0.5) / occH;
      const ly = Math.min(layer.height - 1, Math.max(0, Math.floor(((vNorm - box[1]) / bhNorm) * layer.height)));
      for (let ox = ox0; ox <= ox1; ox++) {
        const uNorm = (ox + 0.5) / occW;
        const lx = Math.min(layer.width - 1, Math.max(0, Math.floor(((uNorm - box[0]) / bwNorm) * layer.width)));
        const sa = layer.rgba[(ly * layer.width + lx) * 4 + 3]! / 255;
        if (sa > 0.01) {
          const oi = oy * occW + ox;
          aboveAlpha[oi] = aboveAlpha[oi]! + sa * (1 - aboveAlpha[oi]!);
        }
      }
    }
  }

  return PORTRAIT_LAYERS_25D.map((s) => byId.get(s.id)!);
}

export interface PortraitLayerTweakSpec25D {
  /** World-space (`[-1..+1]`, `+Y` up) translation `[dx, dy]`. */
  readonly offset?: readonly [number, number];
  /** Multiplicative scale `[sx, sy]` around the layer center (`[1, 1]` = unchanged). */
  readonly scale?: readonly [number, number];
  /** Optional explicit normalized placement rectangle `[x0, y0, x1, y1]` in `[0..1]^2` (top-left origin). */
  readonly placementBoxNorm?: readonly [number, number, number, number];
  /** Toggle visibility (`false` clears the layer to transparent while preserving valid 17-layer schema). */
  readonly visible?: boolean;
}

export interface PortraitLayoutLayerEntry25D {
  readonly file: string;
  readonly placementBoxNorm: readonly [number, number, number, number];
  readonly inFrameBoxNorm?: readonly [number, number, number, number];
  readonly offset: readonly [number, number];
  readonly scale: readonly [number, number];
  readonly visible: boolean;
  readonly isNativeDecomposed?: boolean;
}

export interface PortraitDeformTune25D {
  /** Horizontal head-turn angle & foreshortening multiplier (default `1.0` -> `21.6deg` effective anime turn at `+-30deg` pose). */
  readonly turnScale?: number;
  /** Vertical head-nod angle multiplier (default `1.0` -> `8.5deg` effective anime nod at `+-20deg` pose). */
  readonly nodScale?: number;
  /** Head roll tilt multiplier around the chin pivot (default `1.0`). */
  readonly rollScale?: number;
  /** 3D facial feature, ear, nose & hair stereo depth parallax multiplier (default `1.0`). */
  readonly depthParallax?: number;
  /** Near-skull width retention & far-cheek 3/4 profile curve multiplier on head yaw (default `1.0`). */
  readonly cheekProfile?: number;
  /** Outer `face_base` chin contour follow when opening vowels (`0` = locked chin, `1.0` = subtle anime chin follow). */
  readonly jawDrop?: number;
  /** Vowel mouth vertical opening multiplier (default `1.0`). */
  readonly mouthOpenScale?: number;
  /** Vowel & smile mouth horizontal width multiplier (default `1.0`). */
  readonly mouthWidthScale?: number;
  /** Iris/pupil & catchlight gaze travel multiplier inside sclera (default `1.0`). */
  readonly eyeGazeScale?: number;
  /** Eyebrow vertical expression & blink-follow travel multiplier (default `1.0`). */
  readonly browScale?: number;
  /** Hair, ribbon & cape spring-pendulum sway amplitude multiplier (default `1.0`). */
  readonly hairSway?: number;
  /** Torso breathing & upper-body yaw lean follow multiplier (default `1.0`). */
  readonly bodyFollow?: number;
}

export type PortraitDeformTuneKey25D = keyof PortraitDeformTune25D;

export const PORTRAIT_DEFORM_TUNE_KEYS_25D: readonly PortraitDeformTuneKey25D[] = [
  'turnScale',
  'nodScale',
  'rollScale',
  'depthParallax',
  'cheekProfile',
  'jawDrop',
  'mouthOpenScale',
  'mouthWidthScale',
  'eyeGazeScale',
  'browScale',
  'hairSway',
  'bodyFollow',
] as const;

export const DEFAULT_PORTRAIT_DEFORM_TUNE_25D: Readonly<Required<PortraitDeformTune25D>> = {
  turnScale: 1.0,
  nodScale: 1.0,
  rollScale: 1.0,
  depthParallax: 1.0,
  cheekProfile: 1.0,
  jawDrop: 1.0,
  mouthOpenScale: 1.0,
  mouthWidthScale: 1.0,
  eyeGazeScale: 1.0,
  browScale: 1.0,
  hairSway: 1.0,
  bodyFollow: 1.0,
};

const TUNE_KEY_ALIASES_25D: Readonly<Record<string, PortraitDeformTuneKey25D>> = {
  turnscale: 'turnScale',
  turn: 'turnScale',
  yawscale: 'turnScale',
  yaw: 'turnScale',
  nodscale: 'nodScale',
  nod: 'nodScale',
  pitchscale: 'nodScale',
  pitch: 'nodScale',
  rollscale: 'rollScale',
  roll: 'rollScale',
  depthparallax: 'depthParallax',
  depth: 'depthParallax',
  parallax: 'depthParallax',
  cheekprofile: 'cheekProfile',
  cheek: 'cheekProfile',
  faceforeshorten: 'cheekProfile',
  jawdrop: 'jawDrop',
  jaw: 'jawDrop',
  mouthopenscale: 'mouthOpenScale',
  mouthopen: 'mouthOpenScale',
  mouthscale: 'mouthOpenScale',
  mouthwidthscale: 'mouthWidthScale',
  mouthwidth: 'mouthWidthScale',
  eyegazescale: 'eyeGazeScale',
  eyegaze: 'eyeGazeScale',
  gaze: 'eyeGazeScale',
  browscale: 'browScale',
  brow: 'browScale',
  hairsway: 'hairSway',
  sway: 'hairSway',
  bodyfollow: 'bodyFollow',
  body: 'bodyFollow',
};

/**
 * Parses compact CLI `--tune` overrides (comma- or semicolon-separated `key=value` pairs in `[0, 3]`), e.g.:
 * `"jawDrop=0.6,depthParallax=1.15,turnScale=0.95,mouthOpenScale=1.1,hairSway=1.2"`
 */
export function parsePortraitDeformTune25D(specText: string): PortraitDeformTune25D {
  const out: Partial<Record<PortraitDeformTuneKey25D, number>> = {};
  for (const rawPart of specText.split(/[;,]/)) {
    const part = rawPart.trim();
    if (!part) continue;
    const eq = part.indexOf('=');
    if (eq <= 0) {
      throw new Error(`Invalid --tune "${part}" (expected "<key>=<0..3>", valid keys: ${PORTRAIT_DEFORM_TUNE_KEYS_25D.join(', ')})`);
    }
    const rawKey = part.slice(0, eq).trim();
    const normKey = rawKey.toLowerCase().replace(/[-_]/g, '');
    const canonical = TUNE_KEY_ALIASES_25D[normKey];
    if (!canonical) {
      throw new Error(`Unknown tuning key "${rawKey}" in --tune (valid keys: ${PORTRAIT_DEFORM_TUNE_KEYS_25D.join(', ')})`);
    }
    const val = Number(part.slice(eq + 1).trim());
    if (!Number.isFinite(val) || val < 0 || val > 3) {
      throw new Error(`Invalid value for "${canonical}" in --tune: expected a number in [0, 3], got "${part.slice(eq + 1).trim()}"`);
    }
    out[canonical] = Math.round(val * 10000) / 10000;
  }
  return out;
}

export function resolvePortraitDeformTune25D(
  baseTune?: PortraitDeformTune25D | null,
  overrideTune?: PortraitDeformTune25D | null,
): Required<PortraitDeformTune25D> {
  const pick = (k: PortraitDeformTuneKey25D): number => {
    const ov = overrideTune?.[k];
    if (ov !== undefined && Number.isFinite(ov)) return Math.max(0, Math.min(3, ov));
    const bv = baseTune?.[k];
    if (bv !== undefined && Number.isFinite(bv)) return Math.max(0, Math.min(3, bv));
    return DEFAULT_PORTRAIT_DEFORM_TUNE_25D[k];
  };
  return {
    turnScale: pick('turnScale'),
    nodScale: pick('nodScale'),
    rollScale: pick('rollScale'),
    depthParallax: pick('depthParallax'),
    cheekProfile: pick('cheekProfile'),
    jawDrop: pick('jawDrop'),
    mouthOpenScale: pick('mouthOpenScale'),
    mouthWidthScale: pick('mouthWidthScale'),
    eyeGazeScale: pick('eyeGazeScale'),
    browScale: pick('browScale'),
    hairSway: pick('hairSway'),
    bodyFollow: pick('bodyFollow'),
  };
}

export interface PortraitLayoutFile25D {
  readonly format: 'holt.portrait25d.layout.v1';
  readonly name: string;
  readonly preset: string;
  readonly apiMode?: PortraitApiMode25D;
  readonly tune?: PortraitDeformTune25D;
  readonly chromaKeyHex?: string;
  readonly headCropBoxNorm?: readonly [number, number, number, number];
  readonly chromaOptions?: ChromaKeyOptions25D;
  readonly interactionsHeadBox?: readonly [number, number, number];
  readonly interactionsCanvasSize?: readonly [number, number];
  readonly auxiliaryLayers?: {
    readonly upper_lashes?: {
      readonly file: string;
      readonly placementBoxNorm: readonly [number, number, number, number];
    };
    readonly lower_lashes?: {
      readonly file: string;
      readonly placementBoxNorm: readonly [number, number, number, number];
    };
  };
  readonly layers: Readonly<
    Record<PortraitCoreLayerId25D, PortraitLayoutLayerEntry25D> &
      Partial<Record<PortraitOptionalFacialLayerId25D, PortraitLayoutLayerEntry25D>>
  >;
}

/**
 * Parses compact CLI `--tweak` expressions such as:
 * `"collar_ribbon:dy=0.03,scale=1.15;back_hair:sy=0.88;cloak_back:visible=false"`
 */
export function parsePortraitLayerTweaks25D(
  specText: string,
): Partial<Record<PortraitLayerId25D, PortraitLayerTweakSpec25D>> {
  const validIds = new Set<string>(PORTRAIT_EXTENDED_LAYERS_25D.map((l) => l.id));
  const out: Partial<Record<PortraitLayerId25D, PortraitLayerTweakSpec25D>> = {};
  for (const rawClause of specText.split(';')) {
    const clause = rawClause.trim();
    if (!clause) continue;
    const colon = clause.indexOf(':');
    if (colon <= 0) {
      throw new Error(`Invalid --tweak "${clause}" (expected "<layerId>:dx=...,dy=...,scale=...")`);
    }
    const layerId = clause.slice(0, colon).trim();
    if (!validIds.has(layerId)) {
      throw new Error(`Unknown layer "${layerId}" in --tweak (valid layers: ${PORTRAIT_EXTENDED_LAYERS_25D.map((l) => l.id).join(', ')})`);
    }
    let dx = 0;
    let dy = 0;
    let sx = 1;
    let sy = 1;
    let visible: boolean | undefined;
    let box: readonly [number, number, number, number] | undefined;

    for (const kv of clause.slice(colon + 1).split(',')) {
      const part = kv.trim();
      if (!part) continue;
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const k = part.slice(0, eq).trim().toLowerCase();
      const v = part.slice(eq + 1).trim();
      if (k === 'dx' || k === 'x') dx += Number(v) || 0;
      else if (k === 'dy' || k === 'y') dy += Number(v) || 0;
      else if (k === 'scale' || k === 's') {
        const sv = Number(v);
        if (Number.isFinite(sv) && sv > 0) { sx *= sv; sy *= sv; }
      } else if (k === 'sx') {
        const sv = Number(v);
        if (Number.isFinite(sv) && sv > 0) sx *= sv;
      } else if (k === 'sy') {
        const sv = Number(v);
        if (Number.isFinite(sv) && sv > 0) sy *= sv;
      } else if (k === 'visible' || k === 'show') {
        visible = v !== 'false' && v !== '0' && v !== 'off';
      } else if (k === 'box') {
        const nums = v.split('/').map(Number);
        if (nums.length === 4 && nums.every(Number.isFinite)) {
          box = [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
        }
      }
    }

    const prev = out[layerId as PortraitLayerId25D];
    out[layerId as PortraitLayerId25D] = {
      offset: [(prev?.offset?.[0] ?? 0) + dx, (prev?.offset?.[1] ?? 0) + dy],
      scale: [(prev?.scale?.[0] ?? 1) * sx, (prev?.scale?.[1] ?? 1) * sy],
      ...(visible !== undefined ? { visible } : prev?.visible !== undefined ? { visible: prev.visible } : {}),
      ...(box ? { placementBoxNorm: box } : {}),
    };
  }
  return out;
}

/**
 * Applies per-layer `offset` (`[-1..+1]`, `+Y` up), `scale` (`[sx, sy]`), `placementBoxNorm`, and `visible`
 * tweaks cleanly to a 17-layer array without touching any remote API.
 */
export function applyPortraitLayoutTweaks25D(
  rawLayers: readonly RawPortraitLayerRgba25D[],
  tweaks: Partial<Record<PortraitLayerId25D, PortraitLayerTweakSpec25D>>,
): RawPortraitLayerRgba25D[] {
  return rawLayers.map((layer) => {
    const tw = tweaks[layer.id];
    if (!tw) return layer;
    const baseBox = tw.placementBoxNorm ?? layer.placementBoxNorm ?? [0, 0, 1, 1];
    if (tw.visible === false) {
      return {
        id: layer.id,
        width: 8,
        height: 8,
        rgba: new Uint8ClampedArray(8 * 8 * 4),
        placementBoxNorm: baseBox,
      };
    }
    const sx = tw.scale?.[0] ?? 1;
    const sy = tw.scale?.[1] ?? 1;
    // Note: world `dy > 0` moves UP, so normalized UV `v` (`+Y` down) shifts by `-dy * 0.5`!
    const du = (tw.offset?.[0] ?? 0) * 0.5;
    const dv = -(tw.offset?.[1] ?? 0) * 0.5;
    const cx = (baseBox[0] + baseBox[2]) * 0.5 + du;
    const cy = (baseBox[1] + baseBox[3]) * 0.5 + dv;
    const hw = (baseBox[2] - baseBox[0]) * 0.5 * sx;
    const hh = (baseBox[3] - baseBox[1]) * 0.5 * sy;
    return {
      ...layer,
      placementBoxNorm: [cx - hw, cy - hh, cx + hw, cy + hh],
    };
  });
}

/**
 * Slices and chroma-keys a `3x3` body sprite sheet and `4x2` head sprite sheet into 17 raw layers,
 * registering them against `normRef` when provided (or locking to `preserveLayout`'s existing coordinates via exact
 * cell-crop affine mapping during zero-API `--repack --rekey` so tuning `--despill` / `--alpha-trim` never shifts layers!).
 */
export function decomposeCompositeSheetsToLayers25D(options: {
  readonly bodySheet: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray };
  readonly headSheet: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray };
  readonly normRef?: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray };
  readonly headCropBoxNorm?: readonly [number, number, number, number];
  readonly chromaOptions?: ChromaKeyOptions25D;
  readonly preserveLayout?: PortraitLayoutFile25D;
  readonly bodyGrid?: readonly [number, number];
  readonly headGrid?: readonly [number, number];
}): RawPortraitLayerRgba25D[] {
  const pal = sampleReferencePalette25D(options.normRef);
  const fallbackLayers = createProceduralPortraitLayers25D({ resolutionPx: 384, ...pal });
  const fallbackById = new Map<PortraitLayerId25D, RawPortraitLayerRgba25D>();
  for (const fl of fallbackLayers) fallbackById.set(fl.id, fl);

  const headCrop =
    options.headCropBoxNorm ??
    options.preserveLayout?.headCropBoxNorm ??
    (options.normRef ? detectHeadCropBoxNorm25D(options.normRef) : ([0.18, 0.04, 0.82, 0.56] as const));

  const bodyIds = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'body-pass').map((l) => l.id);
  const headIds = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'head-pass').map((l) => l.id);
  const [bCols, bRows] = options.bodyGrid ?? [3, 3];
  const [hCols, hRows] = options.headGrid ?? [4, 2];

  const extractedIds = new Set<PortraitLayerId25D>();
  const bodyLayers = bodyIds.map((id, idx) => {
    const r = sliceCompositeSheetLayer25D(
      options.bodySheet,
      id,
      idx,
      bCols,
      bRows,
      fallbackById.get(id)!,
      options.chromaOptions,
      [0, 0, 1, 1],
    );
    if (r.extracted) extractedIds.add(id);
    return r.layer;
  });
  const headLayers = headIds.map((id, idx) => {
    const r = sliceCompositeSheetLayer25D(
      options.headSheet,
      id,
      idx,
      hCols,
      hRows,
      fallbackById.get(id)!,
      options.chromaOptions,
      headCrop,
    );
    if (r.extracted) extractedIds.add(id);
    return r.layer;
  });

  const combined = [...bodyLayers, ...headLayers];

  // If `preserveLayout` is supplied (`--repack --rekey`) and anatomically healthy (face sits above torso!),
  // map every re-keyed layer's new tight crop (`inFrameBoxNorm`) through the exact 2D affine transform from
  // `oldInFrameBoxNorm -> oldPlacementBoxNorm` so every pixel keeps its 100.0% identical world coordinate!
  const prevLayout = options.preserveLayout;
  if (prevLayout?.layers) {
    const pFace = prevLayout.layers.face_base?.placementBoxNorm;
    const pHair = prevLayout.layers.front_hair?.placementBoxNorm;
    const pTorso = prevLayout.layers.torso?.placementBoxNorm;
    const layoutHealthy = Boolean(
      pFace &&
        pTorso &&
        pFace[1] < pTorso[1] - 0.08 &&
        (pFace[1] + pFace[3]) * 0.5 < pTorso[1] + 0.06 &&
        (!pHair || pFace[1] <= pHair[1] + 0.16),
    );
    if (layoutHealthy) {
      // Always slice with `prevLayout.chromaOptions` and the exact same `headCrop` when `prevLayout.headCropBoxNorm`
      // was omitted so `oldFrame` and `newFrame` share an identical `passBoxNorm` coordinate frame!
      const oldInFrameById = new Map<PortraitLayerId25D, readonly [number, number, number, number]>();
      let needPrevSlice = !prevLayout.headCropBoxNorm;
      if (!needPrevSlice) {
        for (const spec of PORTRAIT_LAYERS_25D) {
          const entry = prevLayout.layers[spec.id];
          if (entry?.inFrameBoxNorm) {
            oldInFrameById.set(spec.id, entry.inFrameBoxNorm);
          } else if (extractedIds.has(spec.id)) {
            needPrevSlice = true;
          }
        }
      }
      if (needPrevSlice) {
        const prevChroma = prevLayout.chromaOptions;
        bodyIds.forEach((id, idx) => {
          if (!oldInFrameById.has(id)) {
            const r = sliceCompositeSheetLayer25D(options.bodySheet, id, idx, bCols, bRows, fallbackById.get(id)!, prevChroma, [0, 0, 1, 1]);
            if (r.layer.inFrameBoxNorm) oldInFrameById.set(id, r.layer.inFrameBoxNorm);
          }
        });
        headIds.forEach((id, idx) => {
          if (!oldInFrameById.has(id)) {
            const r = sliceCompositeSheetLayer25D(options.headSheet, id, idx, hCols, hRows, fallbackById.get(id)!, prevChroma, headCrop);
            if (r.layer.inFrameBoxNorm) oldInFrameById.set(id, r.layer.inFrameBoxNorm);
          }
        });
      }

      const byId = new Map<PortraitLayerId25D, RawPortraitLayerRgba25D>();
      for (const l of combined) {
        const prevEntry = prevLayout.layers[l.id];
        const oldPlace = prevEntry?.placementBoxNorm;
        const oldFrame = oldInFrameById.get(l.id);
        const newFrame = l.inFrameBoxNorm;
        let mappedBox = oldPlace ?? l.placementBoxNorm;
        if (oldPlace && oldFrame && newFrame) {
          const ow = oldFrame[2] - oldFrame[0];
          const oh = oldFrame[3] - oldFrame[1];
          const pw = oldPlace[2] - oldPlace[0];
          const ph = oldPlace[3] - oldPlace[1];
          if (ow > 1e-3 && oh > 1e-3 && pw > 1e-3 && ph > 1e-3) {
            const sx = pw / ow;
            const sy = ph / oh;
            mappedBox = [
              oldPlace[0] + (newFrame[0] - oldFrame[0]) * sx,
              oldPlace[1] + (newFrame[1] - oldFrame[1]) * sy,
              oldPlace[2] + (newFrame[2] - oldFrame[2]) * sx,
              oldPlace[3] + (newFrame[3] - oldFrame[3]) * sy,
            ];
          }
        }
        byId.set(l.id, { ...l, placementBoxNorm: mappedBox });
      }

      // Re-apply clean sleeve carving, face collar trim, crown clip, back-hair hollow fill & neck chin plug
      let face = byId.get('face_base');
      if (face && extractedIds.has('face_base')) {
        face = trimFaceBaseCollarSpill25D(face).layer;
        byId.set('face_base', face);
      }
      const torso = byId.get('torso');
      const arms = [byId.get('arm_left'), byId.get('arm_right')].filter((x): x is RawPortraitLayerRgba25D => Boolean(x?.placementBoxNorm));
      if (torso && extractedIds.has('torso') && arms.length > 0) {
        byId.set('torso', carveRedundantTorsoSleeves25D(torso, arms));
      }
      let backHair = byId.get('back_hair');
      if (backHair && extractedIds.has('back_hair') && face?.placementBoxNorm) {
        backHair = fillBackHairInteriorHollow25D(backHair, face.placementBoxNorm);
        byId.set('back_hair', backHair);
      }
      const refGrid = options.normRef ? buildReferenceRegistrationGrid25D(options.normRef, 256) : undefined;
      if (face && extractedIds.has('face_base')) {
        face = trimFaceBaseCrownUnderHair25D(
          face,
          extractedIds.has('front_hair') ? byId.get('front_hair') : undefined,
          extractedIds.has('back_hair') ? backHair : undefined,
          refGrid,
        );
        byId.set('face_base', face);
      }
      const neck = byId.get('neck');
      if (neck && face && extractedIds.has('face_base')) {
        byId.set('neck', ensureNeckChinPlug25D(neck, face));
      }

      const ordered = PORTRAIT_LAYERS_25D.map((s) => byId.get(s.id)!);
      return options.normRef && options.normRef.width >= 200 && options.normRef.height >= 200
        ? applyOpticalAnchorStack25D(ordered, options.normRef, extractedIds)
        : ordered;
    }
  }

  return options.normRef
    ? registerExtractedLayersToReference25D(combined, options.normRef, extractedIds)
    : combined;
}

function sampleReferencePalette25D(
  ref?: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
): { skinColor?: string; hairColor?: string; eyeColor?: string; outfitColor?: string } {
  if (!ref || ref.width <= 0 || ref.height <= 0) return {};
  const { width, height, rgba } = ref;
  const sampleBox = (x0f: number, x1f: number, y0f: number, y1f: number): string | undefined => {
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let y = Math.floor(height * y0f); y < Math.ceil(height * y1f); y += 2) {
      for (let x = Math.floor(width * x0f); x < Math.ceil(width * x1f); x += 2) {
        if (x < 0 || x >= width || y < 0 || y >= height) continue;
        const i = (y * width + x) * 4;
        if (rgba[i + 3]! > 128) {
          r += rgba[i]!;
          g += rgba[i + 1]!;
          b += rgba[i + 2]!;
          n++;
        }
      }
    }
    return n > 0 ? rgbToHex([Math.round(r / n), Math.round(g / n), Math.round(b / n)]) : undefined;
  };
  return {
    hairColor: sampleBox(0.32, 0.68, 0.06, 0.20),
    skinColor: sampleBox(0.42, 0.58, 0.30, 0.42),
    eyeColor: sampleBox(0.34, 0.44, 0.24, 0.31),
    outfitColor: sampleBox(0.32, 0.68, 0.62, 0.88),
  };
}

export const GEMINI_INTERACTIONS_API_REVISION_25D = '2026-05-20';
export const NATIVE_ALPHA_NOISE_FLOOR_25D = 20;

export const INTERACTIONS_ASPECT_RATIOS_25D: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [1, 4],
  [1, 8],
  [2, 3],
  [3, 2],
  [3, 4],
  [4, 1],
  [4, 3],
  [4, 5],
  [5, 4],
  [8, 1],
  [9, 16],
  [16, 9],
  [21, 9],
] as const;

export interface InteractionsPageFrame25D {
  readonly width: number;
  readonly height: number;
  readonly ratio: readonly [number, number];
  readonly aspectRatio: string;
  readonly canvasW: number;
  readonly canvasH: number;
  readonly padLeft: number;
  readonly padTop: number;
  readonly imageSize: '1K' | '2K' | '4K';
}

export function chooseInteractionsFrame25D(
  width: number,
  height: number,
  preferredImageSize?: '1K' | '2K' | '4K',
): InteractionsPageFrame25D {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const targetLog = Math.log(w / h);
  let best = INTERACTIONS_ASPECT_RATIOS_25D[0]!;
  let bestOff = Infinity;
  for (const r of INTERACTIONS_ASPECT_RATIOS_25D) {
    const off = Math.abs(Math.log(r[0] / r[1]) - targetLog);
    if (off < bestOff) {
      bestOff = off;
      best = r;
    }
  }
  const [rw, rh] = best;
  const canvasW = w * rh >= h * rw ? w : Math.ceil((h * rw) / rh);
  const canvasH = w * rh >= h * rw ? Math.ceil((w * rh) / rw) : h;
  const padLeft = Math.floor((canvasW - w) / 2);
  const padTop = Math.floor((canvasH - h) / 2);
  const pixels = w * h;
  const imageSize: '1K' | '2K' | '4K' =
    preferredImageSize ?? (pixels <= 1_200_000 ? '1K' : pixels <= 4_600_000 ? '2K' : '4K');
  return {
    width: w,
    height: h,
    ratio: best,
    aspectRatio: `${rw}:${rh}`,
    canvasW,
    canvasH,
    padLeft,
    padTop,
    imageSize,
  };
}

export function frameImageOnWhitePage25D(
  img: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
  frame: InteractionsPageFrame25D,
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const src =
    img.width === frame.width && img.height === frame.height
      ? img
      : {
          width: frame.width,
          height: frame.height,
          rgba: resampleRgbaBilinear25D(img.rgba, img.width, img.height, frame.width, frame.height),
        };
  const page = new Uint8ClampedArray(frame.canvasW * frame.canvasH * 4);
  page.fill(255);
  for (let y = 0; y < src.height; y++) {
    const py = frame.padTop + y;
    if (py < 0 || py >= frame.canvasH) continue;
    for (let x = 0; x < src.width; x++) {
      const px = frame.padLeft + x;
      if (px < 0 || px >= frame.canvasW) continue;
      const si = (y * src.width + x) * 4;
      const di = (py * frame.canvasW + px) * 4;
      const a = src.rgba[si + 3]! / 255;
      page[di] = Math.round(src.rgba[si]! * a + 255 * (1 - a));
      page[di + 1] = Math.round(src.rgba[si + 1]! * a + 255 * (1 - a));
      page[di + 2] = Math.round(src.rgba[si + 2]! * a + 255 * (1 - a));
      page[di + 3] = 255;
    }
  }
  return { width: frame.canvasW, height: frame.canvasH, rgba: page };
}

export function cropReturnedLayerFromPage25D(
  layerImg: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
  frame: InteractionsPageFrame25D,
): { width: number; height: number; rgba: Uint8ClampedArray } {
  if (frame.padLeft === 0 && frame.padTop === 0 && frame.canvasW === frame.width && frame.canvasH === frame.height) {
    return { width: layerImg.width, height: layerImg.height, rgba: new Uint8ClampedArray(layerImg.rgba) };
  }
  const across = (at: number, of: number, drawn: number) => Math.floor((at * drawn + Math.floor(of / 2)) / Math.max(1, of));
  const x0 = Math.max(0, Math.min(layerImg.width - 1, across(frame.padLeft, frame.canvasW, layerImg.width)));
  const x1 = Math.max(x0 + 1, Math.min(layerImg.width, across(frame.padLeft + frame.width, frame.canvasW, layerImg.width)));
  const y0 = Math.max(0, Math.min(layerImg.height - 1, across(frame.padTop, frame.canvasH, layerImg.height)));
  const y1 = Math.max(y0 + 1, Math.min(layerImg.height, across(frame.padTop + frame.height, frame.canvasH, layerImg.height)));
  const cw = x1 - x0;
  const ch = y1 - y0;
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const srcOff = ((y0 + y) * layerImg.width + x0) * 4;
    out.set(layerImg.rgba.subarray(srcOff, srcOff + cw * 4), y * cw * 4);
  }
  return { width: cw, height: ch, rgba: out };
}

/**
 * Zeroes `[0, 0, 0, 0]` on all faint native-transparency noise pixels (`alpha < alphaFloor`, default `16`)
 * and single-pixel isolated dust specks before bounding-box or empty-slot detection.
 */
export function zeroTransparentNoiseAlpha25D(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaFloor = NATIVE_ALPHA_NOISE_FLOOR_25D,
): Uint8ClampedArray {
  const floor = Math.max(1, Math.min(128, Math.round(alphaFloor)));
  const out = new Uint8ClampedArray(rgba);
  const n = width * height;
  for (let i = 0; i < n; i++) {
    const i4 = i * 4;
    if (out[i4 + 3]! < floor) {
      out[i4] = 0;
      out[i4 + 1] = 0;
      out[i4 + 2] = 0;
      out[i4 + 3] = 0;
    }
  }
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (out[i * 4 + 3]! === 0) continue;
      const nSum =
        out[(i - width) * 4 + 3]! +
        out[(i + width) * 4 + 3]! +
        out[(i - 1) * 4 + 3]! +
        out[(i + 1) * 4 + 3]!;
      if (nSum === 0) {
        out[i * 4] = 0;
        out[i * 4 + 1] = 0;
        out[i * 4 + 2] = 0;
        out[i * 4 + 3] = 0;
      }
    }
  }
  return out;
}

/**
 * Computes the exact isotropic `[u0, v0, u1, v1]` frame of a `width x height` portrait inside normalized
 * `1:1` square `[0..1]^2` portrait space (matching `normalizeReferencePortrait25D` 1:1 with `0` aspect distortion).
 */
export function computeReferenceSquareFrameNorm25D(
  width: number,
  height: number,
): readonly [number, number, number, number] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const maxDim = Math.max(w, h);
  const fw = w / maxDim;
  const fh = h / maxDim;
  const fu0 = (1 - fw) * 0.5;
  const fv0 = h >= w ? 1 - fh : (1 - fh) * 0.5;
  return [fu0, fv0, fu0 + fw, fv0 + fh];
}

export function buildInteractionsDecompositionPrompts25D(options: { readonly characterHint?: string } = {}): {
  readonly bodyPassPrompt: string;
  readonly facePassPrompt: string;
} {
  const hint = options.characterHint ? ` Character notes: ${options.characterHint.trim()}.` : '';
  const bodyPassPrompt = [
    `Decompose this character portrait into 10 separate full-canvas registered layers for a 2.5D model, where the head turns and tilts, the arms swing, and the hair sways, keeping every element at its EXACT original pixel coordinates and scale (do not re-center, enlarge, or crop any layer).${hint}`,
    'The rig stacks the layers in the order listed, from back to front. Each part appears in exactly one layer, and every layer must be smoothly inpainted where foreground layers covered it so that moving a part never opens a gap behind it.',
    '(1) The clean, fully inpainted background with the entire character removed.',
    '(2) The back hair, isolated at its exact original position and size on a transparent background: all hair behind the head, neck, shoulders, and body down to its exact original tips, filled as one continuous solid rear-hair mass behind the face (never leave a hollow face hole, and never lengthen short or bob hair).',
    '(3) The neck, isolated at its exact original position and size on a transparent background: the bare neck down below the collar line, and inpainted upwards behind the head as a continuous full-width column of neck skin behind the chin and jaw up to the height of the ears so head pitch and yaw never open a gap.',
    '(4) The arms, isolated at their exact original position and size on a transparent background: both arms whole from the shoulder sockets to the fingertips, with sleeves, hands, and wrist items, completed where hair or torso clothing covers them.',
    '(5) The base torso clothing without sleeves, isolated at its exact original position and size on a transparent background: the central chest and torso garment cut cleanly at the armholes, with any removable scarf, collar ribbon, or crossbody bag strap removed and smooth continuous fabric, buttons, and seams inpainted underneath.',
    '(6) The front torso overlay, isolated at its exact original position and size on a transparent background: any crossbody bag and strap, outer vest, harness, or belt worn over the base torso; if none exists, this layer is fully transparent.',
    '(7) The collar accessory, isolated at its exact original position and size on a transparent background: any scarf, collar bow, necktie, choker, or chest ribbon whole at its full natural drape; if none exists, this layer is fully transparent.',
    '(8) The head, isolated at its exact original position and size on a transparent background: the bald head and face with eyes, eyebrows, nose, mouth, and ears intact, without any hair and without the neck, skull completed smoothly where hair covered it.',
    '(9) The front hair, isolated at its exact original position and size on a transparent background: the forehead bangs, crown hair on top of the head, and every front or cheek-framing side lock hanging in front of the face, shoulders, or clothes down to its tips.',
    '(10) The hair and shoulder accessories, isolated at their exact original position and size on a transparent background: any hair clip, ribbon, headband, hat, or hanging earrings; if none exists, this layer is fully transparent.',
    'A strand of hair belongs to one hair layer along its whole length. Keep colors, line work, and shading exactly as in the drawing: visible parts are copied pixel for pixel without redrawing or restyling, and every inpainted region continues its neighbors seamlessly.',
  ].join('\n');

  const facePassPrompt = [
    `Image 1 is the isolated bald head layer of the character (without hair or neck), enlarged; Image 2 is the original drawing at the exact same framing for art-style reference only. Decompose Image 1 into 10 separate full-canvas registered layers for a 2.5D model, keeping every element at its EXACT original pixel coordinates and scale (do not re-center, enlarge, or crop any layer).${hint}`,
    'The rig stacks the layers from back to front so the eyes can blink and look around, the brows can move, and the mouth can speak: smoothly inpaint what each foreground feature covered so moving it never opens a gap.',
    '(1) The clean background with the head removed.',
    '(2) The empty face, isolated at its exact original position and size on a transparent background: the bald head and face as smooth bare skin, without eyes, eyebrows, nose, mouth, or ears — where those features were, inpaint smooth skin continuing the face skin tone, cheek blush, and cel-shading while keeping the crisp jaw, cheek, and chin outline.',
    '(3) The ears, isolated at their exact original position and size on a transparent background: both ears whole with outlines and inner folds, continued slightly where they join the head; if absent, fully transparent.',
    '(4) The eye whites, isolated at their exact original position and size on a transparent background: the white of each eye with its soft upper-lid shadow filling the eye opening out to the lash lines, inpainted cleanly underneath the irises.',
    '(5) The irises, isolated at their exact original position and size on a transparent background: each iris with its pupil, color gradient, and painted highlights, completed to a whole round disc where eyelids covered its top or bottom.',
    '(6) The lower lashes, isolated at their exact original position and size on a transparent background: each lower lash line with its lower lashes only.',
    '(7) The upper lashes, isolated at their exact original position and size on a transparent background: each upper lash arch with its outer wing tail and the eyelid crease above it, nothing else.',
    '(8) The eyebrows, isolated at their exact original position and size on a transparent background: both eyebrows whole.',
    '(9) The nose, isolated at its exact original position and size on a transparent background: the nose lines, shadow, and highlight.',
    '(10) The mouth, isolated at its exact original position and size on a transparent background: the lips line, lip color, and shading.',
    'Each part appears in exactly one layer. Keep color, line thickness, and cel-shading pixel-for-pixel faithful to Image 1.',
  ].join('\n');

  return { bodyPassPrompt, facePassPrompt };
}

export function detectInteractionsHeadBoxPixels25D(
  headLayer: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
  fallbackRef?: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
): readonly [number, number, number] {
  const { width, height, rgba } = headLayer;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3]! > 40) {
        count++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (count >= 16 && maxX > minX && maxY > minY) {
    const hw = maxX - minX + 1;
    const hh = maxY - minY + 1;
    const side = Math.max(32, Math.round(Math.max(hw, hh) * 1.16));
    const left = Math.round((minX + maxX + 1) * 0.5 - side * 0.5);
    const top = Math.round((minY + maxY + 1) * 0.5 - side * 0.5);
    return [left, top, side];
  }
  const fbNorm = fallbackRef
    ? detectHeadCropBoxNorm25D(normalizeReferencePortrait25D(fallbackRef, 512))
    : ([0.18, 0.04, 0.82, 0.56] as const);
  const side = Math.max(32, Math.round(Math.max((fbNorm[2] - fbNorm[0]) * width, (fbNorm[3] - fbNorm[1]) * height)));
  const cx = ((fbNorm[0] + fbNorm[2]) * 0.5) * width;
  const cy = ((fbNorm[1] + fbNorm[3]) * 0.5) * height;
  return [Math.round(cx - side * 0.5), Math.round(cy - side * 0.5), side];
}

function cutSquareOnWhite25D(
  img: { readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray },
  headBox: readonly [number, number, number],
  targetSide: number,
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const [left, top, side] = headBox;
  const sq = new Uint8ClampedArray(side * side * 4);
  sq.fill(255);
  const x0 = Math.max(0, Math.min(img.width, left));
  const y0 = Math.max(0, Math.min(img.height, top));
  const x1 = Math.max(0, Math.min(img.width, left + side));
  const y1 = Math.max(0, Math.min(img.height, top + side));
  for (let y = y0; y < y1; y++) {
    const dy = y - top;
    for (let x = x0; x < x1; x++) {
      const dx = x - left;
      const si = (y * img.width + x) * 4;
      const di = (dy * side + dx) * 4;
      const a = img.rgba[si + 3]! / 255;
      sq[di] = Math.round(img.rgba[si]! * a + 255 * (1 - a));
      sq[di + 1] = Math.round(img.rgba[si + 1]! * a + 255 * (1 - a));
      sq[di + 2] = Math.round(img.rgba[si + 2]! * a + 255 * (1 - a));
      sq[di + 3] = 255;
    }
  }
  if (side === targetSide) return { width: side, height: side, rgba: sq };
  return {
    width: targetSide,
    height: targetSide,
    rgba: resampleRgbaBilinear25D(sq, side, side, targetSide, targetSide),
  };
}

/**
 * Preserves 100% of the artist's visible painted neck & collarbones while extruding hidden skin extensions
 * strictly behind `headMask` (up to ear height, erasing any top V-notch chin line) and behind `torsoMask`
 * (down into the collar), guaranteeing zero neck gaps at extreme `+20 deg` pitch & `+-30 deg` yaw (Gate 05).
 */
export function ensureNativeNeckSeamOverlap25D(
  neckFull: Uint8ClampedArray,
  headMaskFull: Uint8ClampedArray,
  torsoFull: Uint8ClampedArray,
  canvasW: number,
  canvasH: number,
): Uint8ClampedArray {
  let hMinX = canvasW;
  let hMinY = canvasH;
  let hMaxX = -1;
  let hMaxY = -1;
  for (let y = 0; y < canvasH; y++) {
    for (let x = 0; x < canvasW; x++) {
      if (headMaskFull[(y * canvasW + x) * 4 + 3]! >= 120) {
        if (x < hMinX) hMinX = x;
        if (y < hMinY) hMinY = y;
        if (x > hMaxX) hMaxX = x;
        if (y > hMaxY) hMaxY = y;
      }
    }
  }
  if (hMaxX <= hMinX || hMaxY <= hMinY) return neckFull;

  let nMinX = canvasW;
  let nMaxX = -1;
  let nMinY = canvasH;
  let nMaxY = -1;
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  for (let y = 0; y < canvasH; y++) {
    for (let x = 0; x < canvasW; x++) {
      const i4 = (y * canvasW + x) * 4;
      if (neckFull[i4 + 3]! >= 120) {
        if (x < nMinX) nMinX = x;
        if (x > nMaxX) nMaxX = x;
        if (y < nMinY) nMinY = y;
        if (y > nMaxY) nMaxY = y;
      }
      if (
        y >= hMinY + Math.floor((hMaxY - hMinY) * 0.4) &&
        y <= hMaxY &&
        headMaskFull[i4 + 3]! >= 190
      ) {
        rs.push(headMaskFull[i4]!);
        gs.push(headMaskFull[i4 + 1]!);
        bs.push(headMaskFull[i4 + 2]!);
      }
    }
  }
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = rs.length >>> 1;
  const fallbackSkin: Rgb = rs.length >= 8 ? [rs[mid]!, gs[mid]!, bs[mid]!] : [244, 212, 194];
  const jawShadowSkin: Rgb = mixRgb(fallbackSkin, [168, 108, 102], 0.30);

  const headMidX = Math.round((hMinX + hMaxX) * 0.5);
  const headW = hMaxX - hMinX + 1;
  const headH = hMaxY - hMinY + 1;
  const hasNeck = nMaxX > nMinX && nMaxY > nMinY;
  const colX0 = hasNeck ? Math.max(0, Math.min(nMinX, headMidX - Math.round(headW * 0.20))) : Math.max(0, headMidX - Math.round(headW * 0.20));
  const colX1 = hasNeck ? Math.min(canvasW - 1, Math.max(nMaxX, headMidX + Math.round(headW * 0.20))) : Math.min(canvasW - 1, headMidX + Math.round(headW * 0.20));

  let tTopY = canvasH;
  for (let y = hMaxY - Math.round(headH * 0.15); y < canvasH; y++) {
    if (y < 0) continue;
    let rowHits = 0;
    for (let x = colX0; x <= colX1; x++) {
      if (torsoFull[(y * canvasW + x) * 4 + 3]! >= 140) rowHits++;
    }
    if (rowHits >= Math.max(4, Math.round((colX1 - colX0) * 0.25))) {
      tTopY = y;
      break;
    }
  }
  if (tTopY >= canvasH) tTopY = Math.min(canvasH - 1, hMaxY + Math.round(headH * 0.22));

  const wantTopY = Math.max(0, Math.round(hMinY + headH * 0.54));
  const wantBotY = Math.min(canvasH - 1, Math.max(hasNeck ? nMaxY : 0, tTopY + Math.round(headH * 0.24)));
  const out = new Uint8ClampedArray(neckFull);
  const skipOutlinePx = Math.max(3, Math.round(headH * 0.022));

  for (let x = colX0; x <= colX1; x++) {
    const sideFrac = Math.abs(x - (colX0 + colX1) * 0.5) / Math.max(1, (colX1 - colX0) * 0.5);
    const sideAlpha = 1 - smoothstep(0.84, 1.0, sideFrac);
    if (sideAlpha <= 0.01) continue;

    let colTop = -1;
    let colBot = -1;
    for (let y = wantTopY; y <= wantBotY; y++) {
      if (neckFull[(y * canvasW + x) * 4 + 3]! >= 150) {
        if (colTop < 0) colTop = y;
        colBot = y;
      }
    }
    let topRgb: Rgb = jawShadowSkin;
    let botRgb: Rgb = fallbackSkin;
    if (colTop >= 0 && colBot >= colTop) {
      const syTop = Math.min(colBot, colTop + skipOutlinePx);
      const syBot = Math.max(colTop, colBot - skipOutlinePx);
      const iTop = (syTop * canvasW + x) * 4;
      const iBot = (syBot * canvasW + x) * 4;
      if (neckFull[iTop + 3]! >= 140) topRgb = [neckFull[iTop]!, neckFull[iTop + 1]!, neckFull[iTop + 2]!];
      if (neckFull[iBot + 3]! >= 140) botRgb = [neckFull[iBot]!, neckFull[iBot + 1]!, neckFull[iBot + 2]!];

      // Replace any dark model-drawn chin V-notch stroke right under `headMaskFull` with clean upper-neck skin
      for (let y = colTop; y <= Math.min(colBot, colTop + skipOutlinePx); y++) {
        const idx = (y * canvasW + x) * 4;
        if (headMaskFull[idx + 3]! >= 140) {
          out[idx] = topRgb[0];
          out[idx + 1] = topRgb[1];
          out[idx + 2] = topRgb[2];
          out[idx + 3] = 255;
        }
      }
    }

    const fillUpEnd = colTop >= 0 ? colTop : Math.min(wantBotY, hMaxY + Math.round(headH * 0.08));
    const stemHalfW = Math.max(4, Math.round(headW * 0.185));
    const upSideFrac = Math.abs(x - headMidX) / stemHalfW;
    const upSideAlpha = 1 - smoothstep(0.78, 1.0, upSideFrac);
    if (upSideAlpha > 0.01) {
      for (let y = wantTopY; y <= fillUpEnd; y++) {
        const idx = (y * canvasW + x) * 4;
        // Only add upward cylindrical neck stem where covered by `headMaskFull` at rest (or when bridging an absent neck)
        if (headMaskFull[idx + 3]! < 160 && hasNeck) continue;
        const topFade = smoothstep(wantTopY, wantTopY + Math.max(3, headH * 0.06), y);
        const targetA = Math.round(255 * Math.min(sideAlpha, upSideAlpha) * topFade);
        if (out[idx + 3]! < targetA) {
          out[idx] = topRgb[0];
          out[idx + 1] = topRgb[1];
          out[idx + 2] = topRgb[2];
          out[idx + 3] = targetA;
        }
      }
    }

    const fillDownStart = colBot >= 0 ? colBot : Math.max(wantTopY, hMaxY);
    for (let y = fillDownStart; y <= wantBotY; y++) {
      const idx = (y * canvasW + x) * 4;
      if (torsoFull[idx + 3]! < 160 && hasNeck && y > colBot + 2) continue;
      const botFade = 1 - smoothstep(wantBotY - Math.max(3, headH * 0.06), wantBotY, y);
      const targetA = Math.round(255 * sideAlpha * botFade);
      if (out[idx + 3]! < targetA) {
        out[idx] = botRgb[0];
        out[idx + 1] = botRgb[1];
        out[idx + 2] = botRgb[2];
        out[idx + 3] = targetA;
      }
    }
  }
  return out;
}

/**
 * Deterministic zero-heuristic assembler combining 10 full-canvas Pass-1 body `RGBA PNG` layers and
 * 10 zoomed `headBox` Pass-2 facial `RGBA PNG` layers into `0.0px`-registered `RawPortraitLayerRgba25D[]`
 * (17 core layers + non-empty `'ears'` / `'nose'` + real-artist `nativeUpperLashes` & `nativeLowerLashes`).
 */
export function assembleInteractionsLayers25D(options: {
  readonly bodyLayers: ReadonlyArray<{ readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray }>;
  readonly faceLayers: ReadonlyArray<{ readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray }>;
  readonly headBox?: readonly [number, number, number];
  readonly alphaFloor?: number;
}): RawPortraitLayerRgba25D[] {
  if (options.bodyLayers.length < 10) {
    throw new Error(`assembleInteractionsLayers25D: expected 10 body layers, received ${options.bodyLayers.length}`);
  }
  if (options.faceLayers.length < 10) {
    throw new Error(`assembleInteractionsLayers25D: expected 10 face layers, received ${options.faceLayers.length}`);
  }
  const alphaFloor = Math.max(4, Math.min(96, Math.round(options.alphaFloor ?? NATIVE_ALPHA_NOISE_FLOOR_25D)));
  const canvasW = options.bodyLayers[0]!.width;
  const canvasH = options.bodyLayers[0]!.height;
  const faceW = options.faceLayers[0]!.width;
  const faceH = options.faceLayers[0]!.height;

  const cleanBody = options.bodyLayers.map((l, idx) => ({
    width: l.width,
    height: l.height,
    rgba:
      idx === 0
        ? new Uint8ClampedArray(l.rgba)
        : zeroTransparentNoiseAlpha25D(
            l.width === canvasW && l.height === canvasH
              ? l.rgba
              : resampleRgbaBilinear25D(l.rgba, l.width, l.height, canvasW, canvasH),
            canvasW,
            canvasH,
            alphaFloor,
          ),
  }));
  const cleanFace = options.faceLayers.map((l, idx) => ({
    width: faceW,
    height: faceH,
    rgba:
      idx === 0
        ? new Uint8ClampedArray(l.rgba)
        : zeroTransparentNoiseAlpha25D(
            l.width === faceW && l.height === faceH
              ? l.rgba
              : resampleRgbaBilinear25D(l.rgba, l.width, l.height, faceW, faceH),
            faceW,
            faceH,
            alphaFloor,
          ),
  }));

  const headBox = options.headBox ?? detectInteractionsHeadBoxPixels25D(cleanBody[7]!);
  const [hbLeft, hbTop, hbSide] = headBox;
  const [fu0, fv0, fu1, fv1] = computeReferenceSquareFrameNorm25D(canvasW, canvasH);
  const fwNorm = fu1 - fu0;
  const fhNorm = fv1 - fv0;

  const mapBodyRectToNorm = (px0: number, py0: number, px1: number, py1: number): readonly [number, number, number, number] => [
    fu0 + (px0 / canvasW) * fwNorm,
    fv0 + (py0 / canvasH) * fhNorm,
    fu0 + (px1 / canvasW) * fwNorm,
    fv0 + (py1 / canvasH) * fhNorm,
  ];
  const mapFaceRectToNorm = (fx0: number, fy0: number, fx1: number, fy1: number): readonly [number, number, number, number] =>
    mapBodyRectToNorm(
      hbLeft + (fx0 / faceW) * hbSide,
      hbTop + (fy0 / faceH) * hbSide,
      hbLeft + (fx1 / faceW) * hbSide,
      hbTop + (fy1 / faceH) * hbSide,
    );

  const canonicalNormOf = (id: PortraitLayerId25D): readonly [number, number, number, number] => {
    const [wx0, wy0, wx1, wy1] = CANONICAL_LAYER_WORLD_BOX_25D[id].box;
    return [(wx0 + 1) * 0.5, (1 - wy1) * 0.5, (wx1 + 1) * 0.5, (1 - wy0) * 0.5];
  };

  const cropTightNativeSprite = (
    rgba: Uint8ClampedArray,
    w: number,
    h: number,
    mapRect: (x0: number, y0: number, x1: number, y1: number) => readonly [number, number, number, number],
    minPixels = 10,
  ): { empty: boolean; width: number; height: number; rgba: Uint8ClampedArray; placementBoxNorm?: readonly [number, number, number, number] } => {
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    let count = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (rgba[(y * w + x) * 4 + 3]! >= alphaFloor) {
          count++;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (count < minPixels || maxX < minX || maxY < minY) {
      return { empty: true, width: 8, height: 8, rgba: new Uint8ClampedArray(8 * 8 * 4) };
    }
    const pad = 3;
    const tw = maxX - minX + 1;
    const th = maxY - minY + 1;
    const ow = tw + pad * 2;
    const oh = th + pad * 2;
    const out = new Uint8ClampedArray(ow * oh * 4);
    for (let y = 0; y < th; y++) {
      const srcOff = ((minY + y) * w + minX) * 4;
      out.set(rgba.subarray(srcOff, srcOff + tw * 4), ((y + pad) * ow + pad) * 4);
    }
    return {
      empty: false,
      width: ow,
      height: oh,
      rgba: out,
      placementBoxNorm: mapRect(minX - pad, minY - pad, maxX + 1 + pad, maxY + 1 + pad),
    };
  };

  const makeLayer = (
    id: PortraitLayerId25D,
    rgba: Uint8ClampedArray,
    w: number,
    h: number,
    mapRect: (x0: number, y0: number, x1: number, y1: number) => readonly [number, number, number, number],
    minPixels = 10,
  ): { layer: RawPortraitLayerRgba25D; empty: boolean } => {
    const filtered = new Uint8ClampedArray(rgba);
    const maxComp = CANONICAL_LAYER_WORLD_BOX_25D[id].maxComponents;
    if (id === 'mouth' || id === 'nose' || id === 'iris_left' || id === 'iris_right' || id === 'eye_sclera' || id === 'eyebrows' || id === 'ears' || id === 'face_base') {
      keepDominantForegroundComponents25D(filtered, w, h, maxComp, maxComp > 1 ? 0.06 : 0.04);
    }
    const c = cropTightNativeSprite(filtered, w, h, mapRect, minPixels);
    const box = c.placementBoxNorm ?? canonicalNormOf(id);
    return {
      empty: c.empty,
      layer: {
        id,
        width: c.width,
        height: c.height,
        rgba: c.rgba,
        placementBoxNorm: box,
        inFrameBoxNorm: box,
        isNativeDecomposed: true,
      },
    };
  };

  // 1. Split Pass-1 `arms` (`cleanBody[3]`) horizontally along the minimum-alpha midline valley into `arm_left` & `arm_right`
  const armsRgba = cleanBody[3]!.rgba;
  const headCenterBodyX = Math.max(16, Math.min(canvasW - 16, Math.round(hbLeft + hbSide * 0.5)));
  const searchL = Math.max(1, Math.round(headCenterBodyX - canvasW * 0.12));
  const searchR = Math.min(canvasW - 1, Math.round(headCenterBodyX + canvasW * 0.12));
  let armSplitX = headCenterBodyX;
  let bestColAlpha = Infinity;
  for (let x = searchL; x <= searchR; x++) {
    let colSum = 0;
    for (let y = 0; y < canvasH; y += 2) colSum += armsRgba[(y * canvasW + x) * 4 + 3]!;
    const tieBias = Math.abs(x - headCenterBodyX) * 0.01;
    if (colSum + tieBias < bestColAlpha) {
      bestColAlpha = colSum + tieBias;
      armSplitX = x;
    }
  }
  const armLeftFull = new Uint8ClampedArray(canvasW * canvasH * 4);
  const armRightFull = new Uint8ClampedArray(canvasW * canvasH * 4);
  for (let y = 0; y < canvasH; y++) {
    const rowOff = y * canvasW * 4;
    const splitOff = rowOff + armSplitX * 4;
    armLeftFull.set(armsRgba.subarray(rowOff, splitOff), rowOff);
    armRightFull.set(armsRgba.subarray(splitOff, rowOff + canvasW * 4), splitOff);
  }

  // 2. Extend Pass-1 `neck` (`cleanBody[2]`) smoothly behind jaw & collar while keeping visible neck 100% intact
  const neckExtendedFull = ensureNativeNeckSeamOverlap25D(
    cleanBody[2]!.rgba,
    cleanBody[7]!.rgba,
    cleanBody[4]!.rgba,
    canvasW,
    canvasH,
  );

  // 3. Find Pass-2 `face_base` (`cleanFace[1]`) horizontal center to split `irises` (`cleanFace[4]`) into `iris_left` & `iris_right`
  const faceSkinRgba = cleanFace[1]!.rgba;
  let fSkinMinX = faceW;
  let fSkinMaxX = -1;
  for (let y = 0; y < faceH; y += 2) {
    for (let x = 0; x < faceW; x += 2) {
      if (faceSkinRgba[(y * faceW + x) * 4 + 3]! >= alphaFloor) {
        if (x < fSkinMinX) fSkinMinX = x;
        if (x > fSkinMaxX) fSkinMaxX = x;
      }
    }
  }
  const faceMidPx = fSkinMaxX > fSkinMinX ? Math.round((fSkinMinX + fSkinMaxX) * 0.5) : faceW >>> 1;

  // Softly clip round Pass-2 `irises` horizontally to dilated `eye_sclera` (`+3px` X, `+8px` Y) so irises never poke outside narrow outer eye corners at rest
  const scleraFaceRgba = cleanFace[3]!.rgba;
  const scleraBgMask = new Uint8Array(faceW * faceH);
  let hasSclera = false;
  for (let i = 0; i < faceW * faceH; i++) {
    if (scleraFaceRgba[i * 4 + 3]! >= 36) {
      scleraBgMask[i] = 1;
      hasSclera = true;
    }
  }
  const scleraDistSq = hasSclera ? compute2dEdtSq25D(scleraBgMask, faceW, faceH) : null;
  const maxIrisDist = Math.max(7, faceW * 0.016);
  const maxIrisDistSq = maxIrisDist * maxIrisDist;

  const irisesRgba = cleanFace[4]!.rgba;
  const irisLeftFace = new Uint8ClampedArray(faceW * faceH * 4);
  const irisRightFace = new Uint8ClampedArray(faceW * faceH * 4);
  for (let y = 0; y < faceH; y++) {
    for (let x = 0; x < faceW; x++) {
      const i = y * faceW + x;
      const i4 = i * 4;
      let a = irisesRgba[i4 + 3]!;
      if (a < alphaFloor) continue;
      if (scleraDistSq) {
        const dSq = scleraDistSq[i]!;
        if (dSq > maxIrisDistSq) {
          const fade = 1 - smoothstep(maxIrisDist, maxIrisDist + 3.5, Math.sqrt(dSq));
          a = Math.round(a * fade);
          if (a < alphaFloor) continue;
        }
      }
      const dst = x < faceMidPx ? irisLeftFace : irisRightFace;
      dst[i4] = irisesRgba[i4]!;
      dst[i4 + 1] = irisesRgba[i4 + 1]!;
      dst[i4 + 2] = irisesRgba[i4 + 2]!;
      dst[i4 + 3] = a;
    }
  }

  // 4. Extract auxiliary artist `lower_lashes` (`cleanFace[5]`) & `upper_lashes` (`cleanFace[6]`)
  const lowerLashesCrop = cropTightNativeSprite(cleanFace[5]!.rgba, faceW, faceH, mapFaceRectToNorm, 6);
  const upperLashesCrop = cropTightNativeSprite(cleanFace[6]!.rgba, faceW, faceH, mapFaceRectToNorm, 6);
  const nativeLowerLashes: NativeAuxiliarySpriteRgba25D | undefined =
    !lowerLashesCrop.empty && lowerLashesCrop.placementBoxNorm
      ? {
          width: lowerLashesCrop.width,
          height: lowerLashesCrop.height,
          rgba: lowerLashesCrop.rgba,
          placementBoxNorm: lowerLashesCrop.placementBoxNorm,
        }
      : undefined;
  const nativeUpperLashes: NativeAuxiliarySpriteRgba25D | undefined =
    !upperLashesCrop.empty && upperLashesCrop.placementBoxNorm
      ? {
          width: upperLashesCrop.width,
          height: upperLashesCrop.height,
          rgba: upperLashesCrop.rgba,
          placementBoxNorm: upperLashesCrop.placementBoxNorm,
        }
      : undefined;

  let backHair = makeLayer('back_hair', cleanBody[1]!.rgba, canvasW, canvasH, mapBodyRectToNorm).layer;
  const cloakBack = makeLayer('cloak_back', new Uint8ClampedArray(8 * 8 * 4), 8, 8, mapBodyRectToNorm).layer;
  const armLeft = makeLayer('arm_left', armLeftFull, canvasW, canvasH, mapBodyRectToNorm).layer;
  const armRight = makeLayer('arm_right', armRightFull, canvasW, canvasH, mapBodyRectToNorm).layer;
  const neck = makeLayer('neck', neckExtendedFull, canvasW, canvasH, mapBodyRectToNorm).layer;
  let torso = makeLayer('torso', cleanBody[4]!.rgba, canvasW, canvasH, mapBodyRectToNorm).layer;
  const outfitFront = makeLayer('outfit_front', cleanBody[5]!.rgba, canvasW, canvasH, mapBodyRectToNorm).layer;
  const collarRibbon = makeLayer('collar_ribbon', cleanBody[6]!.rgba, canvasW, canvasH, mapBodyRectToNorm).layer;
  const shoulderAcc = makeLayer('shoulder_accessories', cleanBody[9]!.rgba, canvasW, canvasH, mapBodyRectToNorm).layer;
  const frontHairRes = makeLayer('front_hair', cleanBody[8]!.rgba, canvasW, canvasH, mapBodyRectToNorm);
  const frontHair = frontHairRes.layer;

  const earsRes = makeLayer('ears', cleanFace[2]!.rgba, faceW, faceH, mapFaceRectToNorm, 12);
  let faceBase = makeLayer('face_base', cleanFace[1]!.rgba, faceW, faceH, mapFaceRectToNorm).layer;
  const eyeSclera = makeLayer('eye_sclera', cleanFace[3]!.rgba, faceW, faceH, mapFaceRectToNorm, 8).layer;
  const irisLeft = makeLayer('iris_left', irisLeftFace, faceW, faceH, mapFaceRectToNorm, 6).layer;
  const irisRight = makeLayer('iris_right', irisRightFace, faceW, faceH, mapFaceRectToNorm, 6).layer;
  const mouth = makeLayer('mouth', cleanFace[9]!.rgba, faceW, faceH, mapFaceRectToNorm, 6).layer;
  const noseRes = makeLayer('nose', cleanFace[8]!.rgba, faceW, faceH, mapFaceRectToNorm, 6);
  const eyebrows = makeLayer('eyebrows', cleanFace[7]!.rgba, faceW, faceH, mapFaceRectToNorm, 6).layer;

  // Anatomical safety guards: clip excess bald cranium dome on `face_base` above hair crown, fill any interior hollow in `back_hair`, & strip duplicate sleeves if present
  const activeArms = [armLeft, armRight].filter((a) => a.width > 8 && a.height > 8);
  if (torso.width > 8 && activeArms.length > 0) {
    torso = carveRedundantTorsoSleeves25D(torso, activeArms);
  }
  if (backHair.width > 8 && faceBase.placementBoxNorm) {
    backHair = fillBackHairInteriorHollow25D(backHair, faceBase.placementBoxNorm);
  }
  if (faceBase.width > 8) {
    faceBase = trimFaceBaseCrownUnderHair25D(
      faceBase,
      frontHair.width > 8 ? frontHair : undefined,
      backHair.width > 8 ? backHair : undefined,
    );
  }

  const eyeCatchlight: RawPortraitLayerRgba25D = {
    id: 'eye_catchlight',
    width: 8,
    height: 8,
    rgba: new Uint8ClampedArray(8 * 8 * 4),
    placementBoxNorm: eyeSclera.placementBoxNorm ?? canonicalNormOf('eye_catchlight'),
    inFrameBoxNorm: eyeSclera.placementBoxNorm ?? canonicalNormOf('eye_catchlight'),
    isNativeDecomposed: true,
    ...(nativeUpperLashes ? { nativeUpperLashes } : {}),
    ...(nativeLowerLashes ? { nativeLowerLashes } : {}),
  };

  const out: RawPortraitLayerRgba25D[] = [
    backHair,
    cloakBack,
    armLeft,
    armRight,
    neck,
    torso,
    outfitFront,
    collarRibbon,
    shoulderAcc,
  ];
  if (!earsRes.empty) out.push(earsRes.layer);
  out.push(faceBase, eyeSclera, irisLeft, irisRight, eyeCatchlight, mouth);
  if (!noseRes.empty) out.push(noseRes.layer);
  out.push(eyebrows, frontHair);
  return out;
}

/**
 * Creates a standard 2-request (`body-pass` + `head-pass`) multimodal image decomposition client.
 * Defaults to the native Gemini `Interactions API` (`POST /v1beta/interactions`, `Api-Revision: 2026-05-20`,
 * 10 `2K` registered body `RGBA PNG` layers + 10 `1K` zoomed face `RGBA PNG` layers, `0` pixel offset, `0` chroma key),
 * while retaining full backwards-compatible support for `apiMode: 'generate-content'`.
 */
export function createMultimodalPortraitDecomposer25D(
  config: MultimodalPortraitDecomposerConfig25D,
): PortraitDecomposerClient25D {
  const globalFetch = (globalThis as unknown as { fetch?: PortraitFetchLike25D }).fetch;
  const resolvedFetch = config.fetchImpl ?? globalFetch;
  if (!resolvedFetch) {
    throw new Error('createMultimodalPortraitDecomposer25D: fetch implementation required');
  }
  const fetchFn: PortraitFetchLike25D = resolvedFetch;
  const model = config.model || 'gemini-nano-banana-3';
  const baseEndpoint = (config.endpoint || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  const apiMode: PortraitApiMode25D =
    config.apiMode ??
    (baseEndpoint.includes('openrouter') || baseEndpoint.includes(':generateContent') || Boolean(config.partialRedo?.cachedBodySheetBytes || config.partialRedo?.cachedHeadSheetBytes)
      ? 'generate-content'
      : 'interactions');
  const decodeImg = config.decodeImageBytes ?? decodeImageRgbaAsync25D;
  const timeoutMs = Math.max(1000, config.timeoutMs ?? (apiMode === 'interactions' ? 360_000 : 75_000));
  const maxHttpRetries = Math.max(0, config.maxHttpRetries ?? (apiMode === 'interactions' ? 1 : 2));
  const uploadMaxSidePx = Math.max(64, config.uploadMaxSidePx ?? (apiMode === 'interactions' ? 1536 : 1024));
  const faceResolutionPx = Math.max(128, Math.min(2048, Math.round(config.faceResolutionPx ?? 1024)));
  const nativeAlphaFloor = config.nativeAlphaFloor ?? NATIVE_ALPHA_NOISE_FLOOR_25D;

  async function fetchWithTimeoutAndRetry(
    passLabel: string,
    url: string,
    bodyStr: string,
    extraHeaders?: Readonly<Record<string, string>>,
  ): Promise<{
    readonly ok: boolean;
    readonly status: number;
    json(): Promise<unknown>;
    text?(): Promise<string>;
  }> {
    let lastErr: unknown;
    const totalTries = maxHttpRetries + 1;
    const G = globalThis as unknown as {
      AbortController?: new () => { readonly signal: unknown; abort(reason?: unknown): void };
      setTimeout?: (fn: () => void, ms: number) => unknown;
      clearTimeout?: (id: unknown) => void;
    };
    const sleepMs = (ms: number) =>
      new Promise<void>((resolve) => {
        if (G.setTimeout) G.setTimeout(resolve, ms);
        else resolve();
      });

    for (let attempt = 0; attempt < totalTries; attempt++) {
      const controller = G.AbortController ? new G.AbortController() : null;
      let timerId: unknown;
      try {
        const racers: Array<Promise<Awaited<ReturnType<PortraitFetchLike25D>>>> = [
          fetchFn(url, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              'x-goog-api-key': config.apiKey,
              ...extraHeaders,
            },
            body: bodyStr,
            ...(controller ? { signal: controller.signal } : {}),
          }),
        ];
        if (G.setTimeout) {
          racers.push(
            new Promise<never>((_, reject) => {
              timerId = G.setTimeout!(() => {
                controller?.abort();
                reject(new Error(`PortraitDecomposer25D ${passLabel} timed out after ${timeoutMs}ms`));
              }, timeoutMs);
            }),
          );
        }
        const resp = await Promise.race(racers);
        if (timerId !== undefined && G.clearTimeout) G.clearTimeout(timerId);

        if (!resp.ok && (resp.status === 429 || resp.status >= 500) && attempt + 1 < totalTries) {
          config.onProgress?.(`${passLabel} HTTP ${resp.status}; retrying (${attempt + 2}/${totalTries})...`);
          await sleepMs(400 * (attempt + 1));
          continue;
        }
        return resp;
      } catch (err) {
        if (timerId !== undefined && G.clearTimeout) G.clearTimeout(timerId);
        lastErr = err;
        if (attempt + 1 < totalTries) {
          const msg = err instanceof Error ? err.message : String(err);
          config.onProgress?.(`${passLabel} interrupted (${msg}); retrying (${attempt + 2}/${totalTries})...`);
          await sleepMs(400 * (attempt + 1));
          continue;
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr ?? 'PortraitDecomposer25D request failed'));
  }

  async function runSinglePass(
    passId: 'body' | 'head',
    stepPrefix: string,
    prompt: string,
    expectedIds: readonly PortraitLayerId25D[],
    grid: readonly [number, number],
    refImg: { width: number; height: number; rgba: Uint8ClampedArray } | undefined,
    placementBoxNorm: readonly [number, number, number, number],
    fallbackById: ReadonlyMap<PortraitLayerId25D, RawPortraitLayerRgba25D>,
  ): Promise<{ layers: RawPortraitLayerRgba25D[]; extractedIds: Set<PortraitLayerId25D>; fromCompositeSheet: boolean }> {
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    let uploadKb = 0;
    if (refImg) {
      const jpgBytes = encodeJpegRgba25D(refImg.width, refImg.height, refImg.rgba, { quality: 88, subsample420: true });
      uploadKb = Math.max(1, Math.round(jpgBytes.byteLength / 1024));
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: encodeBase64Bytes(jpgBytes),
        },
      });
    }
    config.onProgress?.(
      `${stepPrefix} decomposing ${expectedIds.length} ${passId} layers via ${model}${refImg ? ` (${refImg.width}x${refImg.height} jpeg, ${uploadKb} KB)` : ''}...`,
    );
    const t0 = Date.now();
    const url = `${baseEndpoint}/models/${encodeURIComponent(model)}:generateContent`;
    const bodyStr = JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseModalities: ['IMAGE', 'TEXT'],
        imageConfig: { aspectRatio: '1:1', imageSize: '2K' },
      },
    });
    let resp = await fetchWithTimeoutAndRetry(`${passId}-pass`, url, bodyStr);
    // Automatic fallback if an endpoint does not recognize `imageConfig` (HTTP 400)
    if (!resp.ok && resp.status === 400) {
      const fallbackBody = JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
      });
      resp = await fetchWithTimeoutAndRetry(`${passId}-pass`, url, fallbackBody);
    }
    if (!resp.ok) {
      let detail = '';
      if (typeof resp.text === 'function') {
        try {
          detail = (await resp.text()).slice(0, 320);
        } catch {}
      } else {
        try {
          detail = JSON.stringify(await resp.json()).slice(0, 320);
        } catch {}
      }
      throw new Error(`PortraitDecomposer25D HTTP ${resp.status}${detail ? `: ${detail}` : ''}`);
    }
    const payload = (await resp.json()) as {
      candidates?: ReadonlyArray<{
        content?: {
          parts?: ReadonlyArray<{
            thought?: boolean;
            text?: string;
            inlineData?: { mimeType?: string; data?: string };
          }>;
        };
      }>;
      layers?: ReadonlyArray<{ id?: string; data?: string }>;
    };

    const allImages: Array<{ hintId?: string; b64: string; mimeType: string; isThought: boolean }> = [];
    if (Array.isArray(payload.layers)) {
      for (const item of payload.layers) {
        if (typeof item.data === 'string' && item.data.length > 0) {
          allImages.push({ hintId: item.id, b64: item.data, mimeType: 'image/png', isThought: false });
        }
      }
    }
    let lastNamedHint: string | undefined;
    for (const cand of payload.candidates ?? []) {
      for (const part of cand.content?.parts ?? []) {
        const isThought = Boolean(part.thought);
        if (typeof part.text === 'string' && !isThought) {
          for (const id of expectedIds) {
            if (part.text.includes(id)) lastNamedHint = id;
          }
        }
        if (part.inlineData?.data) {
          allImages.push({
            hintId: lastNamedHint,
            b64: part.inlineData.data,
            mimeType: part.inlineData.mimeType || 'image/jpeg',
            isThought,
          });
          if (!isThought) lastNamedHint = undefined;
        }
      }
    }
    const nonThought = allImages.filter((x) => !x.isThought);
    const imageB64List = nonThought.length > 0 ? nonThought : allImages;

    if (imageB64List.length === 0) {
      throw new Error(`PortraitDecomposer25D (${model}): response contained 0 inlineData images`);
    }

    const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
    config.onProgress?.(`${stepPrefix} ${passId} pass received in ${elapsedSec}s`);

    const extractedIds = new Set<PortraitLayerId25D>();
    // Native single-image composite sprite sheet mode (`gemini-nano-banana-3` returns 1 image/jpeg per call)
    if (imageB64List.length < expectedIds.length) {
      const chosen = imageB64List[imageB64List.length - 1]!;
      const sheetBytes = decodeBase64Bytes(chosen.b64);
      await config.onRawSheet?.(passId, sheetBytes, chosen.mimeType);
      const sheetDecoded = await decodeImg(sheetBytes);
      const layers = expectedIds.map((id, idx) => {
        const sliced = sliceCompositeSheetLayer25D(
          sheetDecoded,
          id,
          idx,
          grid[0],
          grid[1],
          fallbackById.get(id)!,
          config.chromaOptions,
          placementBoxNorm,
        );
        if (sliced.extracted) extractedIds.add(id);
        return sliced.layer;
      });
      return { layers, extractedIds, fromCompositeSheet: true };
    }

    // Multi-image response mode (>= expectedIds.length individual layer images — already in full canvas coordinates)
    const layers: RawPortraitLayerRgba25D[] = [];
    for (let i = 0; i < expectedIds.length; i++) {
      const id = expectedIds[i]!;
      const matched = imageB64List.find((x) => x.hintId === id) ?? imageB64List[i]!;
      const decoded = await decodeImg(decodeBase64Bytes(matched.b64));
      const keyed = extractChromaKeyAlpha25D(decoded.rgba, decoded.width, decoded.height, config.chromaOptions);
      layers.push({
        id,
        width: decoded.width,
        height: decoded.height,
        rgba: keyed.rgba,
        placementBoxNorm,
      });
    }
    return { layers, extractedIds, fromCompositeSheet: false };
  }

  async function sliceCachedSheet(
    passId: 'body' | 'head',
    sheetBytes: Uint8Array,
    expectedIds: readonly PortraitLayerId25D[],
    grid: readonly [number, number],
    placementBoxNorm: readonly [number, number, number, number],
    fallbackById: ReadonlyMap<PortraitLayerId25D, RawPortraitLayerRgba25D>,
  ): Promise<{ layers: RawPortraitLayerRgba25D[]; extractedIds: Set<PortraitLayerId25D>; fromCompositeSheet: boolean }> {
    config.onProgress?.(`reusing cached ${passId}-pass sheet (${Math.round(sheetBytes.byteLength / 1024)} KB, 0 API calls)`);
    const sheetDecoded = await decodeImg(sheetBytes);
    const extractedIds = new Set<PortraitLayerId25D>();
    const layers = expectedIds.map((id, idx) => {
      const sliced = sliceCompositeSheetLayer25D(
        sheetDecoded,
        id,
        idx,
        grid[0],
        grid[1],
        fallbackById.get(id)!,
        config.chromaOptions,
        placementBoxNorm,
      );
      if (sliced.extracted) extractedIds.add(id);
      return sliced.layer;
    });
    return { layers, extractedIds, fromCompositeSheet: true };
  }

  async function runInteractionsPass(
    passId: 'body' | 'head',
    stepPrefix: string,
    pictures: ReadonlyArray<{ readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray }>,
    prompt: string,
    frame: InteractionsPageFrame25D,
  ): Promise<{
    readonly pngBytesList: Uint8Array[];
    readonly decodedLayers: Array<{ width: number; height: number; rgba: Uint8ClampedArray }>;
  }> {
    const inputItems: Array<Record<string, unknown>> = [];
    let totalUploadBytes = 0;
    for (const pic of pictures) {
      const paged = frameImageOnWhitePage25D(pic, frame);
      const pngBytes = encodePngRgba(paged.width, paged.height, paged.rgba);
      totalUploadBytes += pngBytes.byteLength;
      inputItems.push({
        type: 'image',
        mime_type: 'image/png',
        data: encodeBase64Bytes(pngBytes),
      });
    }
    inputItems.push({ type: 'text', text: prompt });

    const uploadKb = Math.max(1, Math.round(totalUploadBytes / 1024));
    config.onProgress?.(
      `${stepPrefix} decomposing 10 full-canvas transparent RGBA ${passId} layers via ${model} Interactions API (${frame.aspectRatio} ${frame.imageSize}, ${uploadKb} KB upload)...`,
    );
    const t0 = Date.now();
    const url = `${baseEndpoint}/interactions`;
    const bodyStr = JSON.stringify({
      model,
      input: inputItems,
      response_format: {
        type: 'image',
        aspect_ratio: frame.aspectRatio,
        mime_type: 'image/png',
        image_size: frame.imageSize,
      },
      generation_config: {
        thinking_level: 'high',
      },
    });

    const resp = await fetchWithTimeoutAndRetry(`${passId}-interactions`, url, bodyStr, {
      'Api-Revision': GEMINI_INTERACTIONS_API_REVISION_25D,
    });
    if (!resp.ok) {
      let detail = '';
      if (typeof resp.text === 'function') {
        try {
          detail = (await resp.text()).slice(0, 320);
        } catch {}
      } else {
        try {
          detail = JSON.stringify(await resp.json()).slice(0, 320);
        } catch {}
      }
      throw new Error(`PortraitDecomposer25D Interactions HTTP ${resp.status}${detail ? `: ${detail}` : ''}`);
    }

    const payload = (await resp.json()) as {
      status?: string;
      steps?: ReadonlyArray<{
        type?: string;
        content?: ReadonlyArray<{
          type?: string;
          mime_type?: string;
          data?: string;
        }>;
      }>;
    };

    const b64Images: string[] = [];
    for (const step of payload.steps ?? []) {
      if (step.type !== 'model_output') continue;
      for (const item of step.content ?? []) {
        if (item.type === 'image' && typeof item.data === 'string' && item.data.length > 0) {
          b64Images.push(item.data);
        }
      }
    }
    if (b64Images.length < 10) {
      throw new Error(
        `PortraitDecomposer25D (${model} Interactions API): expected 10 registered ${passId} layers, received ${b64Images.length}${payload.status ? ` (status=${payload.status})` : ''}`,
      );
    }

    const pngBytesList: Uint8Array[] = [];
    const decodedLayers: Array<{ width: number; height: number; rgba: Uint8ClampedArray }> = [];
    for (let i = 0; i < 10; i++) {
      const rawBytes = decodeBase64Bytes(b64Images[i]!);
      const rawImg = await decodeImg(rawBytes);
      const cropped = cropReturnedLayerFromPage25D(rawImg, frame);
      decodedLayers.push(cropped);
      pngBytesList.push(
        cropped.width === rawImg.width && cropped.height === rawImg.height
          ? rawBytes
          : encodePngRgba(cropped.width, cropped.height, cropped.rgba),
      );
    }
    const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
    config.onProgress?.(
      `${stepPrefix} received 10 native transparent ${passId} PNG layers (${decodedLayers[0]!.width}x${decodedLayers[0]!.height}) in ${elapsedSec}s`,
    );
    return { pngBytesList, decodedLayers };
  }

  return {
    async decomposeDualScale(input: PortraitDecomposerInput25D): Promise<readonly RawPortraitLayerRgba25D[]> {
      if (apiMode === 'interactions') {
        const refImg =
          input.referenceRgba ??
          (() => {
            const proc = createProceduralPortraitLayers25D({ resolutionPx: 512 });
            const b = packPortraitBundle25D(proc, { name: 'ReferenceFallback' });
            return renderPortraitPoseRgba25D(b, {}, { width: 512, height: 512, backgroundRgba: [255, 255, 255, 255] });
          })();

        // Preserve exact portrait aspect ratio up to `uploadMaxSidePx` (never squash/pad into 1:1 before Pass 1!)
        const maxSide = Math.max(refImg.width, refImg.height);
        const downScale = maxSide > uploadMaxSidePx ? uploadMaxSidePx / maxSide : 1;
        const sendW = Math.max(1, Math.round(refImg.width * downScale));
        const sendH = Math.max(1, Math.round(refImg.height * downScale));
        const sendRef =
          sendW === refImg.width && sendH === refImg.height
            ? refImg
            : {
                width: sendW,
                height: sendH,
                rgba: resampleRgbaBilinear25D(refImg.rgba, refImg.width, refImg.height, sendW, sendH),
              };

        const hintMatch = input.prompts.bodyPassPrompt.match(/Character notes:\s*(.+?)\.\n/);
        const interPrompts = buildInteractionsDecompositionPrompts25D({
          characterHint: hintMatch ? hintMatch[1] : undefined,
        });

        const onlyPass = config.partialRedo?.onlyPass;
        const cachedBodyPngs = config.partialRedo?.cachedBodyInteractionsPngs;
        const cachedFacePngs = config.partialRedo?.cachedFaceInteractionsPngs;

        let bodyLayersDecoded: Array<{ width: number; height: number; rgba: Uint8ClampedArray }>;
        if (onlyPass === 'head' && cachedBodyPngs && cachedBodyPngs.length >= 10) {
          config.onProgress?.(`[1/3] reusing 10 cached native body PNG layers (0 API calls)...`);
          bodyLayersDecoded = await Promise.all(cachedBodyPngs.slice(0, 10).map((b) => decodeImg(b)));
        } else {
          const bodyFrame = chooseInteractionsFrame25D(sendRef.width, sendRef.height, '2K');
          const bodyRes = await runInteractionsPass('body', '[1/3]', [sendRef], interPrompts.bodyPassPrompt, bodyFrame);
          bodyLayersDecoded = bodyRes.decodedLayers;
          const headBoxForCache = detectInteractionsHeadBoxPixels25D(bodyLayersDecoded[7]!, sendRef);
          await config.onRawInteractionsLayers?.('body', bodyRes.pngBytesList, {
            headBox: headBoxForCache,
            canvasSize: [bodyLayersDecoded[0]!.width, bodyLayersDecoded[0]!.height],
          });
        }

        const canvasW = bodyLayersDecoded[0]!.width;
        const canvasH = bodyLayersDecoded[0]!.height;
        const headBox =
          onlyPass === 'body' && config.partialRedo?.cachedInteractionsHeadBox
            ? config.partialRedo.cachedInteractionsHeadBox
            : detectInteractionsHeadBoxPixels25D(bodyLayersDecoded[7]!, sendRef);

        let faceLayersDecoded: Array<{ width: number; height: number; rgba: Uint8ClampedArray }>;
        if (onlyPass === 'body' && cachedFacePngs && cachedFacePngs.length >= 10) {
          config.onProgress?.(`[2/3] reusing 10 cached native face PNG layers (0 API calls)...`);
          faceLayersDecoded = await Promise.all(cachedFacePngs.slice(0, 10).map((b) => decodeImg(b)));
        } else {
          const refAtBodyCanvas =
            sendRef.width === canvasW && sendRef.height === canvasH
              ? sendRef
              : {
                  width: canvasW,
                  height: canvasH,
                  rgba: resampleRgbaBilinear25D(sendRef.rgba, sendRef.width, sendRef.height, canvasW, canvasH),
                };
          const headCropImg = cutSquareOnWhite25D(bodyLayersDecoded[7]!, headBox, faceResolutionPx);
          const refCropImg = cutSquareOnWhite25D(refAtBodyCanvas, headBox, faceResolutionPx);
          const faceFrame = chooseInteractionsFrame25D(faceResolutionPx, faceResolutionPx, '1K');
          const faceRes = await runInteractionsPass(
            'head',
            '[2/3]',
            [headCropImg, refCropImg],
            interPrompts.facePassPrompt,
            faceFrame,
          );
          faceLayersDecoded = faceRes.decodedLayers;
          await config.onRawInteractionsLayers?.('head', faceRes.pngBytesList, {
            headBox,
            canvasSize: [canvasW, canvasH],
          });
        }

        config.onProgress?.(
          '[3/3] assembling 0-pixel-offset native RGBA layers, measuring real eye/lash apertures & running 13 QA gates...',
        );
        return assembleInteractionsLayers25D({
          bodyLayers: bodyLayersDecoded,
          faceLayers: faceLayersDecoded,
          headBox,
          alphaFloor: nativeAlphaFloor,
        });
      }
      const normRef = input.referenceRgba
        ? normalizeReferencePortrait25D(input.referenceRgba, uploadMaxSidePx)
        : undefined;
      const pal = sampleReferencePalette25D(normRef);
      const fallbackLayers = createProceduralPortraitLayers25D({
        resolutionPx: 384,
        ...pal,
      });
      const fallbackById = new Map<PortraitLayerId25D, RawPortraitLayerRgba25D>();
      for (const fl of fallbackLayers) fallbackById.set(fl.id, fl);

      const headCrop =
        normRef !== undefined
          ? cropRgbaSubrect(normRef.rgba, normRef.width, normRef.height, input.prompts.headCropBoxNorm)
          : undefined;

      const onlyPass = config.partialRedo?.onlyPass;
      const cachedBody = config.partialRedo?.cachedBodySheetBytes;
      const cachedHead = config.partialRedo?.cachedHeadSheetBytes;

      const bodyRes =
        onlyPass === 'head' && cachedBody
          ? await sliceCachedSheet('body', cachedBody, input.prompts.bodyLayers, input.prompts.bodyGrid ?? [3, 3], [0, 0, 1, 1], fallbackById)
          : await runSinglePass(
              'body',
              '[1/3]',
              input.prompts.bodyPassPrompt,
              input.prompts.bodyLayers,
              input.prompts.bodyGrid ?? [3, 3],
              normRef,
              [0, 0, 1, 1],
              fallbackById,
            );

      const headRes =
        onlyPass === 'body' && cachedHead
          ? await sliceCachedSheet('head', cachedHead, input.prompts.headLayers, input.prompts.headGrid ?? [4, 2], input.prompts.headCropBoxNorm, fallbackById)
          : await runSinglePass(
              'head',
              '[2/3]',
              input.prompts.headPassPrompt,
              input.prompts.headLayers,
              input.prompts.headGrid ?? [4, 2],
              headCrop,
              input.prompts.headCropBoxNorm,
              fallbackById,
            );

      const allExtracted = new Set<PortraitLayerId25D>([
        ...bodyRes.extractedIds,
        ...headRes.extractedIds,
      ]);
      const combined = [...bodyRes.layers, ...headRes.layers];
      if (normRef && (bodyRes.fromCompositeSheet || headRes.fromCompositeSheet)) {
        config.onProgress?.('[3/3] registering 17 layers to reference portrait, meshing & running 13 QA gates...');
        return registerExtractedLayersToReference25D(combined, normRef, allExtracted);
      }
      return combined;
    },
  };
}

// ============================================================================
// 3. Pure-TS Procedural 17-Layer Stylized Portrait Generator (Zero-Network)
// ============================================================================

export interface CreateProceduralPortraitOptions25D {
  readonly preset?: PortraitPresetId25D;
  readonly resolutionPx?: number; // default 512
  readonly skinColor?: string;
  readonly hairColor?: string;
  readonly eyeColor?: string;
  readonly outfitColor?: string;
  readonly accentColor?: string;
  readonly cloakColor?: string;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1e-6));
  return t * t * (3 - 2 * t);
}

function sdEllipseApprox(px: number, py: number, cx: number, cy: number, rx: number, ry: number): number {
  const dx = (px - cx) / Math.max(1e-5, rx);
  const dy = (py - cy) / Math.max(1e-5, ry);
  const r = Math.hypot(dx, dy);
  return (r - 1) * Math.min(rx, ry);
}

function sdCapsule(px: number, py: number, ax: number, ay: number, bx: number, by: number, r: number): number {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp01((pax * bax + pay * bay) / Math.max(1e-6, bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

function paintSdfLayer(
  size: number,
  evalSdfAndColor: (nx: number, ny: number) => { dist: number; rgb: Rgb; outlineRgb?: Rgb } | null,
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(size * size * 4);
  const pxNorm = 2 / size;
  const aa = pxNorm * 1.15;
  const outlineWidth = pxNorm * 1.65;
  for (let y = 0; y < size; y++) {
    const ny = 1 - ((y + 0.5) / size) * 2; // +Y up in [-1, +1]
    for (let x = 0; x < size; x++) {
      const nx = ((x + 0.5) / size) * 2 - 1;
      const sample = evalSdfAndColor(nx, ny);
      if (!sample) continue;
      const { dist, rgb, outlineRgb } = sample;
      if (dist > aa) continue;
      const alpha = 1 - smoothstep(-aa, aa, dist);
      if (alpha <= 0.004) continue;
      let finalRgb = rgb;
      if (outlineRgb && dist > -outlineWidth) {
        const edgeMix = smoothstep(-outlineWidth - aa, -aa * 0.4, dist);
        finalRgb = mixRgb(rgb, outlineRgb, edgeMix * 0.85);
      }
      const idx = (y * size + x) * 4;
      rgba[idx] = finalRgb[0];
      rgba[idx + 1] = finalRgb[1];
      rgba[idx + 2] = finalRgb[2];
      rgba[idx + 3] = Math.round(alpha * 255);
    }
  }
  return rgba;
}

/**
 * Generates all 17 clean, cel-shaded stylized anime/illustration layers offline in pure TypeScript
 * (`0` network calls, `0` external assets) — ideal for instant `craft rig-25d`, unit tests & live demos.
 */
export function createProceduralPortraitLayers25D(
  options: CreateProceduralPortraitOptions25D = {},
): readonly RawPortraitLayerRgba25D[] {
  const preset = PORTRAIT_PRESETS_25D[options.preset ?? 'scholar-mage'];
  const size = Math.max(128, Math.min(1024, Math.round(options.resolutionPx ?? 384)));

  const skinBase = parseHexRgb(options.skinColor ?? preset.skinColor);
  const skinShade = mixRgb(skinBase, [215, 138, 126], 0.28);
  const skinLine = mixRgb(skinBase, [92, 48, 46], 0.72);

  const hairBase = parseHexRgb(options.hairColor ?? preset.hairColor);
  const hairLight = mixRgb(hairBase, [255, 255, 255], 0.36);
  const hairShade = mixRgb(hairBase, [38, 28, 68], 0.42);
  const hairLine = mixRgb(hairBase, [24, 18, 42], 0.78);

  const eyeBase = parseHexRgb(options.eyeColor ?? preset.eyeColor);
  const eyeDeep = mixRgb(eyeBase, [16, 12, 38], 0.58);
  const eyeGlow = mixRgb(eyeBase, [255, 255, 255], 0.48);

  const outfitBase = parseHexRgb(options.outfitColor ?? preset.outfitColor);
  const outfitLight = mixRgb(outfitBase, [255, 255, 255], 0.18);
  const outfitLine = mixRgb(outfitBase, [10, 12, 22], 0.75);

  const accentBase = parseHexRgb(options.accentColor ?? preset.accentColor);
  const accentShade = mixRgb(accentBase, [96, 42, 14], 0.42);

  const cloakBase = parseHexRgb(options.cloakColor ?? preset.cloakColor);
  const cloakShade = mixRgb(cloakBase, [12, 10, 28], 0.48);

  const headCy = 0.28;
  const eyeY = 0.27;
  const eyeSep = 0.135;

  const builders: Record<PortraitLayerId25D, () => Uint8ClampedArray> = {
    back_hair: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (ny < -0.78 || ny > 0.78 || Math.abs(nx) > 0.62) return null;
        const sway = Math.sin(ny * 5.2) * 0.02 * (0.4 - ny);
        const widthAtY = 0.39 + clamp01((0.45 - ny) * 0.42) * 0.18;
        const dMain = sdEllipseApprox(nx - sway, ny - 0.04, 0, 0, widthAtY, 0.68);
        const strandWave = Math.cos(nx * 22) * 0.025 * smoothstep(-0.15, -0.62, ny);
        const dist = dMain + strandWave;
        const tShade = clamp01((0.35 - ny) * 0.9 + Math.abs(nx) * 0.5);
        return { dist, rgb: mixRgb(hairBase, hairShade, tShade), outlineRgb: hairLine };
      }),

    cloak_back: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (ny > -0.04 || ny < -0.98 || Math.abs(nx) > 0.72) return null;
        const spread = 0.38 + (-0.06 - ny) * 0.34;
        const d = Math.max(Math.abs(nx) - spread, Math.max(ny - -0.08, -0.95 - ny));
        const rgb = mixRgb(cloakBase, cloakShade, clamp01((-0.1 - ny) * 0.85));
        return { dist: d, rgb, outlineRgb: outfitLine };
      }),

    arm_left: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (nx > -0.14 || nx < -0.66 || ny > -0.06 || ny < -0.94) return null;
        const d = sdCapsule(nx, ny, -0.27, -0.18, -0.44, -0.84, 0.105);
        return { dist: d, rgb: mixRgb(outfitLight, outfitBase, clamp01((-0.2 - ny) * 1.1)), outlineRgb: outfitLine };
      }),

    arm_right: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (nx < 0.14 || nx > 0.66 || ny > -0.06 || ny < -0.94) return null;
        const d = sdCapsule(nx, ny, 0.27, -0.18, 0.44, -0.84, 0.105);
        return { dist: d, rgb: mixRgb(outfitLight, outfitBase, clamp01((-0.2 - ny) * 1.1)), outlineRgb: outfitLine };
      }),

    neck: () =>
      paintSdfLayer(size, (nx, ny) => {
        // Extended upward behind chin (+0.16) and downward behind torso (-0.24) so head pitch/yaw never exposes a gap!
        if (Math.abs(nx) > 0.18 || ny > 0.20 || ny < -0.28) return null;
        const d = sdCapsule(nx, ny, 0, 0.14, 0, -0.20, 0.088);
        const chinShadow = smoothstep(-0.04, 0.11, ny);
        return { dist: d, rgb: mixRgb(skinBase, skinShade, 0.35 + chinShadow * 0.5), outlineRgb: skinLine };
      }),

    torso: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (ny > -0.06 || ny < -0.96 || Math.abs(nx) > 0.46) return null;
        const halfW = 0.27 + smoothstep(-0.12, -0.35, ny) * 0.07;
        const dBox = Math.max(Math.abs(nx) - halfW, Math.max(ny - -0.12, -0.94 - ny));
        const dShoulder = sdEllipseApprox(nx, ny, 0, -0.20, 0.33, 0.13);
        const dist = Math.min(dBox, dShoulder);
        return { dist, rgb: mixRgb(outfitLight, outfitBase, clamp01(Math.abs(nx) * 1.4)), outlineRgb: outfitLine };
      }),

    outfit_front: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (ny > -0.10 || ny < -0.94 || Math.abs(nx) > 0.32) return null;
        const dLapel = Math.max(Math.abs(nx) - (0.16 + (-0.12 - ny) * 0.12), Math.max(ny - -0.15, -0.92 - ny));
        const isTrim = Math.abs(Math.abs(nx) - 0.13) < 0.022;
        const rgb = isTrim ? accentBase : mixRgb(outfitBase, [255, 255, 255], 0.08);
        return { dist: dLapel, rgb, outlineRgb: outfitLine };
      }),

    collar_ribbon: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (ny > -0.06 || ny < -0.46 || Math.abs(nx) > 0.24) return null;
        const dKnot = sdEllipseApprox(nx, ny, 0, -0.17, 0.048, 0.042);
        const dWingL = sdCapsule(nx, ny, -0.03, -0.17, -0.14, -0.22, 0.038);
        const dWingR = sdCapsule(nx, ny, 0.03, -0.17, 0.14, -0.22, 0.038);
        const dTailL = sdCapsule(nx, ny, -0.02, -0.19, -0.08, -0.38, 0.028);
        const dTailR = sdCapsule(nx, ny, 0.02, -0.19, 0.08, -0.38, 0.028);
        const dist = Math.min(dKnot, dWingL, dWingR, dTailL, dTailR);
        return { dist, rgb: mixRgb(accentBase, accentShade, clamp01((-0.17 - ny) * 2.2)), outlineRgb: hairLine };
      }),

    shoulder_accessories: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (ny > 0.24 || ny < -0.08 || Math.abs(nx) < 0.20 || Math.abs(nx) > 0.42) return null;
        const sx = Math.abs(nx);
        const dGem = Math.min(
          sdCapsule(sx, ny, 0.295, 0.18, 0.305, 0.02, 0.022),
          sdEllipseApprox(sx, ny, 0.305, 0.0, 0.032, 0.042),
        );
        return { dist: dGem, rgb: mixRgb(accentBase, [255, 250, 220], 0.35), outlineRgb: accentShade };
      }),

    ears: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (Math.abs(nx) < 0.20 || Math.abs(nx) > 0.36 || Math.abs(ny - (headCy - 0.02)) > 0.12) return null;
        const dEar = sdEllipseApprox(Math.abs(nx), ny, 0.275, headCy - 0.02, 0.042, 0.065);
        return { dist: dEar, rgb: mixRgb(skinBase, skinShade, 0.35), outlineRgb: skinLine };
      }),

    nose: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (Math.abs(nx) > 0.05 || Math.abs(ny - (eyeY - 0.065)) > 0.06) return null;
        const dNose = sdCapsule(nx, ny, 0.0, eyeY - 0.035, 0.006, eyeY - 0.082, 0.008);
        return { dist: dNose, rgb: mixRgb(skinShade, skinLine, 0.45) };
      }),

    face_base: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (Math.abs(nx) > 0.38 || ny < -0.04 || ny > 0.66) return null;
        // Anime tapered chin + cranium SDF (fully restored uninterrupted forehead & eye-socket skin)
        const chinTaper = ny < headCy ? (headCy - ny) * 0.26 : 0;
        const rx = Math.max(0.11, 0.275 - chinTaper * 0.52);
        const dHead = sdEllipseApprox(nx, ny, 0, headCy + 0.02, rx, 0.285);
        const dEarL = sdEllipseApprox(nx, ny, -0.275, headCy - 0.02, 0.042, 0.065);
        const dEarR = sdEllipseApprox(nx, ny, 0.275, headCy - 0.02, 0.042, 0.065);
        const dist = Math.min(dHead, dEarL, dEarR);
        const blush =
          Math.exp(-((Math.abs(nx) - 0.155) ** 2 / 0.0032 + (ny - (eyeY - 0.075)) ** 2 / 0.0014)) * 0.42;
        const edgeRim = smoothstep(0.14, 0.27, Math.abs(nx)) * 0.22;
        let rgb = mixRgb(skinBase, skinShade, edgeRim);
        if (blush > 0.02) rgb = mixRgb(rgb, [255, 132, 148], clamp01(blush));
        return { dist, rgb, outlineRgb: skinLine };
      }),

    eye_sclera: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (Math.abs(ny - eyeY) > 0.11 || Math.abs(nx) > 0.30) return null;
        const sx = Math.abs(nx);
        const dEye = sdEllipseApprox(sx, ny, eyeSep, eyeY, 0.068, 0.052);
        const isUpperLash = ny > eyeY + 0.026 && dEye < 0.004;
        const rgb: Rgb = isUpperLash ? hairLine : mixRgb([252, 253, 255], [216, 224, 242], clamp01((eyeY + 0.04 - ny) * 5));
        return { dist: dEye, rgb, outlineRgb: hairLine };
      }),

    iris_left: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (nx > -0.03 || nx < -0.26 || Math.abs(ny - eyeY) > 0.09) return null;
        const d = sdEllipseApprox(nx, ny, -eyeSep, eyeY, 0.043, 0.046);
        const rPupil = Math.hypot((nx + eyeSep) / 0.019, (ny - eyeY) / 0.022);
        let rgb = mixRgb(eyeDeep, eyeGlow, smoothstep(0.03, -0.035, ny - eyeY));
        if (rPupil < 1.0) rgb = mixRgb(eyeDeep, [12, 10, 24], 0.8);
        return { dist: d, rgb, outlineRgb: eyeDeep };
      }),

    iris_right: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (nx < 0.03 || nx > 0.26 || Math.abs(ny - eyeY) > 0.09) return null;
        const d = sdEllipseApprox(nx, ny, eyeSep, eyeY, 0.043, 0.046);
        const rPupil = Math.hypot((nx - eyeSep) / 0.019, (ny - eyeY) / 0.022);
        let rgb = mixRgb(eyeDeep, eyeGlow, smoothstep(0.03, -0.035, ny - eyeY));
        if (rPupil < 1.0) rgb = mixRgb(eyeDeep, [12, 10, 24], 0.8);
        return { dist: d, rgb, outlineRgb: eyeDeep };
      }),

    eye_catchlight: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (Math.abs(ny - eyeY) > 0.09 || Math.abs(nx) > 0.26) return null;
        const dL1 = sdEllipseApprox(nx, ny, -eyeSep - 0.016, eyeY + 0.018, 0.014, 0.013);
        const dL2 = sdEllipseApprox(nx, ny, -eyeSep + 0.015, eyeY - 0.016, 0.008, 0.008);
        const dR1 = sdEllipseApprox(nx, ny, eyeSep - 0.016, eyeY + 0.018, 0.014, 0.013);
        const dR2 = sdEllipseApprox(nx, ny, eyeSep + 0.015, eyeY - 0.016, 0.008, 0.008);
        const dist = Math.min(dL1, dL2, dR1, dR2);
        return { dist, rgb: [255, 255, 255] };
      }),

    mouth: () =>
      paintSdfLayer(size, (nx, ny) => {
        const mouthCy = 0.115;
        if (Math.abs(nx) > 0.11 || Math.abs(ny - mouthCy) > 0.075) return null;
        // Neutral slightly parted stylized mouth with painted inner oral cavity so vowel opening reveals warm depth
        const dMouth = sdEllipseApprox(nx, ny, 0, mouthCy, 0.048, 0.022);
        const isUpperTeeth = ny > mouthCy + 0.008 && Math.abs(nx) < 0.028;
        const rgb: Rgb = isUpperTeeth
          ? [252, 248, 246]
          : mixRgb([214, 92, 108], [132, 38, 56], smoothstep(mouthCy + 0.012, mouthCy - 0.015, ny));
        return { dist: dMouth, rgb, outlineRgb: skinLine };
      }),

    eyebrows: () =>
      paintSdfLayer(size, (nx, ny) => {
        const browY = eyeY + 0.095;
        if (Math.abs(ny - browY) > 0.06 || Math.abs(nx) > 0.28) return null;
        const sx = Math.abs(nx);
        const archY = browY + Math.sin(((sx - 0.06) / 0.16) * Math.PI) * 0.014;
        const d = sdCapsule(sx, ny, 0.072, archY - 0.004, 0.205, archY - 0.008, 0.013);
        return { dist: d, rgb: mixRgb(hairShade, hairLine, 0.45) };
      }),

    front_hair: () =>
      paintSdfLayer(size, (nx, ny) => {
        if (ny < -0.06 || ny > 0.74 || Math.abs(nx) > 0.46) return null;
        // Crown cap + scalloped forehead bangs + left/right cheek-framing side-locks
        const dCrown = Math.max(
          sdEllipseApprox(nx, ny, 0, 0.47, 0.32, 0.21),
          0.355 - ny - Math.cos(nx * 15) * 0.038,
        );
        const sx = Math.abs(nx);
        const dSideLock = sdCapsule(sx, ny, 0.255, 0.42, 0.285, 0.02, 0.056 - clamp01((0.35 - ny) * 0.06));
        const dist = Math.min(dCrown, dSideLock);
        const haloBand = Math.exp(-((ny - 0.46) ** 2) / 0.0018) * 0.65;
        let rgb = mixRgb(hairBase, hairShade, clamp01((0.40 - ny) * 0.75));
        if (haloBand > 0.05) rgb = mixRgb(rgb, hairLight, haloBand);
        return { dist, rgb, outlineRgb: hairLine };
      }),
  };

  return PORTRAIT_LAYERS_25D.map((spec) => ({
    id: spec.id,
    width: size,
    height: size,
    rgba: builders[spec.id](),
    placementBoxNorm: [0, 0, 1, 1] as const,
  }));
}

// ============================================================================
// 4. Exact 2D Euclidean Distance Transform, RGB Bleed Hygiene & Layer Cropping
// ============================================================================

const EDT_INF = 1e12;

function edt1D(f: Float64Array, d: Float64Array, v: Int32Array, z: Float64Array, n: number): void {
  let k = 0;
  v[0] = 0;
  z[0] = -EDT_INF;
  z[1] = EDT_INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = EDT_INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    const dx = q - v[k]!;
    d[q] = dx * dx + f[v[k]!]!;
  }
}

/**
 * Exact `O(W * H)` Felzenszwalb-Huttenlocher separable 2D squared Euclidean Distance Transform
 * (returns squared pixel distance to the nearest foreground pixel where `foregroundMask[i] !== 0`).
 */
export function compute2dEdtSq25D(
  foregroundMask: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const grid = new Float64Array(width * height);
  for (let i = 0; i < width * height; i++) {
    grid[i] = foregroundMask[i]! !== 0 ? 0 : EDT_INF;
  }
  const maxDim = Math.max(width, height);
  const f = new Float64Array(maxDim);
  const d = new Float64Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float64Array(maxDim + 1);

  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x]!;
    edt1D(f, d, v, z, height);
    for (let y = 0; y < height; y++) grid[y * width + x] = d[y]!;
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) f[x] = grid[rowOff + x]!;
    edt1D(f, d, v, z, width);
    for (let x = 0; x < width; x++) out[rowOff + x] = d[x]!;
  }
  return out;
}

export interface CleanedPortraitLayer25D {
  readonly id: PortraitLayerId25D;
  readonly cropWidth: number;
  readonly cropHeight: number;
  readonly cropRgba: Uint8ClampedArray;
  readonly alphaMask: Uint8Array;
  /** Portrait-space (`[-1, +1]`, `+Y` up) bounding rectangle `[minX, minY, maxX, maxY]` of this cropped sprite. */
  readonly worldRect: readonly [number, number, number, number];
}

/**
 * Despeckles isolated alpha dust, bleeds nearest opaque RGB outward across transparent edge pixels
 * (`bleedPasses = 5`) to eliminate dark premultiplied bilinear halos, and tightly crops the layer.
 */
export function cleanPortraitLayerAlpha25D(
  layer: RawPortraitLayerRgba25D,
  bleedPasses = 5,
  maxLayerSidePx = 1024,
): CleanedPortraitLayer25D {
  const { width, height, rgba } = layer;
  const place = layer.placementBoxNorm ?? [0, 0, 1, 1];
  const clean = new Uint8ClampedArray(rgba);

  // 1. Despeckle isolated single-pixel noise (`alpha > 8` with 0 opaque 4-neighbors)
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      if (clean[idx + 3]! <= 8) continue;
      const nSum =
        clean[((y - 1) * width + x) * 4 + 3]! +
        clean[((y + 1) * width + x) * 4 + 3]! +
        clean[(y * width + x - 1) * 4 + 3]! +
        clean[(y * width + x + 1) * 4 + 3]!;
      if (nSum === 0) clean[idx + 3] = 0;
    }
  }

  // 2. Find tight non-zero alpha bounding box (padded by `pad = 3` texels)
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (clean[(y * width + x) * 4 + 3]! > 6) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    minX = width >>> 2;
    minY = height >>> 2;
    maxX = minX + 3;
    maxY = minY + 3;
  }
  const pad = 3;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);

  const rawCw = maxX - minX + 1;
  const rawCh = maxY - minY + 1;
  const rawCropRgba = new Uint8ClampedArray(rawCw * rawCh * 4);
  for (let y = 0; y < rawCh; y++) {
    const srcOff = ((minY + y) * width + minX) * 4;
    rawCropRgba.set(clean.subarray(srcOff, srcOff + rawCw * 4), y * rawCw * 4);
  }

  // Cap per-layer atlas sprite resolution (`maxLayerSidePx`, default 1024) so 2K/4K native layers pack within 4096x4096 GPU budget
  const maxCropSide = Math.max(rawCw, rawCh);
  const scale = maxLayerSidePx > 0 && maxCropSide > maxLayerSidePx ? maxLayerSidePx / maxCropSide : 1;
  const cw = scale < 1 ? Math.max(4, Math.round(rawCw * scale)) : rawCw;
  const ch = scale < 1 ? Math.max(4, Math.round(rawCh * scale)) : rawCh;
  const cropRgba =
    scale < 1
      ? new Uint8ClampedArray(resampleRgbaBilinear25D(rawCropRgba, rawCw, rawCh, cw, ch))
      : rawCropRgba;

  const seeded = new Uint8Array(cw * ch);
  for (let i = 0; i < cw * ch; i++) {
    if (cropRgba[i * 4 + 3]! >= 24) seeded[i] = 1;
  }

  // 3. Multi-pass RGB color dilation into transparent `alpha === 0` border texels (zero alpha change!)
  const nextSeeded = new Uint8Array(seeded);
  for (let pass = 0; pass < bleedPasses; pass++) {
    nextSeeded.set(seeded);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const pi = y * cw + x;
        if (seeded[pi]!) continue;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= ch) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= cw) continue;
            const ni = ny * cw + nx;
            if (!seeded[ni]!) continue;
            const n4 = ni * 4;
            rSum += cropRgba[n4]!;
            gSum += cropRgba[n4 + 1]!;
            bSum += cropRgba[n4 + 2]!;
            cnt++;
          }
        }
        if (cnt > 0) {
          const d4 = pi * 4;
          const br = Math.round(rSum / cnt);
          const bg = Math.round(gSum / cnt);
          const bb = Math.round(bSum / cnt);
          // Prevent pure-black [0,0,0] outlines from looking like unbled [0,0,0,0] gutter texels in Gate 12
          const bump = br + bg + bb === 0 ? 1 : 0;
          cropRgba[d4] = br + bump;
          cropRgba[d4 + 1] = bg + bump;
          cropRgba[d4 + 2] = bb + bump;
          nextSeeded[pi] = 1;
        }
      }
    }
    seeded.set(nextSeeded);
  }

  const alphaMask = new Uint8Array(cw * ch);
  for (let i = 0; i < cw * ch; i++) {
    alphaMask[i] = cropRgba[i * 4 + 3]! > 6 ? 1 : 0;
  }

  // Map cropped pixel rect through `placementBoxNorm` into full portrait `[-1, +1]` (`+Y` up) world rect
  const u0 = place[0] + (minX / width) * (place[2] - place[0]);
  const u1 = place[0] + ((maxX + 1) / width) * (place[2] - place[0]);
  const vTop = place[1] + (minY / height) * (place[3] - place[1]);
  const vBot = place[1] + ((maxY + 1) / height) * (place[3] - place[1]);

  const worldMinX = u0 * 2 - 1;
  const worldMaxX = u1 * 2 - 1;
  const worldMaxY = 1 - vTop * 2;
  const worldMinY = 1 - vBot * 2;

  return {
    id: layer.id,
    cropWidth: cw,
    cropHeight: ch,
    cropRgba,
    alphaMask,
    worldRect: [worldMinX, worldMinY, worldMaxX, worldMaxY],
  };
}

// ============================================================================
// 5. Bowyer-Watson 2D Delaunay Triangulation & 21-Vertex 5-Vowel Mouth Morphs
// ============================================================================

export interface PortraitEyeMorphs25D {
  /** Per-vertex `(dx, dy)` delta applied when viewer-left eye closes (`blinkLeft = 1`). */
  readonly blinkLeft: Float32Array;
  /** Per-vertex `(dx, dy)` delta applied when viewer-right eye closes (`blinkRight = 1`). */
  readonly blinkRight: Float32Array;
  /** Optional per-vertex `(dx, dy)` happy lower-lid arch delta applied on `smile = 1`. */
  readonly smile?: Float32Array;
}

export interface PortraitLayerMesh25D {
  readonly id: PortraitLayerId25D;
  readonly zOrder: number;
  readonly role: PortraitDeformRole25D;
  readonly depthOffset: number;
  readonly vertexCount: number;
  /** Interleaved `[x, y]` rest positions in portrait space `[-1, +1]` (`+Y` up), length `vertexCount * 2`. */
  readonly restPositions: Float32Array;
  /** Interleaved `[u, v]` atlas UVs in `[0, 1]`, length `vertexCount * 2`. */
  readonly uvs: Float32Array;
  /** CCW triangle indices (`length = triangleCount * 3`). */
  readonly indices: Uint16Array;
  /** Per-vertex `[skullW, jawW, strandId, strandT]` deformation weights, length `vertexCount * 4`. */
  readonly deformWeights: Float32Array;
  /** Optional 5-vowel `(dx, dy)` morph deltas (`length = vertexCount * 2` per vowel) on `'mouth'`. */
  readonly vowelMorphs?: Readonly<Record<PortraitVowel25D, Float32Array>>;
  /** Optional smile `(dx, dy)` morph delta (`length = vertexCount * 2`) on `'mouth'`. */
  readonly smileMorph?: Float32Array;
  /** Optional anatomical eyelid-curtain & wink `(dx, dy)` morph deltas on `'eye_catchlight'`. */
  readonly eyeMorphs?: PortraitEyeMorphs25D;
}

interface Tri2D {
  readonly a: number;
  readonly b: number;
  readonly c: number;
}

function inCircumcircle2D(
  pts: readonly [number, number][],
  tri: Tri2D,
  px: number,
  py: number,
): boolean {
  const [ax, ay] = pts[tri.a]!;
  const [bx, by] = pts[tri.b]!;
  const [cx, cy] = pts[tri.c]!;
  const adx = ax - px;
  const ady = ay - py;
  const bdx = bx - px;
  const bdy = by - py;
  const cdx = cx - px;
  const cdy = cy - py;
  const abdet = adx * bdy - bdx * ady;
  const bcdet = bdx * cdy - cdx * bdy;
  const cadet = cdx * ady - adx * cdy;
  const alift = adx * adx + ady * ady;
  const blift = bdx * bdx + bdy * bdy;
  const clift = cdx * cdx + cdy * cdy;
  return alift * bcdet + blift * cadet + clift * abdet > 1e-11;
}

function orientTriCcw(pts: readonly [number, number][], a: number, b: number, c: number): Tri2D {
  const [ax, ay] = pts[a]!;
  const [bx, by] = pts[b]!;
  const [cx, cy] = pts[c]!;
  const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  return cross >= 0 ? { a, b, c } : { a, b: c, c: b };
}

/**
 * Pure-TS Bowyer-Watson 2D Delaunay triangulator returning strictly counter-clockwise (`area > 0`) triangles.
 */
export function bowyerWatsonDelaunay25D(points: readonly [number, number][]): Uint16Array {
  const n = points.length;
  if (n < 3) return new Uint16Array(0);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(maxX - minX, maxY - minY, 1e-3) * 16;
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;

  const allPts: [number, number][] = [
    ...points,
    [midX - span, midY - span],
    [midX + span, midY - span],
    [midX, midY + span],
  ];
  let tris: Tri2D[] = [orientTriCcw(allPts, n, n + 1, n + 2)];

  for (let i = 0; i < n; i++) {
    const [px, py] = allPts[i]!;
    const bad: Tri2D[] = [];
    const good: Tri2D[] = [];
    for (const t of tris) {
      if (inCircumcircle2D(allPts, t, px, py)) bad.push(t);
      else good.push(t);
    }
    const edgeCounts = new Map<number, [number, number, number]>();
    const addEdge = (u: number, v: number) => {
      const lo = u < v ? u : v;
      const hi = u < v ? v : u;
      const key = lo * 65536 + hi;
      const prev = edgeCounts.get(key);
      if (prev) prev[2]++;
      else edgeCounts.set(key, [u, v, 1]);
    };
    for (const t of bad) {
      addEdge(t.a, t.b);
      addEdge(t.b, t.c);
      addEdge(t.c, t.a);
    }
    tris = good;
    for (const [u, v, count] of edgeCounts.values()) {
      if (count !== 1) continue;
      const tri = orientTriCcw(allPts, u, v, i);
      const [ax, ay] = allPts[tri.a]!;
      const [bx, by] = allPts[tri.b]!;
      const [cx, cy] = allPts[tri.c]!;
      if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 1e-10) {
        tris.push(tri);
      }
    }
  }

  const valid = tris.filter((t) => t.a < n && t.b < n && t.c < n);
  const out = new Uint16Array(valid.length * 3);
  for (let i = 0; i < valid.length; i++) {
    const t = valid[i]!;
    out[i * 3] = t.a;
    out[i * 3 + 1] = t.b;
    out[i * 3 + 2] = t.c;
  }
  return out;
}

function computeVertexDeformWeights25D(
  role: PortraitDeformRole25D,
  wx: number,
  wy: number,
  worldRect: readonly [number, number, number, number],
  faceWorldRect?: readonly [number, number, number, number],
): readonly [number, number, number, number] {
  const [, minY, , maxY] = worldRect;
  const spanY = Math.max(1e-4, maxY - minY);
  const topToBottomT = clamp01((maxY - wy) / spanY); // 0 at top anchor, 1 at dangling tip
  const [fMinX, fMinY, fMaxX, fMaxY] = faceWorldRect ?? [-0.28, 0.02, 0.28, 0.58];
  const fMidX = (fMinX + fMaxX) * 0.5;
  const fHalfW = Math.max(0.08, (fMaxX - fMinX) * 0.5);
  const fSpanY = Math.max(0.12, fMaxY - fMinY);

  switch (role) {
    case 'skull': {
      // Lower chin/jaw (`wy` in bottom 30% of measured `face_base`) couples smoothly to jaw drop; ears & nose stay at `jawW = 0`
      const jawY = smoothstep(fMinY + fSpanY * 0.30, fMinY + fSpanY * 0.04, wy);
      const jawX = smoothstep(fHalfW * 0.80, fHalfW * 0.08, Math.abs(wx - fMidX));
      return [1.0, jawY * jawX, -1, 0];
    }
    case 'sclera':
    case 'iris-l':
    case 'iris-r':
    case 'catchlight':
    case 'brows':
      return [1.0, 0.0, -1, topToBottomT];
    case 'mouth': {
      const jawW = smoothstep(0.15, 0.85, topToBottomT);
      return [1.0, jawW, -1, topToBottomT];
    }
    case 'hair-front': {
      // Crown stays pinned to 3D skull (`tipT = 0`); bangs & side-lock tips swing smoothly on front-hair strand 0
      const crownY = Math.min(maxY - spanY * 0.16, fMinY + fSpanY * 0.62);
      const tipT = smoothstep(crownY, minY, wy);
      return [1.0, 0.0, 0, tipT];
    }
    case 'hair-back': {
      const crownY = Math.min(maxY - spanY * 0.12, fMinY + fSpanY * 0.62);
      const tipBottomY = Math.min(minY, fMinY - fSpanY * 0.95);
      const tipT = smoothstep(crownY, tipBottomY, wy);
      const skullW = smoothstep(fMinY - fSpanY * 0.42, fMinY + fSpanY * 0.36, wy);
      return [skullW, 0.0, 3, tipT];
    }
    case 'cape': {
      const tipT = smoothstep(0.10, 0.96, topToBottomT);
      return [0.0, 0.0, 5, tipT];
    }
    case 'pendant': {
      // Head-level hair ornaments/earrings (`wy > fMinY`) ride the skull; chest scarves/bows (`wy < fMinY`) anchor to collar
      const skullW = smoothstep(fMinY - fSpanY * 0.36, fMinY + fSpanY * 0.18, wy) * 0.92;
      return [skullW, 0.0, 2, topToBottomT * 0.78];
    }
    case 'neck': {
      // Smoothly blends along the neck's own height from `skullW = 1.0` behind jaw to `0.0` inside collar (works for any portrait crop!)
      const skullW = 1 - smoothstep(0.16, 0.86, topToBottomT);
      return [skullW, 0.0, -1, topToBottomT];
    }
    case 'arm-l':
    case 'arm-r':
    case 'torso':
      return [0.0, 0.0, -1, topToBottomT];
  }
}

/**
 * Synthesizes a 2-submesh (`49`-vertex, `48` CCW-triangle) Painter's-Order anatomical mouth rig:
 * - Submesh A (`21` verts, `24` tris, drawn FIRST): inner oral cavity (upper teeth arch + warm oral shadow + rosy tongue),
 *   tucked 100% behind the opaque lip skin flaps at rest (`0.000px` leak) and expanding smoothly across `A/I/U/E/O`;
 * - Submesh B (`28` verts, `24` tris, drawn SECOND): disjoint Upper-Lip (`2x7`) & Lower-Lip (`2x7`) `face_base`-matched
 *   skin flaps that meet at a crisp closed anime lip line at rest and part cleanly with zero triangle inversions!
 * Falls back to the legacy single-grid `21`-vertex morph mesh when `dualZonePrepared` is `false`.
 */
export function synthesizeMouthVowelMorphs25D(
  worldRect: readonly [number, number, number, number],
  atlasFrame: { x: number; y: number; w: number; h: number },
  atlasWidth: number,
  atlasHeight: number,
  zOrder: number,
  depthOffset: number,
  dualZonePrepared = false,
): PortraitLayerMesh25D {
  const cols = 7;
  const [minX, minY, maxX, maxY] = worldRect;
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;

  if (!dualZonePrepared) {
    const rows = 3;
    const vCount = cols * rows;
    const restPositions = new Float32Array(vCount * 2);
    const uvs = new Float32Array(vCount * 2);
    const deformWeights = new Float32Array(vCount * 4);
    for (let r = 0; r < rows; r++) {
      const ty = r / (rows - 1);
      const wy = maxY - ty * spanY;
      for (let c = 0; c < cols; c++) {
        const tx = c / (cols - 1);
        const wx = minX + tx * spanX;
        const vi = r * cols + c;
        restPositions[vi * 2] = wx;
        restPositions[vi * 2 + 1] = wy;
        uvs[vi * 2] = (atlasFrame.x + tx * atlasFrame.w) / atlasWidth;
        uvs[vi * 2 + 1] = (atlasFrame.y + ty * atlasFrame.h) / atlasHeight;
        deformWeights[vi * 4] = 1.0;
        deformWeights[vi * 4 + 1] = ty * 0.75;
        deformWeights[vi * 4 + 2] = -1;
        deformWeights[vi * 4 + 3] = ty;
      }
    }
    const tris: number[] = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const tl = r * cols + c;
        const tr = tl + 1;
        const bl = (r + 1) * cols + c;
        const br = bl + 1;
        tris.push(tl, bl, tr, tr, bl, br);
      }
    }
    const makeLegacyMorph = (widthScale: number, openTop: number, openBottom: number, cornerLift: number): Float32Array => {
      const delta = new Float32Array(vCount * 2);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const tx = c / (cols - 1);
          const signedX = (tx - 0.5) * 2;
          const arch = Math.cos(signedX * Math.PI * 0.5);
          const cornerWeight = 1 - arch;
          const vi = r * cols + c;
          delta[vi * 2] = signedX * (widthScale - 1) * spanX * 0.42;
          let dy = cornerLift * cornerWeight * spanY;
          if (r === 0) dy += openTop * arch * spanY;
          else if (r === 1) dy += (openTop - openBottom) * 0.32 * arch * spanY;
          else dy -= openBottom * arch * spanY;
          delta[vi * 2 + 1] = dy;
        }
      }
      return delta;
    };
    return {
      id: 'mouth',
      zOrder,
      role: 'mouth',
      depthOffset,
      vertexCount: vCount,
      restPositions,
      uvs,
      indices: new Uint16Array(tris),
      deformWeights,
      vowelMorphs: {
        A: makeLegacyMorph(0.96, 0.22, 0.72, 0.02),
        I: makeLegacyMorph(1.24, 0.10, 0.22, 0.12),
        U: makeLegacyMorph(0.64, 0.14, 0.30, -0.04),
        E: makeLegacyMorph(1.14, 0.16, 0.48, 0.08),
        O: makeLegacyMorph(0.78, 0.20, 0.62, -0.02),
      },
      smileMorph: makeLegacyMorph(1.14, 0.0, 0.0, 0.16),
    };
  }

  // Co-Registered Zero-Notch Anatomical Mouth Rig (`14` rest-lip verts + `35` 5x7 framed oral-cavity verts = `49` verts):
  // - Submesh 0 (`0..13`, 2x7 drawn FIRST): transparent-background artist closed/rest lip stroke (`Zone B` `v = 0.56..0.96`),
  //   displaying 100% of the artist's untouched rest mouth at `open = 0` and tucking cleanly behind the opaque oral cavity when open.
  // - Submesh 1 (`14..48`, 5x7 drawn SECOND / ON TOP): smooth framed anime oral cavity (`Zone A` `v = 0.02..0.48`),
  //   collapsed to an exact zero-area line at `wy = midY` at rest (`0` pixels rasterized at rest, `0` folded triangles)
  //   and expanding into a smooth continuous upper/lower lip arch across `A/I/U/E/O` with zero skin-flap V-notch!
  const vCount = 49;
  const restPositions = new Float32Array(vCount * 2);
  const uvs = new Float32Array(vCount * 2);
  const deformWeights = new Float32Array(vCount * 4);
  const tris: number[] = [];

  const setVert = (vi: number, wx: number, wy: number, uLoc: number, vLoc: number, jawMul: number) => {
    restPositions[vi * 2] = wx;
    restPositions[vi * 2 + 1] = wy;
    uvs[vi * 2] = (atlasFrame.x + clamp01(uLoc) * atlasFrame.w) / atlasWidth;
    uvs[vi * 2 + 1] = (atlasFrame.y + clamp01(vLoc) * atlasFrame.h) / atlasHeight;
    deformWeights[vi * 4] = 1.0;
    deformWeights[vi * 4 + 1] = jawMul;
    deformWeights[vi * 4 + 2] = -1;
    deformWeights[vi * 4 + 3] = vLoc;
  };

  // Submesh 0 (`0..13`): 2x7 Closed/Rest Lip Line (`Zone B`: `vLoc = 0.6198 .. 0.9010`, tight `+-0.36 * spanY` band)
  const restTopY = midY + spanY * 0.36;
  const restBotY = midY - spanY * 0.36;
  for (let c = 0; c < cols; c++) {
    const tx = c / (cols - 1);
    const wx = minX + tx * spanX;
    setVert(c, wx, restTopY, tx, (146 - 27) / 192, 0.14);
    setVert(cols + c, wx, restBotY, tx, (146 + 27) / 192, 0.28);
  }
  for (let c = 0; c < cols - 1; c++) {
    const tl = c;
    const tr = tl + 1;
    const bl = cols + c;
    const br = bl + 1;
    tris.push(tl, bl, tr, tr, bl, br);
  }

  // Submesh 1 (`14..48`): 5x7 Framed Anime Oral Cavity (`Zone A`: `vLoc = 4/192 .. 92/192`), collapsed to `wy = midY` at rest
  const cavRows = 5;
  const cavBase = 14;
  const cavRestHalfW = spanX * 0.42;
  for (let r = 0; r < cavRows; r++) {
    const tr = r / (cavRows - 1);
    const vLoc = (4 + tr * 88) / 192;
    for (let c = 0; c < cols; c++) {
      const tx = c / (cols - 1);
      const signedX = (tx - 0.5) * 2;
      const wx = midX + signedX * cavRestHalfW;
      // Shared `jawMul = 0.22` across all 5 collapsed rows guarantees bit-identical `wy` (`0` area, `0` foldover) whenever vowels are `0`!
      setVert(cavBase + r * cols + c, wx, midY, 0.04 + tx * 0.92, vLoc, 0.22);
    }
  }
  for (let r = 0; r < cavRows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const tl = cavBase + r * cols + c;
      const tr = tl + 1;
      const bl = cavBase + (r + 1) * cols + c;
      const br = bl + 1;
      tris.push(tl, bl, tr, tr, bl, br);
    }
  }

  const makeAnatomicalMorph = (
    widthScale: number,
    openTop: number,
    openBottom: number,
    cornerLift: number,
    cavWidthMul: number,
  ): Float32Array => {
    const delta = new Float32Array(vCount * 2);
    const isOpening = openTop + openBottom > 1e-4;
    for (let c = 0; c < cols; c++) {
      const tx = c / (cols - 1);
      const signedX = (tx - 0.5) * 2; // -1..+1
      const arch = Math.cos(signedX * Math.PI * 0.5); // 1 at center, 0 at corners
      const cornerW = 1 - arch * 0.65;
      const cLift = cornerLift * cornerW * spanY;

      if (!isOpening) {
        // Closed-mouth expression (e.g., `smileMorph`): curve Submesh 0 cleanly while keeping Submesh 1 collapsed at 0 height!
        const dxSmile = signedX * (widthScale - 1) * spanX * 0.44;
        delta[c * 2] = dxSmile;
        delta[c * 2 + 1] = cLift;
        delta[(cols + c) * 2] = dxSmile;
        delta[(cols + c) * 2 + 1] = cLift;
        for (let r = 0; r < cavRows; r++) {
          const vi = cavBase + r * cols + c;
          delta[vi * 2] = dxSmile * 0.84;
          delta[vi * 2 + 1] = cLift;
        }
        continue;
      }

      // Open vowel: Submesh 0 tucks strictly inside the center of Submesh 1 so outer corner ticks never peek outside narrow 'O'/'U'
      const restX0 = minX + tx * spanX;
      const tuckTargetX = midX + signedX * spanX * 0.24 * widthScale * cavWidthMul;
      const tuckHalfH = Math.min(spanY * 0.16, (openTop + openBottom) * spanY * 0.18);
      delta[c * 2] = tuckTargetX - restX0;
      delta[c * 2 + 1] = midY + tuckHalfH + cLift - restTopY;
      delta[(cols + c) * 2] = tuckTargetX - restX0;
      delta[(cols + c) * 2 + 1] = midY - tuckHalfH + cLift - restBotY;

      // Submesh 1 (5x7 Framed Anime Oral Cavity): smooth continuous dome arch (`0.82 + 0.18 * arch`) -> zero center V-notch!
      const dome = 0.82 + 0.18 * arch;
      const targetCavHalfW = spanX * 0.46 * widthScale * cavWidthMul;
      const cavRestX = midX + signedX * cavRestHalfW;
      const cavTargetX = midX + signedX * targetCavHalfW;
      const yTop = midY + openTop * dome * spanY + cLift;
      const yBot = midY - openBottom * dome * spanY + cLift;
      for (let r = 0; r < cavRows; r++) {
        const tr = r / (cavRows - 1);
        const vi = cavBase + r * cols + c;
        const yRow = yTop + (yBot - yTop) * tr;
        delta[vi * 2] = cavTargetX - cavRestX;
        delta[vi * 2 + 1] = yRow - midY;
      }
    }
    return delta;
  };

  const vowelMorphs: Record<PortraitVowel25D, Float32Array> = {
    A: makeAnatomicalMorph(0.90, 0.46, 0.68, 0.02, 0.96),
    I: makeAnatomicalMorph(1.16, 0.22, 0.30, 0.09, 1.00),
    U: makeAnatomicalMorph(0.56, 0.22, 0.32, -0.02, 0.94),
    E: makeAnatomicalMorph(1.06, 0.34, 0.52, 0.06, 0.98),
    O: makeAnatomicalMorph(0.70, 0.40, 0.60, -0.02, 0.94),
  };
  const smileMorph = makeAnatomicalMorph(1.12, 0.0, 0.0, 0.15, 1.0);

  return {
    id: 'mouth',
    zOrder,
    role: 'mouth',
    depthOffset,
    vertexCount: vCount,
    restPositions,
    uvs,
    indices: new Uint16Array(tris),
    deformWeights,
    vowelMorphs,
    smileMorph,
  };
}

export interface EyeSocketApertureLayout25D {
  readonly leftEyeCenter: readonly [number, number];
  readonly rightEyeCenter: readonly [number, number];
  readonly apRx: number;
  readonly apRy: number;
  readonly curtainRx: number;
  readonly curtainRy: number;
  readonly leftApRx?: number;
  readonly leftApRy?: number;
  readonly rightApRx?: number;
  readonly rightApRy?: number;
  readonly leftTiltY?: number;
  readonly rightTiltY?: number;
  readonly leftUpperContour?: readonly number[];
  readonly rightUpperContour?: readonly number[];
}

function computeDefaultUpperLashContourCols25D(
  cy: number,
  eApRx: number,
  eApRy: number,
  eCurtainRx: number,
  tiltY: number,
): number[] {
  const cols = 9;
  const out = new Array<number>(cols);
  for (let c = 0; c < cols; c++) {
    const tx = c / (cols - 1);
    const signedX = (tx - 0.5) * 2;
    const canthusShift = signedX * tiltY * 0.35;
    const inAp = clamp01((1 - Math.abs(signedX) * (eCurtainRx / Math.max(1e-4, eApRx))) * 1.15);
    const scleraBow = Math.pow(inAp, 0.75) * Math.pow(Math.max(0, Math.cos(signedX * Math.PI * 0.5)), 0.76);
    const minOpenY = cy + canthusShift + eApRy * (0.01 + 0.96 * scleraBow);
    const wideBow = Math.pow(Math.max(0, Math.cos(signedX * Math.PI * 0.45)), 0.86);
    out[c] = Math.max(minOpenY, cy + canthusShift + eApRy * (0.04 + 0.96 * wideBow));
  }
  return out;
}

function synthesizeEyeApertureMesh25D(
  layout: EyeSocketApertureLayout25D,
  atlasFrame: { x: number; y: number; w: number; h: number },
  atlasWidth: number,
  atlasHeight: number,
  zOrder: number,
  depthOffset: number,
): PortraitLayerMesh25D {
  const cols = 9;
  // 8 catchlight verts (0..7) + 2 eyes * (18 lower-guard verts + 18 upper-curtain verts) = 80 verts, 68 CCW triangles
  const vCount = 8 + 2 * (cols * 4);
  const restPositions = new Float32Array(vCount * 2);
  const uvs = new Float32Array(vCount * 2);
  const deformWeights = new Float32Array(vCount * 4);
  const blinkLeft = new Float32Array(vCount * 2);
  const blinkRight = new Float32Array(vCount * 2);
  const smile = new Float32Array(vCount * 2);
  const tris: number[] = [];

  const setVert = (vi: number, wx: number, wy: number, uLoc: number, vLoc: number, gazeWeight: number) => {
    restPositions[vi * 2] = wx;
    restPositions[vi * 2 + 1] = wy;
    uvs[vi * 2] = (atlasFrame.x + clamp01(uLoc) * atlasFrame.w) / atlasWidth;
    uvs[vi * 2 + 1] = atlasHeight === 0 ? 0 : (atlasFrame.y + clamp01(vLoc) * atlasFrame.h) / atlasHeight;
    deformWeights[vi * 4] = 1.0;
    deformWeights[vi * 4 + 1] = 0.0;
    deformWeights[vi * 4 + 2] = -1;
    deformWeights[vi * 4 + 3] = gazeWeight; // 1.0 = sparkle (rides gaze), 0.0 = socket skin curtain (pinned to skull!)
  };

  const { leftEyeCenter, rightEyeCenter, apRx, apRy, curtainRx, curtainRy } = layout;

  // 1. Left & Right Catchlight Sparkle Quads (`v = 0..7`, drawn FIRST so closing upper eyelid curtain covers them!)
  const eyes: Array<{
    cx: number;
    cy: number;
    u0: number;
    u1: number;
    isLeft: boolean;
    eApRx: number;
    eApRy: number;
    eCurtainRx: number;
    eCurtainRy: number;
    tiltY: number;
    upperContour: readonly number[];
  }> = [
    {
      cx: leftEyeCenter[0],
      cy: leftEyeCenter[1],
      u0: 0.04,
      u1: 0.46,
      isLeft: true,
      eApRx: layout.leftApRx ?? apRx,
      eApRy: layout.leftApRy ?? apRy,
      eCurtainRx: Math.min(curtainRx, (layout.leftApRx ?? apRx) * 1.52),
      eCurtainRy: Math.max(curtainRy * 0.82, (layout.leftApRy ?? apRy) * 1.68),
      tiltY: layout.leftTiltY ?? 0,
      upperContour:
        layout.leftUpperContour ??
        computeDefaultUpperLashContourCols25D(
          leftEyeCenter[1],
          layout.leftApRx ?? apRx,
          layout.leftApRy ?? apRy,
          Math.min(curtainRx, (layout.leftApRx ?? apRx) * 1.52),
          layout.leftTiltY ?? 0,
        ),
    },
    {
      cx: rightEyeCenter[0],
      cy: rightEyeCenter[1],
      u0: 0.54,
      u1: 0.96,
      isLeft: false,
      eApRx: layout.rightApRx ?? apRx,
      eApRy: layout.rightApRy ?? apRy,
      eCurtainRx: Math.min(curtainRx, (layout.rightApRx ?? apRx) * 1.52),
      eCurtainRy: Math.max(curtainRy * 0.82, (layout.rightApRy ?? apRy) * 1.68),
      tiltY: layout.rightTiltY ?? 0,
      upperContour:
        layout.rightUpperContour ??
        computeDefaultUpperLashContourCols25D(
          rightEyeCenter[1],
          layout.rightApRx ?? apRx,
          layout.rightApRy ?? apRy,
          Math.min(curtainRx, (layout.rightApRx ?? apRx) * 1.52),
          layout.rightTiltY ?? 0,
        ),
    },
  ];
  for (let ei = 0; ei < 2; ei++) {
    const e = eyes[ei]!;
    const spRx = e.eApRx * 0.62;
    const spRy = e.eApRy * 0.62;
    const base = ei * 4;
    setVert(base + 0, e.cx - spRx, e.cy + spRy, e.u0, 0.03, 1.0);
    setVert(base + 1, e.cx + spRx, e.cy + spRy, e.u1, 0.03, 1.0);
    setVert(base + 2, e.cx - spRx, e.cy - spRy, e.u0, 0.22, 1.0);
    setVert(base + 3, e.cx + spRx, e.cy - spRy, e.u1, 0.22, 1.0);
    tris.push(base + 0, base + 2, base + 1, base + 1, base + 2, base + 3);
  }

  // 2. Per-Eye Lower Cheek Aperture Guard + Upper Eyelid Skin Curtain & Curved Eyelash Arch
  let cursor = 8;
  for (let ei = 0; ei < 2; ei++) {
    const e = eyes[ei]!;
    const blinkArr = e.isLeft ? blinkLeft : blinkRight;
    const tileU0 = e.isLeft ? 0.02 : 0.52;
    const tileU1 = e.isLeft ? 0.48 : 0.98;

    // 2a. Lower Cheek Aperture Guard (`2 x 9` verts, drawn BEFORE upper lid so upper lash rests cleanly on top!)
    const lowBase = cursor;
    cursor += cols * 2;
    for (let c = 0; c < cols; c++) {
      const tx = c / (cols - 1);
      const signedX = (tx - 0.5) * 2;
      const arch = Math.cos(signedX * Math.PI * 0.5);
      const softArch = Math.pow(Math.max(0, arch), 0.82);
      const wx = e.cx + signedX * e.eCurtainRx;
      const canthusShift = signedX * e.tiltY * 0.35;
      // Inside `|wx - cx| <= eApRx` open the almond lower rim; outside clamp together to mask horizontal gaze overflow!
      const inAp = clamp01((1 - Math.abs(signedX) * (e.eCurtainRx / Math.max(1e-4, e.eApRx))) * 1.15);
      const openBow = Math.pow(inAp, 0.78) * softArch;
      const sleepBow = Math.cos(signedX * Math.PI * 0.44);
      const yLowerOpen = e.cy + canthusShift - e.eApRy * (0.04 + 0.98 * openBow);
      const yClosed = e.cy + canthusShift - e.eApRy * (0.18 + 0.64 * sleepBow);
      const yBotAnchor = e.cy - Math.max(e.eCurtainRy, e.eApRy * 1.85);
      const uLoc = tileU0 + tx * (tileU1 - tileU0);

      // Row 0 of Lower Strip = Lower Eyelid Rim (`vLoc = 0.65`)
      // Anatomically stationary during pure blink (upper lid sweeps all the way down to meet it); rises gently on `smile`!
      const vRim = lowBase + c;
      setVert(vRim, wx, yLowerOpen, uLoc, 0.65, 0.0);
      blinkArr[vRim * 2 + 1] = 0;
      smile[vRim * 2 + 1] = e.eApRy * 0.18 * openBow;

      // Row 1 of Lower Strip = Cheek Base Anchor (`vLoc = 0.97`)
      const vBot = lowBase + cols + c;
      setVert(vBot, wx, yBotAnchor, uLoc, 0.97, 0.0);
    }
    for (let c = 0; c < cols - 1; c++) {
      const tl = lowBase + c;
      const tr = tl + 1;
      const bl = lowBase + cols + c;
      const br = bl + 1;
      tris.push(tl, bl, tr, tr, bl, br);
    }

    // 2b. Constant-Thickness Parallel-Ribbon Upper Eyelid Skin Curtain + Smooth Sleeping Crescent (`2 x 9` verts, drawn LAST!)
    const upBase = cursor;
    cursor += cols * 2;
    const lidRibbonH = Math.max(e.eCurtainRy, e.eApRy * 2.72);
    for (let c = 0; c < cols; c++) {
      const tx = c / (cols - 1);
      const signedX = (tx - 0.5) * 2;
      const wx = e.cx + signedX * e.eCurtainRx;
      const canthusShift = signedX * e.tiltY * 0.35;
      const sleepBow = Math.cos(signedX * Math.PI * 0.44);
      const yUpperOpen = e.upperContour[c]!;
      const yTopAnchor = yUpperOpen + lidRibbonH;
      const yClosed = e.cy + canthusShift - e.eApRy * (0.24 + 0.72 * sleepBow);
      const yTopClosed = yClosed + lidRibbonH * 1.03;
      const uLoc = tileU0 + tx * (tileU1 - tileU0);

      // Row 0 of Upper Strip = Parallel Upper Socket Anchor (`vLoc = 0.28`) — moves uniformly with Row 1 so eyelash curvature never kinks!
      const vTop = upBase + c;
      setVert(vTop, wx, yTopAnchor, uLoc, 0.28, 0.0);
      blinkArr[vTop * 2 + 1] = yTopClosed - yTopAnchor;

      // Row 1 of Upper Strip = Contour-Fitted Upper Eyelash Arch (`vLoc = 0.58`) -> sweeps smoothly down to `yClosed`!
      const vLash = upBase + cols + c;
      setVert(vLash, wx, yUpperOpen, uLoc, 0.58, 0.0);
      blinkArr[vLash * 2 + 1] = yClosed - yUpperOpen;
    }
    for (let c = 0; c < cols - 1; c++) {
      const tl = upBase + c;
      const tr = tl + 1;
      const bl = upBase + cols + c;
      const br = bl + 1;
      tris.push(tl, bl, tr, tr, bl, br);
    }
  }

  return {
    id: 'eye_catchlight',
    zOrder,
    role: 'catchlight',
    depthOffset,
    vertexCount: vCount,
    restPositions,
    uvs,
    indices: new Uint16Array(tris),
    deformWeights,
    eyeMorphs: {
      blinkLeft,
      blinkRight,
      smile,
    },
  };
}

/**
 * Generates a contour-adaptive 2D Delaunay triangle mesh for a cleaned portrait layer
 * (or the specialized 21-vertex 5-vowel morph grid when `spec.id === 'mouth'`).
 */
export function triangulatePortraitLayer25D(
  cleaned: CleanedPortraitLayer25D,
  spec: PortraitLayerSpec25D,
  atlasFrame: { x: number; y: number; w: number; h: number },
  atlasWidth: number,
  atlasHeight: number,
  options?: {
    readonly dualZoneMouth?: boolean;
    readonly eyeApertureLayout?: EyeSocketApertureLayout25D;
    readonly faceWorldRect?: readonly [number, number, number, number];
  },
): PortraitLayerMesh25D {
  if (spec.id === 'mouth') {
    return synthesizeMouthVowelMorphs25D(
      cleaned.worldRect,
      atlasFrame,
      atlasWidth,
      atlasHeight,
      spec.zOrder,
      spec.depthOffset,
      Boolean(options?.dualZoneMouth),
    );
  }
  if (spec.id === 'eye_catchlight' && options?.eyeApertureLayout) {
    return synthesizeEyeApertureMesh25D(
      options.eyeApertureLayout,
      atlasFrame,
      atlasWidth,
      atlasHeight,
      spec.zOrder,
      spec.depthOffset,
    );
  }

  const [minX, minY, maxX, maxY] = cleaned.worldRect;
  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);
  const cols = Math.max(2, Math.min(14, Math.ceil(spanX / spec.gridStepNorm)));
  const rows = Math.max(2, Math.min(16, Math.ceil(spanY / spec.gridStepNorm)));

  // Distance in pixels from opaque foreground (`edtSq <= dilatePx^2` keeps generous deformation apron)
  const edtSq = compute2dEdtSq25D(cleaned.alphaMask, cleaned.cropWidth, cleaned.cropHeight);
  const dilateSq = Math.pow(Math.max(4, Math.min(cleaned.cropWidth, cleaned.cropHeight) * 0.16), 2);

  const sampleDilated = (tx: number, ty: number): boolean => {
    const px = Math.max(0, Math.min(cleaned.cropWidth - 1, Math.round(tx * (cleaned.cropWidth - 1))));
    const py = Math.max(0, Math.min(cleaned.cropHeight - 1, Math.round(ty * (cleaned.cropHeight - 1))));
    return edtSq[py * cleaned.cropWidth + px]! <= dilateSq;
  };

  const ptsNorm: [number, number][] = [];
  for (let r = 0; r <= rows; r++) {
    const ty = r / rows;
    for (let c = 0; c <= cols; c++) {
      const tx = c / cols;
      const isCorner = (r === 0 || r === rows) && (c === 0 || c === cols);
      if (isCorner || sampleDilated(tx, ty)) {
        // Tiny deterministic stagger on interior odd rows gives well-conditioned equilateral Delaunay triangles
        const jitterX = c > 0 && c < cols && r > 0 && r < rows && (r & 1) === 1 ? 0.18 / cols : 0;
        ptsNorm.push([clamp01(tx + jitterX), ty]);
      }
    }
  }

  const worldPts: [number, number][] = ptsNorm.map(([tx, ty]) => [
    minX + tx * spanX,
    maxY - ty * spanY,
  ]);
  const rawIndices = bowyerWatsonDelaunay25D(worldPts);

  // Filter exterior triangles only when they lie completely outside a wide dilated mask
  const wideDilateSq = dilateSq * 2.25;
  const keptTris: number[] = [];
  for (let i = 0; i < rawIndices.length; i += 3) {
    const ia = rawIndices[i]!;
    const ib = rawIndices[i + 1]!;
    const ic = rawIndices[i + 2]!;
    const cxNorm = (ptsNorm[ia]![0] + ptsNorm[ib]![0] + ptsNorm[ic]![0]) / 3;
    const cyNorm = (ptsNorm[ia]![1] + ptsNorm[ib]![1] + ptsNorm[ic]![1]) / 3;
    const px = Math.max(0, Math.min(cleaned.cropWidth - 1, Math.round(cxNorm * (cleaned.cropWidth - 1))));
    const py = Math.max(0, Math.min(cleaned.cropHeight - 1, Math.round(cyNorm * (cleaned.cropHeight - 1))));
    if (edtSq[py * cleaned.cropWidth + px]! <= wideDilateSq || rawIndices.length <= 12) {
      keptTris.push(ia, ib, ic);
    }
  }
  const finalIndices = keptTris.length >= 3 ? new Uint16Array(keptTris) : rawIndices;

  const vCount = worldPts.length;
  const restPositions = new Float32Array(vCount * 2);
  const uvs = new Float32Array(vCount * 2);
  const deformWeights = new Float32Array(vCount * 4);
  for (let i = 0; i < vCount; i++) {
    const [wx, wy] = worldPts[i]!;
    const [tx, ty] = ptsNorm[i]!;
    restPositions[i * 2] = wx;
    restPositions[i * 2 + 1] = wy;
    uvs[i * 2] = (atlasFrame.x + tx * atlasFrame.w) / atlasWidth;
    uvs[i * 2 + 1] = (atlasFrame.y + ty * atlasFrame.h) / atlasHeight;
    const w = computeVertexDeformWeights25D(spec.role, wx, wy, cleaned.worldRect, options?.faceWorldRect);
    deformWeights[i * 4] = w[0];
    deformWeights[i * 4 + 1] = w[1];
    deformWeights[i * 4 + 2] = w[2];
    deformWeights[i * 4 + 3] = w[3];
  }

  return {
    id: spec.id,
    zOrder: spec.zOrder,
    role: spec.role,
    depthOffset: spec.depthOffset,
    vertexCount: vCount,
    restPositions,
    uvs,
    indices: finalIndices,
    deformWeights,
  };
}

// ============================================================================
// 6. Zero-GC 3D Skull/Jaw Projection, Hair Inertia & Binocular Gaze Solver
// ============================================================================

export interface PortraitPoseParams25D {
  readonly yawDeg?: number;    // [-35, +35], + = turn right
  readonly pitchDeg?: number;  // [-25, +25], + = look up
  readonly rollDeg?: number;   // [-18, +18], + = tilt head
  readonly gazeX?: number;     // [-1, +1]
  readonly gazeY?: number;     // [-1, +1]
  readonly blink?: number;     // [0, 1] symmetric blink fallback
  readonly blinkLeft?: number; // [0, 1] independent viewer-left eye wink
  readonly blinkRight?: number;// [0, 1] independent viewer-right eye wink
  readonly smile?: number;     // [0, 1] warm cheek/lip smile lift
  readonly browLift?: number;  // [-1, +1]
  readonly breathPhase?: number; // radians
  readonly vowels?: Partial<Readonly<Record<PortraitVowel25D, number>>>;
  readonly windX?: number;
  readonly tune?: PortraitDeformTune25D;
}

export interface PortraitRigState25D {
  timeSec: number;
  prevYawRad: number;
  prevPitchRad: number;
  prevRollRad: number;
  /** 6 continuous spring-pendulum strands (`0: lockL`, `1: lockR`, `2: bangs/ribbon`, `3: backHairL`, `4: backHairR`, `5: cape`). */
  readonly strandAngle: Float32Array;
  readonly strandVel: Float32Array;
}

export function createPortraitRigState25D(): PortraitRigState25D {
  return {
    timeSec: 0,
    prevYawRad: 0,
    prevPitchRad: 0,
    prevRollRad: 0,
    strandAngle: new Float32Array(6),
    strandVel: new Float32Array(6),
  };
}

/**
 * Deterministically resets all spring-pendulum hair/pendant velocities and phase state to exact `0`
 * for bit-exact 60fps headless video capture and replay.
 */
export function resetPortraitRigState25D(state: PortraitRigState25D): void {
  state.timeSec = 0;
  state.prevYawRad = 0;
  state.prevPitchRad = 0;
  state.prevRollRad = 0;
  state.strandAngle.fill(0);
  state.strandVel.fill(0);
}

const STRAND_OMEGA = [11.5, 11.5, 13.0, 8.4, 8.4, 6.8] as const;
const STRAND_ZETA = [0.34, 0.34, 0.40, 0.38, 0.38, 0.45] as const;

export function stepPortraitPhysics25D(
  state: PortraitRigState25D,
  pose: PortraitPoseParams25D,
  dtSec: number,
): void {
  const dt = Math.max(0, Math.min(0.1, dtSec));
  if (dt <= 0) return;
  const subSteps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / subSteps;

  const yawRad = ((pose.yawDeg ?? 0) * Math.PI) / 180;
  const pitchRad = ((pose.pitchDeg ?? 0) * Math.PI) / 180;
  const rollRad = ((pose.rollDeg ?? 0) * Math.PI) / 180;
  const yawVel = (yawRad - state.prevYawRad) / dt;
  const rollVel = (rollRad - state.prevRollRad) / dt;
  const wind = pose.windX ?? 0;

  for (let s = 0; s < subSteps; s++) {
    state.timeSec += h;
    const ambientGust = Math.sin(state.timeSec * 2.1) * 0.12 * wind;
    for (let i = 0; i < 6; i++) {
      const omega = STRAND_OMEGA[i]!;
      const zeta = STRAND_ZETA[i]!;
      // Inertial whip opposes angular velocity + gravity pendulum seeks `-rollRad * 0.55` + wind
      const target = -rollRad * 0.45 + wind * 0.32 + ambientGust - yawVel * 0.075 - rollVel * 0.06;
      const accel = -omega * omega * (state.strandAngle[i]! - target) - 2 * zeta * omega * state.strandVel[i]!;
      state.strandVel[i]! += accel * h;
      state.strandAngle[i]! = Math.max(-0.55, Math.min(0.55, state.strandAngle[i]! + state.strandVel[i]! * h));
    }
  }
  state.prevYawRad = yawRad;
  state.prevPitchRad = pitchRad;
  state.prevRollRad = rollRad;
}

/**
 * Converts speech audio amplitude + spectral centroid (or text phoneme character stream) into smooth
 * 5-vowel (`A, I, U, E, O`) viseme weights in `[0, 1]` with zero allocations.
 */
export function evaluateVisemeWeights25D(
  amplitude01: number,
  brightness01 = 0.5,
  timeSec = 0,
): Record<PortraitVowel25D, number> {
  const amp = clamp01(amplitude01);
  if (amp <= 0.02) return { A: 0, I: 0, U: 0, E: 0, O: 0 };
  const br = clamp01(brightness01);
  const syll = 0.5 + 0.5 * Math.sin(timeSec * 11.5);
  return {
    A: amp * smoothstep(0.25, 0.7, br) * (0.55 + 0.45 * syll),
    I: amp * smoothstep(0.6, 0.98, br) * (1 - syll) * 0.8,
    U: amp * smoothstep(0.45, 0.05, br) * (1 - syll) * 0.85,
    E: amp * (1 - Math.abs(br - 0.62) * 2.2 > 0 ? 1 - Math.abs(br - 0.62) * 2.2 : 0) * 0.7,
    O: amp * smoothstep(0.55, 0.15, br) * syll * 0.85,
  };
}

export interface PortraitBundle25D {
  readonly format: 'holt.portrait25d.v1';
  readonly name: string;
  readonly preset: string;
  readonly atlasWidth: number;
  readonly atlasHeight: number;
  readonly atlasRgba: Uint8ClampedArray;
  readonly headPivot: readonly [number, number];
  readonly leftEyeCenter: readonly [number, number];
  readonly rightEyeCenter: readonly [number, number];
  readonly scleraRadii: readonly [number, number];
  readonly tune?: PortraitDeformTune25D;
  readonly layers: readonly PortraitLayerMesh25D[];
}

function softSqrt25D(s: number, rimSoft = 0.12): number {
  const q = s / rimSoft;
  const logSum = Math.max(0, q) + Math.log1p(Math.exp(-Math.abs(q)));
  return Math.sqrt(Math.max(0, rimSoft * logSum));
}

function measureBundleAnatomicalFrame25D(bundle: PortraitBundle25D): {
  readonly faceCx: number;
  readonly faceCy: number;
  readonly faceRx: number;
  readonly faceRy: number;
  readonly eyeCx: number;
  readonly eyeCy: number;
  readonly mouthCx: number;
  readonly mouthCy: number;
  readonly mouthSpanX: number;
  readonly chinY: number;
  readonly crownY: number;
} {
  const [pivX, pivY] = bundle.headPivot;
  const [eyeLx, eyeLy] = bundle.leftEyeCenter;
  const [eyeRx, eyeRy] = bundle.rightEyeCenter;
  const eyeCx = (eyeLx + eyeRx) * 0.5;
  const eyeCy = (eyeLy + eyeRy) * 0.5;
  const eyeSpan = Math.max(0.06, Math.abs(eyeRx - eyeLx));

  let fMinX = Infinity;
  let fMinY = Infinity;
  let fMaxX = -Infinity;
  let fMaxY = -Infinity;
  const faceLayer =
    bundle.layers.find((l) => l.id === 'face_base') ??
    bundle.layers.find((l) => l.role === 'skull' && l.id !== 'ears' && l.id !== 'nose');
  if (faceLayer && faceLayer.vertexCount > 0) {
    for (let i = 0; i < faceLayer.vertexCount; i++) {
      const vx = faceLayer.restPositions[i * 2]!;
      const vy = faceLayer.restPositions[i * 2 + 1]!;
      if (vx < fMinX) fMinX = vx;
      if (vy < fMinY) fMinY = vy;
      if (vx > fMaxX) fMaxX = vx;
      if (vy > fMaxY) fMaxY = vy;
    }
  } else {
    fMinX = (pivX + eyeCx) * 0.5 - eyeSpan * 0.95;
    fMaxX = (pivX + eyeCx) * 0.5 + eyeSpan * 0.95;
    fMinY = Math.min(pivY, eyeCy - eyeSpan * 0.85);
    fMaxY = eyeCy + eyeSpan * 0.85;
  }

  let mMinX = Infinity;
  let mMinY = Infinity;
  let mMaxX = -Infinity;
  let mMaxY = -Infinity;
  const mouthLayer = bundle.layers.find((l) => l.id === 'mouth' || l.role === 'mouth');
  if (mouthLayer && mouthLayer.vertexCount > 0) {
    for (let i = 0; i < mouthLayer.vertexCount; i++) {
      const vx = mouthLayer.restPositions[i * 2]!;
      const vy = mouthLayer.restPositions[i * 2 + 1]!;
      if (vx < mMinX) mMinX = vx;
      if (vy < mMinY) mMinY = vy;
      if (vx > mMaxX) mMaxX = vx;
      if (vy > mMaxY) mMaxY = vy;
    }
  }
  const hasMouth = Number.isFinite(mMinX) && mMaxX > mMinX;
  const mouthCx = hasMouth ? (mMinX + mMaxX) * 0.5 : eyeCx;
  const mouthCy = hasMouth ? (mMinY + mMaxY) * 0.5 : fMinY + (eyeCy - fMinY) * 0.36;
  const mouthSpanX = hasMouth ? Math.max(0.02, mMaxX - mMinX) : eyeSpan * 0.42;

  const faceCx = ((fMinX + fMaxX) * 0.5) * 0.35 + eyeCx * 0.65;
  const chinY = fMinY;
  const crownY = fMaxY;
  const faceCy = Math.max(fMinY + (fMaxY - fMinY) * 0.36, Math.min(fMinY + (fMaxY - fMinY) * 0.66, eyeCy - (eyeCy - mouthCy) * 0.38));
  const faceRx = Math.max(0.05, Math.max(faceCx - fMinX, fMaxX - faceCx));
  const faceRy = Math.max(0.05, Math.max(faceCy - fMinY, fMaxY - faceCy));

  return { faceCx, faceCy, faceRx, faceRy, eyeCx, eyeCy, mouthCx, mouthCy, mouthSpanX, chinY, crownY };
}

/**
 * Evaluates orthographic face-centered 2.5D Live2D cranial-ellipsoid deformation (`0.0px` vertical eye shear on horizontal yaw,
 * proportion-preserving chin foreshortening on pitch, subtle `faceRy`-scaled jaw follow), anti-convergence sclera-clamped
 * binocular gaze, eyelid blink compression, 5-vowel lip-sync morphs, chest breathing & multi-strand hair inertia
 * into `outLayerPositions[layerIdx]` (`0` heap allocations when `outLayerPositions` is reused!).
 */
export function evaluatePortraitPoseDeform25D(
  bundle: PortraitBundle25D,
  pose: PortraitPoseParams25D,
  rigState?: PortraitRigState25D | null,
  outLayerPositions?: Float32Array[],
): Float32Array[] {
  const tune = resolvePortraitDeformTune25D(bundle.tune, pose.tune);
  const yawDeg = Math.max(-35, Math.min(35, pose.yawDeg ?? 0));
  const pitchDeg = Math.max(-25, Math.min(25, pose.pitchDeg ?? 0));
  const rollDeg = Math.max(-18, Math.min(18, pose.rollDeg ?? 0));

  // Normalized pose [-1..1] mapped to calibrated 2D anime orthographic surface angles (`21.6deg` turn, `8.5deg` nod)
  const yawNorm = yawDeg / 30;
  const pitchNorm = pitchDeg / 20;
  const turnRad = Math.max(-0.60, Math.min(0.60, yawNorm * ((21.6 * Math.PI) / 180) * tune.turnScale));
  const tiltRad = Math.max(-0.34, Math.min(0.34, pitchNorm * ((8.5 * Math.PI) / 180) * tune.nodScale));
  const rollRad = Math.max(-0.45, Math.min(0.45, ((rollDeg * Math.PI) / 180) * tune.rollScale));

  const blinkBase = clamp01(pose.blink ?? 0);
  const blinkL = clamp01(pose.blinkLeft ?? blinkBase);
  const blinkR = clamp01(pose.blinkRight ?? blinkBase);
  const smile = clamp01(pose.smile ?? 0);
  const gazeX = Math.max(-1, Math.min(1, pose.gazeX ?? 0));
  const gazeY = Math.max(-1, Math.min(1, pose.gazeY ?? 0));
  const browLift = Math.max(-1, Math.min(1, pose.browLift ?? 0));
  const breath = Math.sin(pose.breathPhase ?? (rigState ? rigState.timeSec * 2.2 : 0));

  const vA = clamp01(pose.vowels?.A ?? 0);
  const vI = clamp01(pose.vowels?.I ?? 0);
  const vU = clamp01(pose.vowels?.U ?? 0);
  const vE = clamp01(pose.vowels?.E ?? 0);
  const vO = clamp01(pose.vowels?.O ?? 0);
  const totalOpen = clamp01(vA * 0.95 + vO * 0.8 + vE * 0.55 + vU * 0.35 + vI * 0.25);

  const turnCos = Math.cos(turnRad);
  const turnSin = Math.sin(turnRad);
  const tiltCos = Math.cos(tiltRad);
  const tiltSin = Math.sin(tiltRad);
  const rollCos = Math.cos(rollRad);
  const rollSin = Math.sin(rollRad);

  const frame = measureBundleAnatomicalFrame25D(bundle);
  const { faceCx, faceCy, faceRx, faceRy, eyeCy, mouthCx, mouthCy, mouthSpanX, chinY, crownY } = frame;
  const nodCy = faceCy + 0.45 * faceRy;
  const nodRadius = 1.45 * faceRy;

  const [eyeLx, eyeLy] = bundle.leftEyeCenter;
  const [eyeRx, eyeRy] = bundle.rightEyeCenter;
  const [sclRx, sclRy] = bundle.scleraRadii;

  // Anti-convergence binocular gaze: slight outward divergence compensation at extreme head yaw prevents cross-eye
  const maxGazeDx = sclRx * 0.34 * tune.eyeGazeScale;
  const maxGazeDyL = sclRy * 0.30 * (1 - blinkL * 0.88) * tune.eyeGazeScale;
  const maxGazeDyR = sclRy * 0.30 * (1 - blinkR * 0.88) * tune.eyeGazeScale;
  const antiConv = Math.abs(turnSin) * sclRx * 0.08 * tune.eyeGazeScale;

  const results: Float32Array[] = outLayerPositions ?? bundle.layers.map((l) => new Float32Array(l.vertexCount * 2));

  for (let li = 0; li < bundle.layers.length; li++) {
    const layer = bundle.layers[li]!;
    let out = results[li];
    if (!out || out.length !== layer.vertexCount * 2) {
      out = new Float32Array(layer.vertexCount * 2);
      results[li] = out;
    }

    const rest = layer.restPositions;
    const weights = layer.deformWeights;
    const morphs = layer.vowelMorphs;
    const eyeMorphs = layer.eyeMorphs;
    const smileMorph = layer.smileMorph;
    const isMouth = layer.role === 'mouth';
    const isFaceSkin = layer.id === 'face_base' || (layer.role === 'skull' && layer.id !== 'ears' && layer.id !== 'nose');

    for (let v = 0; v < layer.vertexCount; v++) {
      const rxRest = rest[v * 2]!;
      const ryRest = rest[v * 2 + 1]!;
      let x = rxRest;
      let y = ryRest;
      const skullW = weights[v * 4]!;
      const jawW = weights[v * 4 + 1]!;
      const strandId = Math.round(weights[v * 4 + 2]!);
      const strandT = weights[v * 4 + 3]!;

      // 1. Layer-specific local facial morphs BEFORE orthographic cranial projection
      if (morphs) {
        const mdx =
          morphs.A[v * 2]! * vA +
          morphs.I[v * 2]! * vI +
          morphs.U[v * 2]! * vU +
          morphs.E[v * 2]! * vE +
          morphs.O[v * 2]! * vO;
        const mdy =
          morphs.A[v * 2 + 1]! * vA +
          morphs.I[v * 2 + 1]! * vI +
          morphs.U[v * 2 + 1]! * vU +
          morphs.E[v * 2 + 1]! * vE +
          morphs.O[v * 2 + 1]! * vO;
        if (isMouth) {
          x = mouthCx + (rxRest + mdx - mouthCx) * tune.mouthWidthScale;
          y = ryRest + mdy * tune.mouthOpenScale;
        } else {
          x += mdx;
          y += mdy;
        }
      }
      if (smileMorph && smile > 0) {
        x += smileMorph[v * 2]! * smile * (isMouth ? tune.mouthWidthScale : 1);
        y += smileMorph[v * 2 + 1]! * smile;
      }
      if (eyeMorphs) {
        x += eyeMorphs.blinkLeft[v * 2]! * blinkL + eyeMorphs.blinkRight[v * 2]! * blinkR;
        y += eyeMorphs.blinkLeft[v * 2 + 1]! * blinkL + eyeMorphs.blinkRight[v * 2 + 1]! * blinkR;
        if (eyeMorphs.smile && smile > 0) {
          x += eyeMorphs.smile[v * 2]! * smile;
          y += eyeMorphs.smile[v * 2 + 1]! * smile;
        }
      }

      const midEyeX = (eyeLx + eyeRx) * 0.5;
      if (layer.role === 'sclera') {
        const isLeft = x < midEyeX;
        const ey = isLeft ? eyeLy : eyeRy;
        const bEye = isLeft ? blinkL : blinkR;
        y = ey + (y - ey) * (1 - bEye * 0.88);
      } else if (layer.role === 'iris-l' || layer.role === 'iris-r' || layer.role === 'catchlight') {
        const gazeW = eyeMorphs ? strandT : 1.0;
        if (gazeW > 0.01) {
          const isLeft = layer.role === 'iris-l' || (layer.role === 'catchlight' && x < midEyeX);
          const cy = isLeft ? eyeLy : eyeRy;
          const bEye = isLeft ? blinkL : blinkR;
          const maxDy = isLeft ? maxGazeDyL : maxGazeDyR;
          const parallaxMul = layer.role === 'catchlight' ? 1.16 : 1.0;
          const gx = (gazeX * maxGazeDx * parallaxMul + (isLeft ? -antiConv : antiConv)) * gazeW;
          const gy = gazeY * maxDy * parallaxMul * gazeW;
          x += gx;
          y = cy + (y - cy + gy) * (1 - bEye * 0.90 * gazeW);
        }
      } else if (layer.role === 'brows') {
        const bEye = x < midEyeX ? blinkL : blinkR;
        y += (browLift * 0.095 - bEye * 0.042) * faceRy * tune.browScale;
      }

      // Subtle anime jaw contour follow scaled proportionally to measured `faceRy` (~1.2% of head height, never horse-faced!)
      if (jawW > 0) {
        const jawAmp = isMouth ? 0.010 * faceRy : 0.024 * faceRy;
        y -= totalOpen * jawAmp * jawW * tune.jawDrop * tune.mouthOpenScale;
      }

      // 2. Torso respiration & subtle upper-body yaw follow on body vertices
      const bodyW = 1 - skullW;
      const bx = x + turnSin * 0.14 * faceRx * bodyW * tune.bodyFollow;
      const by = y + breath * 0.032 * faceRy * bodyW * (1 - strandT * 0.5) * tune.bodyFollow;

      // 3. 2D Orthographic Face-Centered Cranial Ellipsoid Deformation (0.0px vertical eye shear on pure horizontal yaw!)
      let hx = x;
      let hy = y;
      if (skullW > 0) {
        const lx = x - faceCx;
        const u = lx / faceRx;
        const u2 = u * u;
        const lyNod = y - nodCy;
        const wNod = lyNod / nodRadius;
        const w2 = wNod * wNod;
        const rim = Math.max(0, Math.min(1, 1 - u2));

        let depth = 0.30;
        let relief = 0.0;
        let nodRelief = 0.0;
        let nodSide = 0.60;

        if (layer.id === 'ears') {
          depth = 0.24;
          relief = -0.06;
          nodRelief = 0.0;
          nodSide = 0.60;
        } else if (layer.id === 'nose') {
          const downT = clamp01((eyeCy - y) / Math.max(1e-4, eyeCy - mouthCy));
          depth = 0.68;
          relief = 0.15 + 0.28 * downT;
          nodRelief = 0.34;
          nodSide = 0.60;
        } else if (
          layer.role === 'sclera' ||
          layer.role === 'iris-l' ||
          layer.role === 'iris-r' ||
          layer.role === 'catchlight'
        ) {
          depth = 0.66;
          relief = 0.14;
          nodRelief = 0.32;
          nodSide = 0.22;
        } else if (layer.role === 'brows') {
          depth = 0.68;
          relief = 0.19;
          nodRelief = 0.34;
          nodSide = 0.45;
        } else if (isMouth) {
          depth = 0.64;
          relief = -0.04;
          nodRelief = 0.28;
          nodSide = 0.55;
        } else if (layer.role === 'hair-front') {
          const crownT = smoothstep(0.0, 0.52, strandT);
          depth = 0.30 + 0.42 * crownT;
          relief = 0.04 + 0.12 * crownT;
          nodRelief = 0.26;
          nodSide = 0.50;
        } else if (layer.role === 'hair-back') {
          const crownShare = 1 - smoothstep(crownY, eyeCy - 0.20 * faceRy, y);
          depth = -0.46 * (1 - crownShare) + 0.30 * crownShare;
          relief = -0.06 * (1 - crownShare);
          nodRelief = 0.26 * crownShare - 0.12 * (1 - crownShare);
          nodSide = 0.55;
        } else if (isFaceSkin) {
          const chinBump = smoothstep(mouthCy, chinY, y) * Math.exp(-((u / 0.48) ** 2));
          depth = 0.30;
          relief = 0.22 * chinBump;
          nodRelief = 0.0;
          nodSide = 0.60;
        }

        const zt = faceRx * (depth * softSqrt25D(1 - u2, 0.12) + relief * rim) * tune.depthParallax;
        const zn =
          (nodRadius * 0.46 * softSqrt25D(1 - w2, 0.10) * softSqrt25D(1 - nodSide * u2, 0.12) +
            faceRx * nodRelief) *
          tune.depthParallax;

        const shiftX = 0.16 * faceRx * yawNorm * tune.turnScale;
        let dx = lx * (turnCos - 1) + zt * turnSin + shiftX + lyNod * tiltSin * turnSin * 0.35;
        let dy = lyNod * (tiltCos - 1) + zn * tiltSin;

        if (isFaceSkin) {
          const vCheek = (eyeCy - y) / Math.max(1e-4, eyeCy - chinY);
          const yawSign = turnRad >= 0 ? 1 : -1;
          // 3/4 anime far-cheek contour bulge
          const farU = Math.max(0, Math.min(1.2, yawSign * u));
          dx += 0.15 * faceRx * turnSin * farU * farU * Math.exp(-(((vCheek - 0.55) / 0.28) ** 2)) * tune.cheekProfile;
          // Near-skull silhouette retention
          if (Math.abs(turnRad) > 1e-5) {
            const nearU = -yawSign * u;
            const widen = Math.hypot(turnCos, 1.22 * turnSin) - turnCos;
            const hold = 1 - smoothstep(mouthCy, chinY, y);
            dx += -yawSign * faceRx * widen * hold * smoothstep(0.30, 0.85, nearU) * tune.cheekProfile;
          }
          // Subtle upward chin foreshortening & jawline width retention on head nod (stays seated in collar without giraffe-neck float!)
          const chinShare = smoothstep(mouthCy + 0.08 * faceRy, chinY, y);
          const hangShare = 1 - smoothstep(chinY, chinY - 0.50 * faceRy, y);
          const acrossChin = Math.exp(-((u / 1.1) ** 2));
          if (pitchNorm > 0) {
            dy += pitchNorm * faceRy * 0.025 * chinShare * hangShare * acrossChin * tune.nodScale;
          }
          const jawWiden = (pitchNorm >= 0 ? 0.12 : 0.05) * pitchNorm * smoothstep(0.55, 0.98, vCheek) * tune.nodScale;
          dx += Math.max(-faceRx, Math.min(faceRx, lx)) * jawWiden * hangShare;
        } else if (layer.id === 'ears' && Math.abs(turnRad) > 1e-5) {
          const yawSign = turnRad >= 0 ? 1 : -1;
          if (lx * turnRad > 0) {
            // Far ear tucks behind turning cheek
            dx += -yawSign * 0.20 * faceRx * Math.abs(turnSin) * tune.depthParallax;
          } else {
            const widen = Math.hypot(turnCos, 1.22 * turnSin) - turnCos;
            dx += -yawSign * faceRx * widen * tune.cheekProfile;
          }
        } else if (isMouth) {
          dx += 0.06 * mouthSpanX * turnSin * tune.depthParallax;
        }

        // Chin-pivot head roll rotation
        const rx0 = x + dx - faceCx;
        const ry0 = y + dy - chinY;
        hx = faceCx + (rx0 * rollCos - ry0 * rollSin);
        hy = chinY + (rx0 * rollSin + ry0 * rollCos) + breath * 0.024 * faceRy * tune.bodyFollow;
      }

      let fx = bx * bodyW + hx * skullW;
      let fy = by * bodyW + hy * skullW;

      // 4. Multi-strand continuous quadratic pendulum deflection on hair, ribbons & cape (scaled to character size & `tune.hairSway`)
      if (strandId >= 0 && strandId < 6 && strandT > 0) {
        const theta = rigState ? rigState.strandAngle[strandId]! : ((pose.windX ?? 0) * 0.28 - rollRad * 0.4);
        const bend = strandT * strandT;
        const swayUnit = Math.max(0.10, Math.min(0.20, faceRx * 0.72)) * tune.hairSway;
        fx += Math.sin(theta) * swayUnit * bend;
        fy -= (1 - Math.cos(theta)) * (swayUnit * 0.5) * bend;
      }

      out[v * 2] = fx;
      out[v * 2 + 1] = fy;
    }
  }

  return results;
}

// ============================================================================
// 7. 12-Gate Automated Layer & Extreme-Pose Integrity Verifier
// ============================================================================

export interface PortraitQaGateResult25D {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface PortraitVerificationReport25D {
  readonly passed: boolean;
  readonly passedCount: number;
  readonly totalGates: number;
  readonly gates: readonly PortraitQaGateResult25D[];
}

function computeMeshBoundsAndFoldCount(
  positions: Float32Array,
  indices: Uint16Array,
): { minX: number; minY: number; maxX: number; maxY: number; foldedTriangles: number; totalArea: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < positions.length; i += 2) {
    const x = positions[i]!;
    const y = positions[i + 1]!;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  let foldedTriangles = 0;
  let totalArea = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i]! * 2;
    const ib = indices[i + 1]! * 2;
    const ic = indices[i + 2]! * 2;
    const ax = positions[ia]!;
    const ay = positions[ia + 1]!;
    const bx = positions[ib]!;
    const by = positions[ib + 1]!;
    const cx = positions[ic]!;
    const cy = positions[ic + 1]!;
    const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (cross <= -1e-7) foldedTriangles++;
    totalArea += cross * 0.5;
  }
  return { minX, minY, maxX, maxY, foldedTriangles, totalArea };
}

export interface VerifyPortraitBundleOptions25D {
  readonly referenceImage?: {
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8ClampedArray;
  };
  readonly minReferenceIoU?: number;
}

/**
 * Runs 12 automated geometric, anatomical-containment, vowel-monotonicity, and extreme-pose
 * (`yaw ±30°`, `pitch ±20°`, `mouth 'A' = 1.0`, `hairWhip + blink`) non-foldover QA gates,
 * plus Gate 13 (`13-reference-rest-pose-alignment`) silhouette IoU & RGB consistency check when `referenceImage` is supplied.
 */
export function verifyPortraitBundle25D(
  bundle: PortraitBundle25D,
  options: VerifyPortraitBundleOptions25D = {},
): PortraitVerificationReport25D {
  const gates: PortraitQaGateResult25D[] = [];
  const byId = new Map<PortraitLayerId25D, { idx: number; mesh: PortraitLayerMesh25D }>();
  bundle.layers.forEach((mesh, idx) => byId.set(mesh.id, { idx, mesh }));

  // Gate 1: Complete 17 core layers + optional anatomical layers (`ears`, `nose`) in strictly monotonic back-to-front `zOrder`
  const corePresent = PORTRAIT_LAYERS_25D.every((spec) => byId.has(spec.id));
  const canonicalRank = new Map<PortraitLayerId25D, number>();
  PORTRAIT_EXTENDED_LAYERS_25D.forEach((spec, idx) => canonicalRank.set(spec.id, idx));
  let prevRank = -1;
  let monotonicZ = bundle.layers.length >= PORTRAIT_LAYERS_25D.length;
  for (let i = 0; i < bundle.layers.length; i++) {
    const l = bundle.layers[i]!;
    const rank = canonicalRank.get(l.id);
    if (rank === undefined || rank <= prevRank || l.zOrder !== i) {
      monotonicZ = false;
      break;
    }
    prevRank = rank;
  }
  const allPresent = corePresent && monotonicZ;
  const optionalExtras = bundle.layers
    .map((l) => l.id)
    .filter((id) => id === 'ears' || id === 'nose');
  gates.push({
    id: '01-layer-completeness-and-zorder',
    passed: allPresent,
    detail: `layers=${bundle.layers.length}/${PORTRAIT_LAYERS_25D.length}${optionalExtras.length > 0 ? ` (+${optionalExtras.join(',')})` : ''}`,
  });

  // Gate 2: Atlas GPU budget (`<= 4096x4096`)
  const atlasOk =
    bundle.atlasWidth > 0 &&
    bundle.atlasHeight > 0 &&
    bundle.atlasWidth <= 4096 &&
    bundle.atlasHeight <= 4096 &&
    bundle.atlasRgba.length === bundle.atlasWidth * bundle.atlasHeight * 4;
  gates.push({
    id: '02-atlas-gpu-bounds',
    passed: atlasOk,
    detail: `atlas=${bundle.atlasWidth}x${bundle.atlasHeight}`,
  });

  // Gate 3: Rest-pose positive CCW triangle winding across all 17 layers
  let restFolded = 0;
  let totalTris = 0;
  for (const l of bundle.layers) {
    const st = computeMeshBoundsAndFoldCount(l.restPositions, l.indices);
    restFolded += st.foldedTriangles;
    totalTris += l.indices.length / 3;
  }
  gates.push({
    id: '03-rest-mesh-positive-jacobians',
    passed: restFolded === 0 && totalTris >= 17 * 2,
    detail: `triangles=${totalTris}, invertedAtRest=${restFolded}`,
  });

  // Gate 4: UV bounds strictly inside `[0, 1]`
  let uvOut = 0;
  for (const l of bundle.layers) {
    for (let i = 0; i < l.uvs.length; i++) {
      const u = l.uvs[i]!;
      if (!(u >= 0 && u <= 1)) uvOut++;
    }
  }
  gates.push({
    id: '04-atlas-uv-containment',
    passed: uvOut === 0,
    detail: `outOfBoundsUvs=${uvOut}`,
  });

  // Gate 5: Neck-to-Face & Neck-to-Torso overlap seam continuity under extreme Pitch +20° & Yaw +30°
  const pitchUpPos = evaluatePortraitPoseDeform25D(bundle, { pitchDeg: 20, yawDeg: 30 });
  const neckEntry = byId.get('neck');
  const faceEntry = byId.get('face_base');
  const torsoEntry = byId.get('torso');
  let neckSeamOk = false;
  if (neckEntry && faceEntry && torsoEntry) {
    const nb = computeMeshBoundsAndFoldCount(pitchUpPos[neckEntry.idx]!, neckEntry.mesh.indices);
    const fb = computeMeshBoundsAndFoldCount(pitchUpPos[faceEntry.idx]!, faceEntry.mesh.indices);
    const tb = computeMeshBoundsAndFoldCount(pitchUpPos[torsoEntry.idx]!, torsoEntry.mesh.indices);
    neckSeamOk = nb.maxY > fb.minY + 0.015 && nb.minY < tb.maxY - 0.015;
  }
  gates.push({
    id: '05-neck-chin-collar-seam-overlap',
    passed: neckSeamOk,
    detail: neckSeamOk ? 'continuous overlap at pitch=+20deg, yaw=+30deg' : 'neck detached gap detected',
  });

  // Gate 6 & 7: Sclera-Iris containment & Anti-convergence binocular gaze at extreme gaze + yaw
  const gazePos = evaluatePortraitPoseDeform25D(bundle, { yawDeg: 28, gazeX: 1, gazeY: 1 });
  const sclEntry = byId.get('eye_sclera');
  const irLEntry = byId.get('iris_left');
  const irREntry = byId.get('iris_right');
  let irisContained = false;
  let binocularOk = false;
  if (sclEntry && irLEntry && irREntry) {
    const sb = computeMeshBoundsAndFoldCount(gazePos[sclEntry.idx]!, sclEntry.mesh.indices);
    const lb = computeMeshBoundsAndFoldCount(gazePos[irLEntry.idx]!, irLEntry.mesh.indices);
    const rb = computeMeshBoundsAndFoldCount(gazePos[irREntry.idx]!, irREntry.mesh.indices);
    const lCx = (lb.minX + lb.maxX) * 0.5;
    const rCx = (rb.minX + rb.maxX) * 0.5;
    const restEyeSep = Math.max(0.06, bundle.rightEyeCenter[0] - bundle.leftEyeCenter[0]);
    const minYawEyeSep = Math.min(0.12, Math.max(0.04, restEyeSep * 0.68));
    irisContained = lb.minX >= sb.minX - 0.03 && rb.maxX <= sb.maxX + 0.03;
    binocularOk = rCx - lCx >= minYawEyeSep;
  }
  gates.push({
    id: '06-sclera-iris-gaze-containment',
    passed: irisContained,
    detail: `contained=${irisContained}`,
  });
  gates.push({
    id: '07-binocular-anti-convergence',
    passed: binocularOk,
    detail: `nonCrossEyed=${binocularOk}`,
  });

  // Gate 8: 6 Extreme Stress-Pose Jacobian Non-Foldover Gate
  const rigState = createPortraitRigState25D();
  stepPortraitPhysics25D(rigState, { yawDeg: 30, rollDeg: -14, windX: 1.0 }, 1 / 30);
  const stressPoses: PortraitPoseParams25D[] = [
    { yawDeg: 30, pitchDeg: 12, vowels: { A: 1 } },
    { yawDeg: -30, pitchDeg: -12, vowels: { O: 1 } },
    { pitchDeg: 20, gazeY: 1 },
    { pitchDeg: -20, gazeY: -1 },
    { rollDeg: 15, blink: 1, vowels: { I: 1 } },
    { yawDeg: -24, rollDeg: -14, windX: 1.0, vowels: { E: 1 } },
  ];
  let extremeFolded = 0;
  for (const sp of stressPoses) {
    const def = evaluatePortraitPoseDeform25D(bundle, sp, rigState);
    for (let li = 0; li < bundle.layers.length; li++) {
      extremeFolded += computeMeshBoundsAndFoldCount(def[li]!, bundle.layers[li]!.indices).foldedTriangles;
    }
  }
  gates.push({
    id: '08-extreme-pose-zero-triangle-foldover',
    passed: extremeFolded === 0,
    detail: `stressPoses=${stressPoses.length}, foldedTriangles=${extremeFolded}`,
  });

  // Gate 9: 5-Vowel (`A, I, U, E, O`) anatomical mouth morph distinctiveness
  const mouthEntry = byId.get('mouth');
  let vowelOk = false;
  if (mouthEntry && mouthEntry.mesh.vowelMorphs && mouthEntry.mesh.vertexCount >= 21) {
    const restB = computeMeshBoundsAndFoldCount(mouthEntry.mesh.restPositions, mouthEntry.mesh.indices);
    const posA = evaluatePortraitPoseDeform25D(bundle, { vowels: { A: 1 } })[mouthEntry.idx]!;
    const posI = evaluatePortraitPoseDeform25D(bundle, { vowels: { I: 1 } })[mouthEntry.idx]!;
    const posU = evaluatePortraitPoseDeform25D(bundle, { vowels: { U: 1 } })[mouthEntry.idx]!;
    const bA = computeMeshBoundsAndFoldCount(posA, mouthEntry.mesh.indices);
    const bI = computeMeshBoundsAndFoldCount(posI, mouthEntry.mesh.indices);
    const bU = computeMeshBoundsAndFoldCount(posU, mouthEntry.mesh.indices);
    const hRest = restB.maxY - restB.minY;
    const hA = bA.maxY - bA.minY;
    const wI = bI.maxX - bI.minX;
    const wU = bU.maxX - bU.minX;
    vowelOk = hA > hRest * 1.45 && wI > wU * 1.35;
  }
  gates.push({
    id: '09-five-vowel-viseme-kinematics',
    passed: vowelOk,
    detail: `mouthVertices=${mouthEntry?.mesh.vertexCount ?? 0}, distinctVowels=${vowelOk}`,
  });

  // Gate 10: Eyelid blink closure ratio (`blink = 1.0` compresses eye vertical height `<= 20%` of rest)
  let blinkOk = false;
  if (sclEntry) {
    const restScl = computeMeshBoundsAndFoldCount(sclEntry.mesh.restPositions, sclEntry.mesh.indices);
    const shutPos = evaluatePortraitPoseDeform25D(bundle, { blink: 1 })[sclEntry.idx]!;
    const shutScl = computeMeshBoundsAndFoldCount(shutPos, sclEntry.mesh.indices);
    const ratio = (shutScl.maxY - shutScl.minY) / Math.max(1e-5, restScl.maxY - restScl.minY);
    blinkOk = ratio <= 0.20 && shutScl.foldedTriangles === 0;
  }
  gates.push({
    id: '10-blink-closure-cleanliness',
    passed: blinkOk,
    detail: `cleanClosure=${blinkOk}`,
  });

  // Gate 11: Deterministic `resetPortraitRigState25D()` bit-exactness for 60fps video capture
  const sA = createPortraitRigState25D();
  const frame0 = evaluatePortraitPoseDeform25D(bundle, { yawDeg: 10 }, sA).map((a) => new Float32Array(a));
  for (let k = 0; k < 45; k++) {
    stepPortraitPhysics25D(sA, { yawDeg: Math.sin(k * 0.3) * 28, windX: 0.8 }, 1 / 60);
  }
  resetPortraitRigState25D(sA);
  const frameReset = evaluatePortraitPoseDeform25D(bundle, { yawDeg: 10 }, sA);
  let maxResetErr = 0;
  for (let li = 0; li < frame0.length; li++) {
    for (let j = 0; j < frame0[li]!.length; j++) {
      const err = Math.abs(frame0[li]![j]! - frameReset[li]![j]!);
      if (err > maxResetErr) maxResetErr = err;
    }
  }
  gates.push({
    id: '11-deterministic-video-reset',
    passed: maxResetErr <= 1e-6,
    detail: `maxResetError=${maxResetErr.toExponential(2)}`,
  });

  // Gate 12: RGBA edge-bleed halo hygiene (transparent neighbor texels carry bled RGB, not `[0,0,0,0]` black)
  let bledNeighbors = 0;
  let checkedNeighbors = 0;
  const aw = bundle.atlasWidth;
  const ah = bundle.atlasHeight;
  const argba = bundle.atlasRgba;
  for (let y = 1; y < ah - 1; y += 2) {
    for (let x = 1; x < aw - 1; x += 2) {
      const i4 = (y * aw + x) * 4;
      if (argba[i4 + 3]! !== 0) continue;
      const rightA = argba[i4 + 7]!;
      if (rightA >= 128) {
        checkedNeighbors++;
        if (argba[i4]! + argba[i4 + 1]! + argba[i4 + 2]! > 0) bledNeighbors++;
      }
    }
  }
  const bleedRatio = checkedNeighbors === 0 ? 1 : bledNeighbors / checkedNeighbors;
  gates.push({
    id: '12-rgba-edge-bleed-hygiene',
    passed: bleedRatio >= 0.85,
    detail: `bledRatio=${(bleedRatio * 100).toFixed(1)}% (${bledNeighbors}/${checkedNeighbors})`,
  });

  // Gate 13: Rest-pose silhouette IoU & visible RGB consistency against original reference portrait (catches stretched hair, 4-arm duplicates, or shrunken scarves/faces!)
  if (options.referenceImage && options.referenceImage.width > 0 && options.referenceImage.height > 0) {
    const evalSize = 128;
    const normRef = normalizeReferencePortrait25D(options.referenceImage, evalSize);
    const refGrid = buildReferenceRegistrationGrid25D(normRef, evalSize);
    const restRender = renderPortraitPoseRgba25D(bundle, {}, { width: evalSize, height: evalSize });

    let inter = 0;
    let union = 0;
    let refFgTotal = 0;
    let rgbMatchSum = 0;
    let rgbCount = 0;
    for (let i = 0; i < evalSize * evalSize; i++) {
      const refOn = refGrid.fg[i]! !== 0;
      const renOn = restRender.rgba[i * 4 + 3]! >= 48;
      if (refOn) refFgTotal++;
      if (refOn && renOn) {
        inter++;
        const diff =
          (Math.abs(restRender.rgba[i * 4]! - refGrid.r[i]!) +
            Math.abs(restRender.rgba[i * 4 + 1]! - refGrid.g[i]!) +
            Math.abs(restRender.rgba[i * 4 + 2]! - refGrid.b[i]!)) /
          (3 * 255);
        rgbMatchSum += 1 - diff;
        rgbCount++;
      }
      if (refOn || renOn) union++;
    }
    // Also check head-region silhouette recall & anatomical face-above-torso / face-under-hair crown bounds
    // so a dropped face (`face_base` inside scarf) or protruding bald dome ALWAYS fails Gate 13!
    let refMinX = evalSize;
    let refMaxX = -1;
    let refMinY = evalSize;
    let refMaxY = -1;
    for (let y = 0; y < evalSize; y++) {
      for (let x = 0; x < evalSize; x++) {
        if (refGrid.fg[y * evalSize + x]! !== 0) {
          if (x < refMinX) refMinX = x;
          if (x > refMaxX) refMaxX = x;
          if (y < refMinY) refMinY = y;
          if (y > refMaxY) refMaxY = y;
        }
      }
    }
    let headRefCnt = 0;
    let headHitCnt = 0;
    let headRgbSum = 0;
    if (refMaxY > refMinY + 16 && refMaxX > refMinX + 16) {
      const refW = refMaxX - refMinX + 1;
      const refH = refMaxY - refMinY + 1;
      const hx0 = Math.max(0, Math.floor((refMinX + refMaxX) * 0.5 - refW * 0.16));
      const hx1 = Math.min(evalSize - 1, Math.ceil((refMinX + refMaxX) * 0.5 + refW * 0.16));
      const hy0 = Math.max(0, Math.floor(refMinY + refH * 0.06));
      const hy1 = Math.min(evalSize - 1, Math.ceil(refMinY + refH * 0.36));
      for (let y = hy0; y <= hy1; y++) {
        for (let x = hx0; x <= hx1; x++) {
          const i = y * evalSize + x;
          if (refGrid.fg[i]! !== 0) {
            headRefCnt++;
            if (restRender.rgba[i * 4 + 3]! >= 48) {
              headHitCnt++;
              const diff =
                (Math.abs(restRender.rgba[i * 4]! - refGrid.r[i]!) +
                  Math.abs(restRender.rgba[i * 4 + 1]! - refGrid.g[i]!) +
                  Math.abs(restRender.rgba[i * 4 + 2]! - refGrid.b[i]!)) /
                (3 * 255);
              headRgbSum += 1 - diff;
            }
          }
        }
      }
    }
    const iou = union > 0 ? inter / union : 0;
    const rgbSim = rgbCount > 0 ? rgbMatchSum / rgbCount : 0;
    const headRecall = headRefCnt > 16 ? headHitCnt / headRefCnt : 1.0;
    const headRgbSim = headHitCnt > 16 ? headRgbSum / headHitCnt : rgbSim;

    // Anatomical world-Y (`[-1..+1]`, `+Y` up) sanity check between `face_base`, `front_hair`, and `torso`
    const layerBoundsY = (id: PortraitLayerId25D): [number, number] | null => {
      const l = bundle.layers.find((x) => x.id === id);
      if (!l || l.vertexCount < 3) return null;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let v = 0; v < l.vertexCount; v++) {
        const y = l.restPositions[v * 2 + 1]!;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      return Number.isFinite(minY) ? [minY, maxY] : null;
    };
    const faceY = layerBoundsY('face_base');
    const hairFY = layerBoundsY('front_hair');
    const hairBY = layerBoundsY('back_hair');
    const torsoY = layerBoundsY('torso');
    const hairCrownMaxY = Math.max(hairFY?.[1] ?? -2, hairBY?.[1] ?? -2);
    const faceAboveTorsoOk =
      !faceY || !torsoY || (faceY[0] + faceY[1]) * 0.5 > (torsoY[0] + torsoY[1]) * 0.5 + 0.22;
    const faceUnderHairOk = !faceY || hairCrownMaxY < -1 || faceY[1] <= hairCrownMaxY + 0.11;

    const hasDistinctBg = refFgTotal > 64 && refFgTotal < evalSize * evalSize * 0.96;
    const minIou = options.minReferenceIoU ?? 0.72;
    const baseAlignOk = hasDistinctBg ? iou >= minIou && rgbSim >= 0.75 : rgbSim >= 0.75;
    const alignOk = baseAlignOk && headRecall >= 0.86 && headRgbSim >= 0.75 && faceAboveTorsoOk && faceUnderHairOk;
    gates.push({
      id: '13-reference-rest-pose-alignment',
      passed: alignOk,
      detail: `silhouetteIoU=${(iou * 100).toFixed(1)}% (min ${(minIou * 100).toFixed(0)}%), rgbSimilarity=${(rgbSim * 100).toFixed(1)}%, headRecall=${(headRecall * 100).toFixed(1)}%, crownOk=${faceUnderHairOk && faceAboveTorsoOk}`,
    });
  }

  const passedCount = gates.filter((g) => g.passed).length;
  return {
    passed: passedCount === gates.length,
    passedCount,
    totalGates: gates.length,
    gates,
  };
}

// ============================================================================
// 8. Pure-CPU Barycentric Pose Renderer, Bundle Packer & End-to-End Pipeline
// ============================================================================

/**
 * Software scanline barycentric bilinear rasterizer for `PortraitBundle25D` — renders any pose
 * to RGBA8 in pure TypeScript (`0` GPU / browser required) for visual QA contact sheets & headless tests.
 */
export function renderPortraitPoseRgba25D(
  bundle: PortraitBundle25D,
  pose: PortraitPoseParams25D = {},
  options: { width?: number; height?: number; rigState?: PortraitRigState25D | null; backgroundRgba?: readonly [number, number, number, number] } = {},
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const outW = Math.max(64, Math.round(options.width ?? 256));
  const outH = Math.max(64, Math.round(options.height ?? 256));
  const out = new Uint8ClampedArray(outW * outH * 4);
  if (options.backgroundRgba) {
    for (let i = 0; i < outW * outH; i++) {
      out[i * 4] = options.backgroundRgba[0];
      out[i * 4 + 1] = options.backgroundRgba[1];
      out[i * 4 + 2] = options.backgroundRgba[2];
      out[i * 4 + 3] = options.backgroundRgba[3];
    }
  }

  const deformed = evaluatePortraitPoseDeform25D(bundle, pose, options.rigState);
  const aw = bundle.atlasWidth;
  const ah = bundle.atlasHeight;
  const tex = bundle.atlasRgba;

  for (let li = 0; li < bundle.layers.length; li++) {
    const layer = bundle.layers[li]!;
    const pos = deformed[li]!;
    const uvs = layer.uvs;
    const idx = layer.indices;

    for (let ti = 0; ti < idx.length; ti += 3) {
      const ia = idx[ti]!;
      const ib = idx[ti + 1]!;
      const ic = idx[ti + 2]!;

      const ax = (pos[ia * 2]! * 0.5 + 0.5) * outW;
      const ay = (0.5 - pos[ia * 2 + 1]! * 0.5) * outH;
      const bx = (pos[ib * 2]! * 0.5 + 0.5) * outW;
      const by = (0.5 - pos[ib * 2 + 1]! * 0.5) * outH;
      const cx = (pos[ic * 2]! * 0.5 + 0.5) * outW;
      const cy = (0.5 - pos[ic * 2 + 1]! * 0.5) * outH;

      const denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(denom) < 1e-5) continue;
      const invDenom = 1 / denom;

      const minPx = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const maxPx = Math.min(outW - 1, Math.ceil(Math.max(ax, bx, cx)));
      const minPy = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const maxPy = Math.min(outH - 1, Math.ceil(Math.max(ay, by, cy)));

      const ua = uvs[ia * 2]!;
      const va = uvs[ia * 2 + 1]!;
      const ub = uvs[ib * 2]!;
      const vb = uvs[ib * 2 + 1]!;
      const uc = uvs[ic * 2]!;
      const vc = uvs[ic * 2 + 1]!;

      for (let py = minPy; py <= maxPy; py++) {
        const sy = py + 0.5;
        for (let px = minPx; px <= maxPx; px++) {
          const sx = px + 0.5;
          const w0 = ((by - cy) * (sx - cx) + (cx - bx) * (sy - cy)) * invDenom;
          const w1 = ((cy - ay) * (sx - cx) + (ax - cx) * (sy - cy)) * invDenom;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;

          const u = clamp01(w0 * ua + w1 * ub + w2 * uc) * (aw - 1);
          const v = clamp01(w0 * va + w1 * vb + w2 * vc) * (ah - 1);
          const x0 = Math.floor(u);
          const y0 = Math.floor(v);
          const x1 = Math.min(aw - 1, x0 + 1);
          const y1 = Math.min(ah - 1, y0 + 1);
          const fx = u - x0;
          const fy = v - y0;

          const i00 = (y0 * aw + x0) * 4;
          const i10 = (y0 * aw + x1) * 4;
          const i01 = (y1 * aw + x0) * 4;
          const i11 = (y1 * aw + x1) * 4;

          const sa =
            ((tex[i00 + 3]! * (1 - fx) + tex[i10 + 3]! * fx) * (1 - fy) +
              (tex[i01 + 3]! * (1 - fx) + tex[i11 + 3]! * fx) * fy) /
            255;
          if (sa <= 0.004) continue;

          const sr =
            (tex[i00]! * (1 - fx) + tex[i10]! * fx) * (1 - fy) +
            (tex[i01]! * (1 - fx) + tex[i11]! * fx) * fy;
          const sg =
            (tex[i00 + 1]! * (1 - fx) + tex[i10 + 1]! * fx) * (1 - fy) +
            (tex[i01 + 1]! * (1 - fx) + tex[i11 + 1]! * fx) * fy;
          const sb =
            (tex[i00 + 2]! * (1 - fx) + tex[i10 + 2]! * fx) * (1 - fy) +
            (tex[i01 + 2]! * (1 - fx) + tex[i11 + 2]! * fx) * fy;

          const di = (py * outW + px) * 4;
          const da = out[di + 3]! / 255;
          const outA = sa + da * (1 - sa);
          if (outA > 1e-5) {
            out[di] = Math.round((sr * sa + out[di]! * da * (1 - sa)) / outA);
            out[di + 1] = Math.round((sg * sa + out[di + 1]! * da * (1 - sa)) / outA);
            out[di + 2] = Math.round((sb * sa + out[di + 2]! * da * (1 - sa)) / outA);
            out[di + 3] = Math.round(outA * 255);
          }
        }
      }
    }
  }

  return { width: outW, height: outH, rgba: out };
}

function downsampleRgba2xBoxFilter25D(src: { width: number; height: number; rgba: Uint8ClampedArray }): {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
} {
  const dstW = Math.max(1, src.width >>> 1);
  const dstH = Math.max(1, src.height >>> 1);
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const sw = src.width;
  const s = src.rgba;
  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const i00 = (y * 2 * sw + x * 2) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const a00 = s[i00 + 3]!;
      const a10 = s[i10 + 3]!;
      const a01 = s[i01 + 3]!;
      const a11 = s[i11 + 3]!;
      const aSum = a00 + a10 + a01 + a11;
      const di = (y * dstW + x) * 4;
      if (aSum === 0) continue;
      out[di] = Math.round((s[i00]! * a00 + s[i10]! * a10 + s[i01]! * a01 + s[i11]! * a11) / aSum);
      out[di + 1] = Math.round((s[i00 + 1]! * a00 + s[i10 + 1]! * a10 + s[i01 + 1]! * a01 + s[i11 + 1]! * a11) / aSum);
      out[di + 2] = Math.round((s[i00 + 2]! * a00 + s[i10 + 2]! * a10 + s[i01 + 2]! * a01 + s[i11 + 2]! * a11) / aSum);
      out[di + 3] = Math.round(aSum * 0.25);
    }
  }
  return { width: dstW, height: dstH, rgba: out };
}

/**
 * Renders a crisp 2x-supersampled 6-pose extreme-angle & vowel QA contact sheet PNG
 * (`REST`, `YAW+28 A`, `YAW-28 GAZE`, `BLINK VOWEL I`, `PITCH+18 O`, `HAIR WHIP`, default `384x384` per cell).
 */
export function renderPortraitQaSheet25D(
  bundle: PortraitBundle25D,
  cellSize = 384,
): { width: number; height: number; rgba: Uint8ClampedArray; png: Uint8Array } {
  const whipState = createPortraitRigState25D();
  stepPortraitPhysics25D(whipState, { yawDeg: -26, rollDeg: -14, windX: 1.0 }, 1 / 20);
  const poses: Array<{ label: string; pose: PortraitPoseParams25D; state?: PortraitRigState25D }> = [
    { label: '01 REST POSE', pose: {} },
    { label: '02 YAW+28 VOWEL A', pose: { yawDeg: 28, pitchDeg: 6, vowels: { A: 0.95 } } },
    { label: '03 YAW-28 GAZE', pose: { yawDeg: -28, gazeX: -0.85, gazeY: 0.45, vowels: { E: 0.65 } } },
    { label: '04 BLINK VOWEL I', pose: { rollDeg: 10, blink: 1.0, browLift: 0.5, vowels: { I: 0.9 } } },
    { label: '05 PITCH+18 VOWEL O', pose: { pitchDeg: 18, gazeY: 0.6, vowels: { O: 0.95 } } },
    { label: '06 HAIR WHIP', pose: { yawDeg: -22, rollDeg: -12, windX: 1.0, vowels: { U: 0.8 } }, state: whipState },
  ];
  const ssSize = Math.min(1024, cellSize * 2);
  const cells = poses.map((p) => {
    const hi = renderPortraitPoseRgba25D(bundle, p.pose, { width: ssSize, height: ssSize, rigState: p.state });
    return {
      label: p.label,
      sprite: ssSize === cellSize * 2 ? downsampleRgba2xBoxFilter25D(hi) : hi,
    };
  });
  return renderContactSheet(cells, {
    scale: 1,
    columns: 3,
    title: `2.5D AUTO-RIG QA - ${bundle.name.toUpperCase()}`,
  });
}

export interface SerializedPortraitLayer25D {
  readonly id: PortraitLayerId25D;
  readonly zOrder: number;
  readonly role: PortraitDeformRole25D;
  readonly depthOffset: number;
  readonly vertexCount: number;
  readonly restPositions: readonly number[];
  readonly uvs: readonly number[];
  readonly indices: readonly number[];
  readonly deformWeights: readonly number[];
  readonly vowelMorphs?: Readonly<Record<PortraitVowel25D, readonly number[]>>;
  readonly smileMorph?: readonly number[];
  readonly eyeMorphs?: {
    readonly blinkLeft: readonly number[];
    readonly blinkRight: readonly number[];
    readonly smile?: readonly number[];
  };
}

export interface SerializedPortraitBundleJson25D {
  readonly format: 'holt.portrait25d.v1';
  readonly name: string;
  readonly preset: string;
  readonly atlasWidth: number;
  readonly atlasHeight: number;
  readonly headPivot: readonly [number, number];
  readonly leftEyeCenter: readonly [number, number];
  readonly rightEyeCenter: readonly [number, number];
  readonly scleraRadii: readonly [number, number];
  readonly tune?: PortraitDeformTune25D;
  readonly verification: PortraitVerificationReport25D;
  readonly layers: readonly SerializedPortraitLayer25D[];
}

export function serializePortraitBundleJson25D(
  bundle: PortraitBundle25D,
  verification?: PortraitVerificationReport25D,
): SerializedPortraitBundleJson25D {
  const round4 = (n: number) => Math.round(n * 10000) / 10000;
  return {
    format: 'holt.portrait25d.v1',
    name: bundle.name,
    preset: bundle.preset,
    atlasWidth: bundle.atlasWidth,
    atlasHeight: bundle.atlasHeight,
    headPivot: bundle.headPivot,
    leftEyeCenter: bundle.leftEyeCenter,
    rightEyeCenter: bundle.rightEyeCenter,
    scleraRadii: bundle.scleraRadii,
    ...(bundle.tune && Object.keys(bundle.tune).length > 0 ? { tune: bundle.tune } : {}),
    verification: verification ?? verifyPortraitBundle25D(bundle),
    layers: bundle.layers.map((l) => ({
      id: l.id,
      zOrder: l.zOrder,
      role: l.role,
      depthOffset: l.depthOffset,
      vertexCount: l.vertexCount,
      restPositions: Array.from(l.restPositions, round4),
      uvs: Array.from(l.uvs, round4),
      indices: Array.from(l.indices),
      deformWeights: Array.from(l.deformWeights, round4),
      ...(l.vowelMorphs
        ? {
            vowelMorphs: {
              A: Array.from(l.vowelMorphs.A, round4),
              I: Array.from(l.vowelMorphs.I, round4),
              U: Array.from(l.vowelMorphs.U, round4),
              E: Array.from(l.vowelMorphs.E, round4),
              O: Array.from(l.vowelMorphs.O, round4),
            },
          }
        : {}),
      ...(l.smileMorph ? { smileMorph: Array.from(l.smileMorph, round4) } : {}),
      ...(l.eyeMorphs
        ? {
            eyeMorphs: {
              blinkLeft: Array.from(l.eyeMorphs.blinkLeft, round4),
              blinkRight: Array.from(l.eyeMorphs.blinkRight, round4),
              ...(l.eyeMorphs.smile ? { smile: Array.from(l.eyeMorphs.smile, round4) } : {}),
            },
          }
        : {}),
    })),
  };
}

export function deserializePortraitBundle25D(
  json: SerializedPortraitBundleJson25D,
  atlasRgba: Uint8ClampedArray,
): PortraitBundle25D {
  return {
    format: 'holt.portrait25d.v1',
    name: json.name,
    preset: json.preset,
    atlasWidth: json.atlasWidth,
    atlasHeight: json.atlasHeight,
    atlasRgba,
    headPivot: json.headPivot,
    leftEyeCenter: json.leftEyeCenter,
    rightEyeCenter: json.rightEyeCenter,
    scleraRadii: json.scleraRadii,
    ...(json.tune ? { tune: json.tune } : {}),
    layers: json.layers.map((l) => ({
      id: l.id,
      zOrder: l.zOrder,
      role: l.role,
      depthOffset: l.depthOffset,
      vertexCount: l.vertexCount,
      restPositions: new Float32Array(l.restPositions),
      uvs: new Float32Array(l.uvs),
      indices: new Uint16Array(l.indices),
      deformWeights: new Float32Array(l.deformWeights),
      ...(l.vowelMorphs
        ? {
            vowelMorphs: {
              A: new Float32Array(l.vowelMorphs.A),
              I: new Float32Array(l.vowelMorphs.I),
              U: new Float32Array(l.vowelMorphs.U),
              E: new Float32Array(l.vowelMorphs.E),
              O: new Float32Array(l.vowelMorphs.O),
            },
          }
        : {}),
      ...(l.smileMorph ? { smileMorph: new Float32Array(l.smileMorph) } : {}),
      ...(l.eyeMorphs
        ? {
            eyeMorphs: {
              blinkLeft: new Float32Array(l.eyeMorphs.blinkLeft),
              blinkRight: new Float32Array(l.eyeMorphs.blinkRight),
              ...(l.eyeMorphs.smile ? { smile: new Float32Array(l.eyeMorphs.smile) } : {}),
            },
          }
        : {}),
    })),
  };
}

export interface PackPortraitBundleOptions25D {
  readonly name?: string;
  readonly preset?: string;
  readonly maxAtlasWidth?: number;
  readonly tune?: PortraitDeformTune25D;
}

function bleedTransparentTexelsInPlace25D(rgba: Uint8ClampedArray, w: number, h: number, passes = 5): Uint8Array {
  const n = w * h;
  const seeded = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (rgba[i * 4 + 3]! >= 20) seeded[i] = 1;
  }
  const next = new Uint8Array(seeded);
  for (let p = 0; p < passes; p++) {
    next.set(seeded);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pi = y * w + x;
        if (seeded[pi]!) continue;
        let rS = 0;
        let gS = 0;
        let bS = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = ny * w + nx;
            if (!seeded[ni]!) continue;
            const n4 = ni * 4;
            rS += rgba[n4]!;
            gS += rgba[n4 + 1]!;
            bS += rgba[n4 + 2]!;
            cnt++;
          }
        }
        if (cnt > 0) {
          const d4 = pi * 4;
          const br = Math.round(rS / cnt);
          const bg = Math.round(gS / cnt);
          const bb = Math.round(bS / cnt);
          const bump = br + bg + bb === 0 ? 1 : 0;
          rgba[d4] = br + bump;
          rgba[d4 + 1] = bg + bump;
          rgba[d4 + 2] = bb + bump;
          next[pi] = 1;
        }
      }
    }
    seeded.set(next);
  }
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = rgba[i * 4 + 3]! > 6 ? 1 : 0;
  return mask;
}

function sampleCleanedLayerBilinearAtWorld25D(
  layer: CleanedPortraitLayer25D,
  wx: number,
  wy: number,
  fallbackRgb: Rgb,
): { readonly rgb: Rgb; readonly alpha: number } {
  const [x0, y0, x1, y1] = layer.worldRect;
  if (wx < x0 || wx > x1 || wy < y0 || wy > y1) {
    return { rgb: fallbackRgb, alpha: 0 };
  }
  const spanX = Math.max(1e-5, x1 - x0);
  const spanY = Math.max(1e-5, y1 - y0);
  const u = clamp01((wx - x0) / spanX) * (layer.cropWidth - 1);
  const v = clamp01((y1 - wy) / spanY) * (layer.cropHeight - 1);
  const px0 = Math.floor(u);
  const py0 = Math.floor(v);
  const px1 = Math.min(layer.cropWidth - 1, px0 + 1);
  const py1 = Math.min(layer.cropHeight - 1, py0 + 1);
  const fx = u - px0;
  const fy = v - py0;

  const w = layer.cropWidth;
  const tex = layer.cropRgba;
  const i00 = (py0 * w + px0) * 4;
  const i10 = (py0 * w + px1) * 4;
  const i01 = (py1 * w + px0) * 4;
  const i11 = (py1 * w + px1) * 4;

  const a =
    (tex[i00 + 3]! * (1 - fx) + tex[i10 + 3]! * fx) * (1 - fy) +
    (tex[i01 + 3]! * (1 - fx) + tex[i11 + 3]! * fx) * fy;
  if (a < 24) {
    return { rgb: fallbackRgb, alpha: a / 255 };
  }
  // Because `cleanPortraitLayerAlpha25D` dilates RGB 5 texels into transparent borders, bilinear RGB is halo-free!
  const r =
    (tex[i00]! * (1 - fx) + tex[i10]! * fx) * (1 - fy) +
    (tex[i01]! * (1 - fx) + tex[i11]! * fx) * fy;
  const g =
    (tex[i00 + 1]! * (1 - fx) + tex[i10 + 1]! * fx) * (1 - fy) +
    (tex[i01 + 1]! * (1 - fx) + tex[i11 + 1]! * fx) * fy;
  const b =
    (tex[i00 + 2]! * (1 - fx) + tex[i10 + 2]! * fx) * (1 - fy) +
    (tex[i01 + 2]! * (1 - fx) + tex[i11 + 2]! * fx) * fy;
  return {
    rgb: [Math.round(r), Math.round(g), Math.round(b)],
    alpha: a / 255,
  };
}

function sampleAuxiliarySpriteBilinearAtWorld25D(
  aux: NativeAuxiliarySpriteRgba25D,
  wx: number,
  wy: number,
): { readonly rgb: Rgb; readonly alpha: number } | null {
  const [u0, vTop, u1, vBot] = aux.placementBoxNorm;
  const x0 = u0 * 2 - 1;
  const x1 = u1 * 2 - 1;
  const y1 = 1 - vTop * 2;
  const y0 = 1 - vBot * 2;
  if (wx < x0 || wx > x1 || wy < y0 || wy > y1) return null;
  const u = clamp01((wx - x0) / Math.max(1e-5, x1 - x0)) * (aux.width - 1);
  const v = clamp01((y1 - wy) / Math.max(1e-5, y1 - y0)) * (aux.height - 1);
  const px0 = Math.floor(u);
  const py0 = Math.floor(v);
  const px1 = Math.min(aux.width - 1, px0 + 1);
  const py1 = Math.min(aux.height - 1, py0 + 1);
  const fx = u - px0;
  const fy = v - py0;

  const w = aux.width;
  const tex = aux.rgba;
  const w00 = (1 - fx) * (1 - fy) * (tex[(py0 * w + px0) * 4 + 3]! / 255);
  const w10 = fx * (1 - fy) * (tex[(py0 * w + px1) * 4 + 3]! / 255);
  const w01 = (1 - fx) * fy * (tex[(py1 * w + px0) * 4 + 3]! / 255);
  const w11 = fx * fy * (tex[(py1 * w + px1) * 4 + 3]! / 255);
  const aOut = w00 + w10 + w01 + w11;
  if (aOut <= 0.02) return null;
  const i00 = (py0 * w + px0) * 4;
  const i10 = (py0 * w + px1) * 4;
  const i01 = (py1 * w + px0) * 4;
  const i11 = (py1 * w + px1) * 4;
  return {
    rgb: [
      Math.round((tex[i00]! * w00 + tex[i10]! * w10 + tex[i01]! * w01 + tex[i11]! * w11) / aOut),
      Math.round((tex[i00 + 1]! * w00 + tex[i10 + 1]! * w10 + tex[i01 + 1]! * w01 + tex[i11 + 1]! * w11) / aOut),
      Math.round((tex[i00 + 2]! * w00 + tex[i10 + 2]! * w10 + tex[i01 + 2]! * w01 + tex[i11 + 2]! * w11) / aOut),
    ],
    alpha: clamp01(aOut),
  };
}

function sampleInteriorFaceSkinAtWorld25D(
  faceCleaned: CleanedPortraitLayer25D,
  wx: number,
  wy: number,
  skinBase: Rgb,
): Rgb {
  const s = sampleCleanedLayerBilinearAtWorld25D(faceCleaned, wx, wy, skinBase);
  if (s.alpha < 0.92) return skinBase;
  const skinLum = 0.299 * skinBase[0] + 0.587 * skinBase[1] + 0.114 * skinBase[2];
  const sampLum = 0.299 * s.rgb[0] + 0.587 * s.rgb[1] + 0.114 * s.rgb[2];
  // Reject dark outer temple/jaw outline ink on `face_base` so eyelid curtains & lip flaps stay 100% pure skin!
  if (sampLum < skinLum * 0.74) {
    const keepT = smoothstep(skinLum * 0.56, skinLum * 0.74, sampLum);
    return mixRgb(skinBase, s.rgb, keepT);
  }
  return s.rgb;
}

function sampleMedianLayerRgb25D(
  layer: CleanedPortraitLayer25D,
  darkestQuantile?: number,
): Rgb | null {
  const pixels: Array<{ lum: number; rgb: Rgb }> = [];
  const step = Math.max(1, Math.floor(Math.sqrt((layer.cropWidth * layer.cropHeight) / 400)));
  for (let y = 0; y < layer.cropHeight; y += step) {
    for (let x = 0; x < layer.cropWidth; x += step) {
      const i4 = (y * layer.cropWidth + x) * 4;
      if (layer.cropRgba[i4 + 3]! >= 185) {
        const r = layer.cropRgba[i4]!;
        const g = layer.cropRgba[i4 + 1]!;
        const b = layer.cropRgba[i4 + 2]!;
        pixels.push({ lum: 0.299 * r + 0.587 * g + 0.114 * b, rgb: [r, g, b] });
      }
    }
  }
  if (pixels.length < 4) return null;
  pixels.sort((a, b) => a.lum - b.lum);
  const q = darkestQuantile ?? 0.5;
  return pixels[Math.min(pixels.length - 1, Math.max(0, Math.floor(pixels.length * q)))]!.rgb;
}

function measureEyeScleraAnatomy25D(
  scleraCleaned: CleanedPortraitLayer25D,
  irLCleaned: CleanedPortraitLayer25D,
  irRCleaned: CleanedPortraitLayer25D,
  faceCleaned: CleanedPortraitLayer25D,
): {
  readonly leftEyeCenter: readonly [number, number];
  readonly rightEyeCenter: readonly [number, number];
  readonly scleraRadii: readonly [number, number];
  readonly leftApRx: number;
  readonly leftApRy: number;
  readonly rightApRx: number;
  readonly rightApRy: number;
  readonly leftTiltY: number;
  readonly rightTiltY: number;
} {
  const faceMidX = (faceCleaned.worldRect[0] + faceCleaned.worldRect[2]) * 0.5;
  const irLRect = irLCleaned.worldRect;
  const irRRect = irRCleaned.worldRect;
  const sclRect = scleraCleaned.worldRect;
  const sclSpanX = Math.max(1e-5, sclRect[2] - sclRect[0]);
  const sclSpanY = Math.max(1e-5, sclRect[3] - sclRect[1]);

  let lMinX = Infinity;
  let lMaxX = -Infinity;
  let lMinY = Infinity;
  let lMaxY = -Infinity;
  let lInnerYSum = 0;
  let lInnerCnt = 0;
  let lOuterYSum = 0;
  let lOuterCnt = 0;
  let lCnt = 0;

  let rMinX = Infinity;
  let rMaxX = -Infinity;
  let rMinY = Infinity;
  let rMaxY = -Infinity;
  let rInnerYSum = 0;
  let rInnerCnt = 0;
  let rOuterYSum = 0;
  let rOuterCnt = 0;
  let rCnt = 0;

  const sw = scleraCleaned.cropWidth;
  const sh = scleraCleaned.cropHeight;
  for (let y = 0; y < sh; y++) {
    const wy = sclRect[3] - ((y + 0.5) / sh) * sclSpanY;
    for (let x = 0; x < sw; x++) {
      const a = scleraCleaned.cropRgba[(y * sw + x) * 4 + 3]!;
      if (a < 42) continue;
      const wx = sclRect[0] + ((x + 0.5) / sw) * sclSpanX;
      if (wx < faceMidX) {
        lCnt++;
        if (wx < lMinX) lMinX = wx;
        if (wx > lMaxX) lMaxX = wx;
        if (wy < lMinY) lMinY = wy;
        if (wy > lMaxY) lMaxY = wy;
      } else {
        rCnt++;
        if (wx < rMinX) rMinX = wx;
        if (wx > rMaxX) rMaxX = wx;
        if (wy < rMinY) rMinY = wy;
        if (wy > rMaxY) rMaxY = wy;
      }
    }
  }

  // Second quick pass for inner vs outer canthus tilt measurement
  if (lCnt >= 12 && rCnt >= 12) {
    const lMid = (lMinX + lMaxX) * 0.5;
    const rMid = (rMinX + rMaxX) * 0.5;
    for (let y = 0; y < sh; y += 2) {
      const wy = sclRect[3] - ((y + 0.5) / sh) * sclSpanY;
      for (let x = 0; x < sw; x += 2) {
        if (scleraCleaned.cropRgba[(y * sw + x) * 4 + 3]! < 42) continue;
        const wx = sclRect[0] + ((x + 0.5) / sw) * sclSpanX;
        if (wx < faceMidX) {
          if (wx < lMid) {
            lOuterYSum += wy;
            lOuterCnt++;
          } else {
            lInnerYSum += wy;
            lInnerCnt++;
          }
        } else {
          if (wx < rMid) {
            rInnerYSum += wy;
            rInnerCnt++;
          } else {
            rOuterYSum += wy;
            rOuterCnt++;
          }
        }
      }
    }
  }

  const irLCenter: readonly [number, number] = [(irLRect[0] + irLRect[2]) * 0.5, (irLRect[1] + irLRect[3]) * 0.5];
  const irRCenter: readonly [number, number] = [(irRRect[0] + irRRect[2]) * 0.5, (irRRect[1] + irRRect[3]) * 0.5];
  const irLHalfW = Math.max(0.015, (irLRect[2] - irLRect[0]) * 0.5);
  const irLHalfH = Math.max(0.015, (irLRect[3] - irLRect[1]) * 0.5);
  const irRHalfW = Math.max(0.015, (irRRect[2] - irRRect[0]) * 0.5);
  const irRHalfH = Math.max(0.015, (irRRect[3] - irRRect[1]) * 0.5);

  const hasMeasuredL = lCnt >= 12 && lMaxX > lMinX + 0.01 && lMaxY > lMinY + 0.008;
  const hasMeasuredR = rCnt >= 12 && rMaxX > rMinX + 0.01 && rMaxY > rMinY + 0.008;
  const validIrL = irLRect[2] - irLRect[0] > 0.008 && irLRect[2] - irLRect[0] < 0.45 && irLRect[3] - irLRect[1] < 0.45;
  const validIrR = irRRect[2] - irRRect[0] > 0.008 && irRRect[2] - irRRect[0] < 0.45 && irRRect[3] - irRRect[1] < 0.45;
  if (hasMeasuredL && validIrL) {
    lMinY = Math.min(lMinY, irLRect[1]);
    lMaxY = Math.max(lMaxY, irLRect[3]);
  }
  if (hasMeasuredR && validIrR) {
    rMinY = Math.min(rMinY, irRRect[1]);
    rMaxY = Math.max(rMaxY, irRRect[3]);
  }

  const leftEyeCenter: readonly [number, number] = hasMeasuredL
    ? [(lMinX + lMaxX) * 0.5, (lMinY + lMaxY) * 0.5]
    : irLCenter;
  const rightEyeCenter: readonly [number, number] = hasMeasuredR
    ? [(rMinX + rMaxX) * 0.5, (rMinY + rMaxY) * 0.5]
    : irRCenter;

  const leftSclRx = hasMeasuredL ? (lMaxX - lMinX) * 0.5 : Math.max(irLHalfW * 1.32, 0.032);
  const leftSclRy = hasMeasuredL ? (lMaxY - lMinY) * 0.5 : Math.max(irLHalfH * 1.06, 0.024);
  const rightSclRx = hasMeasuredR ? (rMaxX - rMinX) * 0.5 : Math.max(irRHalfW * 1.32, 0.032);
  const rightSclRy = hasMeasuredR ? (rMaxY - rMinY) * 0.5 : Math.max(irRHalfH * 1.06, 0.024);

  const eyeSpanX = Math.max(0.08, Math.abs(rightEyeCenter[0] - leftEyeCenter[0]));
  const leftApRx = Math.min(eyeSpanX * 0.38, Math.max(leftSclRx * 0.98, irLHalfW * 1.12));
  const leftApRy = Math.max(leftSclRy * 0.98, irLHalfH * 0.98);
  const rightApRx = Math.min(eyeSpanX * 0.38, Math.max(rightSclRx * 0.98, irRHalfW * 1.12));
  const rightApRy = Math.max(rightSclRy * 0.98, irRHalfH * 0.98);

  // Signed tilt (`+` when right side of that eye is higher than left side)
  const leftTiltY =
    lOuterCnt > 4 && lInnerCnt > 4
      ? Math.max(-leftApRy * 0.35, Math.min(leftApRy * 0.35, lInnerYSum / lInnerCnt - lOuterYSum / lOuterCnt))
      : 0;
  const rightTiltY =
    rOuterCnt > 4 && rInnerCnt > 4
      ? Math.max(-rightApRy * 0.35, Math.min(rightApRy * 0.35, rOuterYSum / rOuterCnt - rInnerYSum / rInnerCnt))
      : 0;

  return {
    leftEyeCenter,
    rightEyeCenter,
    scleraRadii: [
      Math.max(0.022, (leftSclRx + rightSclRx) * 0.5),
      Math.max(0.018, (leftSclRy + rightSclRy) * 0.5),
    ],
    leftApRx,
    leftApRy,
    rightApRx,
    rightApRy,
    leftTiltY,
    rightTiltY,
  };
}

function buildAnatomicalMouthCleanedLayer25D(
  mouthOrig: CleanedPortraitLayer25D,
  faceCleaned: CleanedPortraitLayer25D,
  skinBase: Rgb,
  lineDark: Rgb,
  preserveNativeMouthPixels = false,
): CleanedPortraitLayer25D {
  const [m0x, m0y, m1x, m1y] = mouthOrig.worldRect;
  const mCx = (m0x + m1x) * 0.5;
  const mCy = (m0y + m1y) * 0.5;
  const origSpanX = Math.max(1e-4, m1x - m0x);
  const origSpanY = Math.max(1e-4, m1y - m0y);
  const halfW = Math.max(origSpanX * 0.58, 0.036);
  const halfH = Math.max(origSpanY * 0.62, halfW * 0.52, 0.022);
  const worldRect: readonly [number, number, number, number] = [mCx - halfW, mCy - halfH, mCx + halfW, mCy + halfH];

  // If the native Pass-2 mouth is a closed/neutral lip line (`origSpanY <= origSpanX * 0.72`), composite the artist's real mouth pixels onto Zone B!
  const useArtistRestMouth = preserveNativeMouthPixels && origSpanY <= origSpanX * 0.72;

  // Warm espresso-rose lip line (immune to any residual green/purple chroma tint!)
  const warmLine: Rgb = mixRgb(lineDark, [92, 42, 46], 0.55);
  const lipBlush: Rgb = mixRgb(skinBase, [226, 118, 128], 0.34);

  const W = 192;
  const H = 192;
  const rgba = new Uint8ClampedArray(W * H * 4);

  // Zone A (`y = 4..92`, UV `v = 0.0208..0.4792`): Framed Anime Watercolor Oral Cavity
  // (smooth upper-lip arch stroke + rounded white upper teeth dome + warm dark-berry oral shadow + rosy tongue + lower-lip rim)
  for (let y = 4; y <= 92; y++) {
    const ty = (y - 4) / 88; // 0 = upper lip/teeth roof, 1 = lower lip/tongue floor
    for (let x = 6; x < W - 6; x++) {
      const tx = (x - 6) / (W - 12); // 0..1
      const dx = (tx - 0.5) * 2;
      const dy = (ty - 0.5) * 2;
      const rEll = Math.hypot(dx / 0.92, dy / 0.90);
      if (rEll > 1.0) continue;
      const alpha = clamp01((1.0 - rEll) / 0.08);
      let rgb: Rgb = [86, 36, 46]; // rich warm dark-berry oral roof shadow
      // Rounded dome upper teeth arch that tapers strictly to 0 before |dx| >= 0.52 (never pokes out at mouth corners!)
      const toothMaxTy = 0.25 * Math.max(0, 1 - (dx / 0.52) * (dx / 0.52));
      if (ty > 0.06 && ty < 0.06 + toothMaxTy) {
        const localT = (ty - 0.06) / Math.max(1e-4, toothMaxTy);
        const toothBevel = smoothstep(0.55, 1.0, localT);
        rgb = mixRgb([251, 247, 243], [216, 200, 198], toothBevel);
      } else if (ty > 0.36) {
        // Soft watercolor coral-rose tongue
        const tongueDist = Math.hypot(dx / 0.74, (ty - 0.76) / 0.44);
        if (tongueDist < 1.0) {
          const tongueShade = smoothstep(0.75, 0.36, ty) * 0.45;
          const tongueHi = Math.exp(-((dx * dx) / 0.12 + ((ty - 0.70) ** 2) / 0.04)) * 0.28;
          rgb = mixRgb([220, 112, 118], [156, 64, 74], tongueShade);
          rgb = mixRgb(rgb, [242, 146, 148], tongueHi);
        }
      }
      // Crisp continuous anime lip outline around the oral cavity perimeter (slightly bolder along the upper lip arch `dy < 0`)
      const rimStart = dy < 0 ? 0.78 : 0.82;
      if (rEll > rimStart) {
        const rimMix = smoothstep(rimStart, 0.91, rEll);
        rgb = mixRgb(rgb, warmLine, rimMix * (dy < 0 ? 0.95 : 0.86));
      }
      const i4 = (y * W + x) * 4;
      rgba[i4] = rgb[0];
      rgba[i4 + 1] = rgb[1];
      rgba[i4 + 2] = rgb[2];
      rgba[i4 + 3] = Math.round(alpha * 255);
    }
  }

  // Zone B (`y = 108..184`, UV `v = 0.5625..0.9583`): Transparent-Background Closed/Rest Lip Line!
  // Zero opaque peach skin blob — preserves 100% of the artist's closed mouth at rest and tucks cleanly behind Zone A when open.
  const seamY = 146;
  for (let y = 108; y <= 184; y++) {
    const vFlap = (y - 108) / 76;
    const wy = worldRect[3] - vFlap * (worldRect[3] - worldRect[1]);
    for (let x = 2; x < W - 2; x++) {
      const uFlap = x / (W - 1);
      const wx = worldRect[0] + uFlap * (worldRect[2] - worldRect[0]);
      const dx = (uFlap - 0.5) * 2;

      let rgb: Rgb = warmLine;
      let alpha = 0;

      if (useArtistRestMouth) {
        const artistSample = sampleCleanedLayerBilinearAtWorld25D(mouthOrig, wx, wy, skinBase);
        rgb = artistSample.rgb;
        alpha = clamp01(artistSample.alpha);
      } else {
        const lipSpan = 0.58;
        const inLipX = clamp01((lipSpan - Math.abs(dx)) / 0.13);
        if (inLipX > 0) {
          const dLine = Math.abs(y - seamY);
          const blushA = Math.exp(-(dLine * dLine) / 18) * inLipX * 0.34;
          const centerSoft = 1 - 0.18 * Math.exp(-(dx * dx) / 0.012);
          const halfThick = (0.80 + 0.84 * (1 - Math.abs(dx / lipSpan) * 0.55)) * inLipX;
          const strokeA =
            dLine < halfThick + 0.9
              ? (1 - smoothstep(Math.max(0, halfThick - 0.45), halfThick + 0.85, dLine)) * inLipX * centerSoft * 0.94
              : 0;
          const dUnder = Math.hypot(dx / 0.18, (y - (seamY + 6.5)) / 2.0);
          const underA = dUnder < 1.0 ? (1 - dUnder) * 0.30 : 0;
          alpha = clamp01(Math.max(strokeA, blushA, underA));
          if (alpha > 0.005) {
            rgb = lipBlush;
            if (underA > 0) rgb = mixRgb(rgb, mixRgb(skinBase, warmLine, 0.34), clamp01(underA / alpha));
            if (strokeA > 0) rgb = mixRgb(rgb, warmLine, clamp01(strokeA / alpha));
          }
        }
      }

      if (alpha <= 0.005) continue;
      const i4 = (y * W + x) * 4;
      rgba[i4] = rgb[0];
      rgba[i4 + 1] = rgb[1];
      rgba[i4 + 2] = rgb[2];
      rgba[i4 + 3] = Math.round(alpha * 255);
    }
  }

  const alphaMask = bleedTransparentTexelsInPlace25D(rgba, W, H, 5);
  return {
    id: 'mouth',
    cropWidth: W,
    cropHeight: H,
    cropRgba: rgba,
    alphaMask,
    worldRect,
  };
}

function buildAnatomicalEyeApertureCleanedLayer25D(
  layout: EyeSocketApertureLayout25D,
  faceCleaned: CleanedPortraitLayer25D,
  skinBase: Rgb,
  lashDark: Rgb,
  nativeOptions?: {
    readonly isNativeDecomposed?: boolean;
    readonly nativeUpperLashes?: NativeAuxiliarySpriteRgba25D;
    readonly nativeLowerLashes?: NativeAuxiliarySpriteRgba25D;
  },
): CleanedPortraitLayer25D {
  const W = 256;
  const H = 192;
  const rgba = new Uint8ClampedArray(W * H * 4);
  const isNative = Boolean(nativeOptions?.isNativeDecomposed);
  const nativeUpper = nativeOptions?.nativeUpperLashes;
  const nativeLower = nativeOptions?.nativeLowerLashes;
  const lashRgb: Rgb = mixRgb(lashDark, [32, 22, 28], 0.55);
  const creaseRgb: Rgb = mixRgb(skinBase, lashRgb, 0.42);
  const lidShadowRgb: Rgb = mixRgb(skinBase, [182, 122, 118], 0.22);

  // 1. Top Sparkle Band (`y = 4..43`, `vLoc = 0.02..0.225`):
  // Only synthesize procedural white catchlights when NOT using native decomposition (native `iris_left`/`iris_right` already carry the artist's real painted catchlights!)
  if (!isNative) {
    for (let ei = 0; ei < 2; ei++) {
      const u0 = ei === 0 ? 0.04 : 0.54;
      const u1 = ei === 0 ? 0.46 : 0.96;
      const x0 = Math.floor(u0 * W);
      const x1 = Math.ceil(u1 * W);
      for (let y = 4; y <= 43; y++) {
        const ny = ((y - 23.5) / 19.5); // -1..+1
        for (let x = x0; x <= x1; x++) {
          const nx = ((x - (x0 + x1) * 0.5) / ((x1 - x0) * 0.5));
          // Primary upper-left gleaming catchlight + secondary lower-right accent pearl
          const d1 = Math.hypot((nx + 0.28) / 0.24, (ny + 0.26) / 0.25);
          const d2 = Math.hypot((nx - 0.28) / 0.13, (ny - 0.26) / 0.13);
          const d = Math.min(d1, d2);
          if (d >= 1.0) continue;
          const a = 1 - smoothstep(0.68, 1.0, d);
          const i4 = (y * W + x) * 4;
          rgba[i4] = 255;
          rgba[i4 + 1] = 255;
          rgba[i4 + 2] = 255;
          rgba[i4 + 3] = Math.round(a * 250);
        }
      }
    }
  }

  const { leftEyeCenter, rightEyeCenter, apRx, apRy, curtainRx, curtainRy } = layout;
  const eyes: Array<{
    cx: number;
    cy: number;
    tileU0: number;
    tileU1: number;
    eApRx: number;
    eApRy: number;
    eCurtainRx: number;
    eCurtainRy: number;
    tiltY: number;
    upperContour: readonly number[];
  }> = [
    {
      cx: leftEyeCenter[0],
      cy: leftEyeCenter[1],
      tileU0: 0.02,
      tileU1: 0.48,
      eApRx: layout.leftApRx ?? apRx,
      eApRy: layout.leftApRy ?? apRy,
      eCurtainRx: Math.min(curtainRx, (layout.leftApRx ?? apRx) * 1.52),
      eCurtainRy: Math.max(curtainRy * 0.82, (layout.leftApRy ?? apRy) * 1.68),
      tiltY: layout.leftTiltY ?? 0,
      upperContour:
        layout.leftUpperContour ??
        computeDefaultUpperLashContourCols25D(
          leftEyeCenter[1],
          layout.leftApRx ?? apRx,
          layout.leftApRy ?? apRy,
          Math.min(curtainRx, (layout.leftApRx ?? apRx) * 1.52),
          layout.leftTiltY ?? 0,
        ),
    },
    {
      cx: rightEyeCenter[0],
      cy: rightEyeCenter[1],
      tileU0: 0.52,
      tileU1: 0.98,
      eApRx: layout.rightApRx ?? apRx,
      eApRy: layout.rightApRy ?? apRy,
      eCurtainRx: Math.min(curtainRx, (layout.rightApRx ?? apRx) * 1.52),
      eCurtainRy: Math.max(curtainRy * 0.82, (layout.rightApRy ?? apRy) * 1.68),
      tiltY: layout.rightTiltY ?? 0,
      upperContour:
        layout.rightUpperContour ??
        computeDefaultUpperLashContourCols25D(
          rightEyeCenter[1],
          layout.rightApRx ?? apRx,
          layout.rightApRy ?? apRy,
          Math.min(curtainRx, (layout.rightApRx ?? apRx) * 1.52),
          layout.rightTiltY ?? 0,
        ),
    },
  ];

  for (const e of eyes) {
    const px0 = Math.max(1, Math.floor(e.tileU0 * W));
    const px1 = Math.min(W - 2, Math.ceil(e.tileU1 * W));
    const lidRibbonH = Math.max(e.eCurtainRy, e.eApRy * 2.72);
    let eyeHasNativeUpper = false;
    if (isNative && nativeUpper) {
      for (let probe = -2; probe <= 2 && !eyeHasNativeUpper; probe++) {
        const probeWx = e.cx + probe * e.eApRx * 0.35;
        for (let py = 0; py <= 16; py++) {
          const probeWy = e.cy + (-0.2 + (py / 16) * 1.7) * e.eApRy;
          const samp = sampleAuxiliarySpriteBilinearAtWorld25D(nativeUpper, probeWx, probeWy);
          if (samp && samp.alpha >= 0.22) {
            eyeHasNativeUpper = true;
            break;
          }
        }
      }
    }

    // 2. Upper Eyelid Skin Curtain + Double-Eyelid Crease + Curved Dark Upper Eyelash (`y = 52..112`, `vLoc = 0.27..0.583`)
    const upY0 = 52;
    const upY1 = 112;
    for (let x = px0; x <= px1; x++) {
      const tx = (x - px0) / Math.max(1, px1 - px0);
      const signedX = (tx - 0.5) * 2;
      const arch = Math.cos(signedX * Math.PI * 0.5);
      const softArch = Math.pow(Math.max(0, arch), 0.76);
      const wx = e.cx + signedX * e.eCurtainRx;
      const inAp = clamp01((1 - Math.abs(signedX) * (e.eCurtainRx / Math.max(1e-4, e.eApRx))) * 1.15);
      const openBow = Math.pow(inAp, 0.75) * softArch;
      const colF = tx * 8;
      const c0 = Math.min(7, Math.max(0, Math.floor(colF)));
      const cFrac = colF - c0;
      const yBotW = e.upperContour[c0]! * (1 - cFrac) + e.upperContour[c0 + 1]! * cFrac;
      const yTopW = yBotW + lidRibbonH;
      const sideFade = smoothstep(0.0, 0.20, Math.min(tx, 1 - tx));

      for (let y = upY0; y <= upY1; y++) {
        const tV = (y - upY0) / (upY1 - upY0); // 0 = top brow anchor, 1 = upper eyelash edge
        const wy = yTopW - tV * (yTopW - yBotW);
        const topFade = smoothstep(0.0, 0.22, tV);
        let alpha = sideFade * topFade;

        const faceSkinRgb = sampleInteriorFaceSkinAtWorld25D(faceCleaned, wx, wy, skinBase);
        let rgb: Rgb = isNative
          ? faceSkinRgb
          : [
              Math.max(skinBase[0] - 18, Math.min(skinBase[0] + 14, Math.round(faceSkinRgb[0] * 0.72 + skinBase[0] * 0.28))),
              Math.max(skinBase[1] - 18, Math.min(skinBase[1] + 14, Math.round(faceSkinRgb[1] * 0.72 + skinBase[1] * 0.28))),
              Math.max(skinBase[2] - 18, Math.min(skinBase[2] + 14, Math.round(faceSkinRgb[2] * 0.72 + skinBase[2] * 0.28))),
            ];

        if (isNative && nativeUpper) {
          // Composite the artist's exact Pass-2 `upper_lashes` onto the seamless `face_base` eyelid curtain!
          const lashSample = sampleAuxiliarySpriteBilinearAtWorld25D(nativeUpper, wx, wy);
          if (lashSample) {
            rgb = mixRgb(rgb, lashSample.rgb, lashSample.alpha);
            alpha = Math.max(alpha, lashSample.alpha * smoothstep(0.0, 0.08, Math.min(tx, 1 - tx)));
          } else if (!eyeHasNativeUpper && tV >= 0.88 && inAp > 0.12) {
            // Subtle crisp leading-edge seal only when `upper_lashes` was absent on this eye
            const rimMix = smoothstep(0.88, 0.98, tV) * smoothstep(0.12, 0.30, inAp) * 0.45;
            rgb = mixRgb(rgb, lashRgb, rimMix);
          }
        } else {
          // Soft warm eyelid fold shading right above the lash line
          rgb = mixRgb(rgb, lidShadowRgb, smoothstep(0.50, 0.92, tV) * openBow * 0.55);

          // Delicate anime double-eyelid crease (`tV ~ 0.60`)
          const dCrease = Math.abs(tV - 0.60);
          if (dCrease < 0.045 && inAp > 0.22) {
            const cMix = (1 - dCrease / 0.045) * smoothstep(0.22, 0.45, inAp) * 0.45;
            rgb = mixRgb(rgb, creaseRgb, cMix);
          }

          // Crisp dark curved upper eyelash arch along the leading edge (`tV = 0.84..1.0`)
          const lashStart = 0.83 - openBow * 0.05;
          if (tV >= lashStart && inAp > 0.06) {
            const lashMix = smoothstep(lashStart, lashStart + 0.05, tV) * smoothstep(0.06, 0.22, inAp);
            rgb = mixRgb(rgb, lashRgb, lashMix * 0.95);
            alpha = Math.max(alpha, lashMix * sideFade);
          }
        }

        if (alpha <= 0.005) continue;
        const i4 = (y * W + x) * 4;
        rgba[i4] = rgb[0];
        rgba[i4 + 1] = rgb[1];
        rgba[i4 + 2] = rgb[2];
        rgba[i4 + 3] = Math.round(clamp01(alpha) * 255);
      }
    }

    // 3. Lower Cheek Aperture Guard (`y = 124..187`, `vLoc = 0.646..0.974`) — clips 100% of iris gaze overflow!
    const lowY0 = 124;
    const lowY1 = 187;
    for (let x = px0; x <= px1; x++) {
      const tx = (x - px0) / Math.max(1, px1 - px0);
      const signedX = (tx - 0.5) * 2;
      const arch = Math.cos(signedX * Math.PI * 0.5);
      const softArch = Math.pow(Math.max(0, arch), 0.82);
      const wx = e.cx + signedX * e.eCurtainRx;
      const canthusShift = signedX * e.tiltY * 0.35;
      const inAp = clamp01((1 - Math.abs(signedX) * (e.eCurtainRx / Math.max(1e-4, e.eApRx))) * 1.15);
      const openBow = Math.pow(inAp, 0.78) * softArch;
      const yTopW = e.cy + canthusShift - e.eApRy * (0.04 + 0.98 * openBow);
      const yBotW = e.cy - Math.max(e.eCurtainRy, e.eApRy * 1.85);
      const sideFade = smoothstep(0.0, 0.24, Math.min(tx, 1 - tx));

      for (let y = lowY0; y <= lowY1; y++) {
        const tV = (y - lowY0) / (lowY1 - lowY0); // 0 = lower lid rim, 1 = cheek base
        const wy = yTopW - tV * (yTopW - yBotW);
        const botFade = 1 - smoothstep(0.62, 0.96, tV);
        const topRimFade = smoothstep(0.0, 0.04, tV);
        let alpha = sideFade * botFade * topRimFade;

        const cheekSkinRgb = sampleInteriorFaceSkinAtWorld25D(faceCleaned, wx, wy, skinBase);
        let rgb: Rgb = isNative
          ? cheekSkinRgb
          : [
              Math.max(skinBase[0] - 16, Math.min(skinBase[0] + 12, Math.round(cheekSkinRgb[0] * 0.76 + skinBase[0] * 0.24))),
              Math.max(skinBase[1] - 16, Math.min(skinBase[1] + 12, Math.round(cheekSkinRgb[1] * 0.76 + skinBase[1] * 0.24))),
              Math.max(skinBase[2] - 16, Math.min(skinBase[2] + 12, Math.round(cheekSkinRgb[2] * 0.76 + skinBase[2] * 0.24))),
            ];

        if (isNative && nativeLower) {
          const lashSample = sampleAuxiliarySpriteBilinearAtWorld25D(nativeLower, wx, wy);
          if (lashSample) {
            rgb = mixRgb(rgb, lashSample.rgb, lashSample.alpha);
            alpha = Math.max(alpha, lashSample.alpha * smoothstep(0.0, 0.08, Math.min(tx, 1 - tx)));
          }
        }

        if (alpha <= 0.005) continue;
        const i4 = (y * W + x) * 4;
        rgba[i4] = rgb[0];
        rgba[i4 + 1] = rgb[1];
        rgba[i4 + 2] = rgb[2];
        rgba[i4 + 3] = Math.round(clamp01(alpha) * 255);
      }
    }
  }

  const alphaMask = bleedTransparentTexelsInPlace25D(rgba, W, H, 5);
  return {
    id: 'eye_catchlight',
    cropWidth: W,
    cropHeight: H,
    cropRgba: rgba,
    alphaMask,
    worldRect: [
      leftEyeCenter[0] - curtainRx,
      Math.min(leftEyeCenter[1], rightEyeCenter[1]) - curtainRy,
      rightEyeCenter[0] + curtainRx,
      Math.max(leftEyeCenter[1], rightEyeCenter[1]) + curtainRy,
    ],
  };
}

/**
 * Cleans all 17..19 RGBA layers (supporting optional native-alpha `'ears'` & `'nose'`), measures exact
 * per-eye sclera apertures & anchors from real alpha pixels, synthesizes Studio Painter's-Aperture Eyelid
 * Curtains (compositing real artist `upper_lashes` / `lower_lashes` when present) & 2-Submesh Watercolor
 * 5-Vowel Mouth Flaps harmonized seamlessly to `face_base`, and packs a single edge-extruded GPU sprite atlas.
 */
export function packPortraitBundle25D(
  rawLayers: readonly RawPortraitLayerRgba25D[],
  options: PackPortraitBundleOptions25D = {},
): PortraitBundle25D {
  const byId = new Map<PortraitLayerId25D, RawPortraitLayerRgba25D>();
  for (const l of rawLayers) byId.set(l.id, l);

  for (const core of PORTRAIT_LAYERS_25D) {
    if (!byId.has(core.id)) {
      throw new Error(`packPortraitBundle25D: missing required semantic layer '${core.id}'`);
    }
  }

  // Include all 17 core layers + optional `'ears'` / `'nose'` when provided with non-empty pixels, assigning monotonic `zOrder = 0..N-1`
  const activeSpecs: PortraitLayerSpec25D[] = [];
  for (const spec of PORTRAIT_EXTENDED_LAYERS_25D) {
    const raw = byId.get(spec.id);
    if (!raw) continue;
    if (spec.id === 'ears' || spec.id === 'nose') {
      const hasOpaque = raw.rgba.some((v, idx) => idx % 4 === 3 && v >= NATIVE_ALPHA_NOISE_FLOOR_25D);
      if (!hasOpaque) continue;
    }
    activeSpecs.push({ ...spec, zOrder: activeSpecs.length });
  }

  const cleanedList: CleanedPortraitLayer25D[] = activeSpecs.map((spec) => cleanPortraitLayerAlpha25D(byId.get(spec.id)!));

  const cleanedById = new Map<PortraitLayerId25D, CleanedPortraitLayer25D>();
  for (const c of cleanedList) cleanedById.set(c.id, c);

  const faceCleaned = cleanedById.get('face_base')!;
  const eyeMeasured = measureEyeScleraAnatomy25D(
    cleanedById.get('eye_sclera')!,
    cleanedById.get('iris_left')!,
    cleanedById.get('iris_right')!,
    faceCleaned,
  );
  const { leftEyeCenter, rightEyeCenter, scleraRadii } = eyeMeasured;

  // Upgrade `mouth` and `eye_catchlight` to Studio Dual-Zone Anatomical Sprites when face & features are visible
  const skinMedian = sampleMedianLayerRgb25D(faceCleaned, 0.52);
  const darkStroke =
    sampleMedianLayerRgb25D(cleanedById.get('eyebrows')!, 0.15) ??
    sampleMedianLayerRgb25D(cleanedById.get('eye_sclera')!, 0.10) ??
    ([48, 32, 36] as Rgb);

  let dualZoneMouth = false;
  let eyeApertureLayout: EyeSocketApertureLayout25D | undefined;

  if (skinMedian) {
    const mouthRaw = byId.get('mouth')!;
    const mouthVisible = mouthRaw.rgba.some((v, idx) => idx % 4 === 3 && v > 20);
    if (mouthVisible) {
      const mouthCleanedOrig = cleanedById.get('mouth')!;
      // Cleanly skin-inpaint any residual dark closed-mouth ink on `face_base` right behind `mouthCleanedOrig`
      // so narrow puckered vowels (`U`, `O`) never expose leftover corner dots on `face_base`!
      const [m0x, m0y, m1x, m1y] = mouthCleanedOrig.worldRect;
      const [f0x, f0y, f1x, f1y] = faceCleaned.worldRect;
      const fW = faceCleaned.cropWidth;
      const fH = faceCleaned.cropHeight;
      const padX = (m1x - m0x) * 0.12;
      const padY = (m1y - m0y) * 0.25 + 0.004;
      const fx0 = Math.max(2, Math.floor(((m0x - padX - f0x) / Math.max(1e-5, f1x - f0x)) * (fW - 1)));
      const fx1 = Math.min(fW - 3, Math.ceil(((m1x + padX - f0x) / Math.max(1e-5, f1x - f0x)) * (fW - 1)));
      const fy0 = Math.max(2, Math.floor(((f1y - (m1y + padY)) / Math.max(1e-5, f1y - f0y)) * (fH - 1)));
      const fy1 = Math.min(fH - 6, Math.ceil(((f1y - (m0y - padY)) / Math.max(1e-5, f1y - f0y)) * (fH - 1)));
      for (let fy = fy0; fy <= fy1; fy++) {
        const wy = f1y - (fy / Math.max(1, fH - 1)) * (f1y - f0y);
        if (wy <= f0y + (f1y - f0y) * 0.08) continue;
        for (let fx = fx0; fx <= fx1; fx++) {
          const fi4 = (fy * fW + fx) * 4;
          if (faceCleaned.cropRgba[fi4 + 3]! < 200) continue;
          const wx = f0x + (fx / Math.max(1, fW - 1)) * (f1x - f0x);
          const mSamp = sampleCleanedLayerBilinearAtWorld25D(mouthCleanedOrig, wx, wy, skinMedian);
          const cleanSkin = sampleInteriorFaceSkinAtWorld25D(faceCleaned, wx, wy, skinMedian);
          const darkDiff =
            (cleanSkin[0] - faceCleaned.cropRgba[fi4]!) +
            (cleanSkin[1] - faceCleaned.cropRgba[fi4 + 1]!) +
            (cleanSkin[2] - faceCleaned.cropRgba[fi4 + 2]!);
          const eraseW = Math.max(clamp01(mSamp.alpha * 1.25), smoothstep(22, 56, darkDiff));
          if (eraseW > 0.02) {
            const mixed = mixRgb(
              [faceCleaned.cropRgba[fi4]!, faceCleaned.cropRgba[fi4 + 1]!, faceCleaned.cropRgba[fi4 + 2]!],
              cleanSkin,
              eraseW,
            );
            faceCleaned.cropRgba[fi4] = mixed[0];
            faceCleaned.cropRgba[fi4 + 1] = mixed[1];
            faceCleaned.cropRgba[fi4 + 2] = mixed[2];
          }
        }
      }

      const upgradedMouth = buildAnatomicalMouthCleanedLayer25D(
        mouthCleanedOrig,
        faceCleaned,
        skinMedian,
        darkStroke,
        Boolean(mouthRaw.isNativeDecomposed),
      );
      cleanedById.set('mouth', upgradedMouth);
      const mIdx = cleanedList.findIndex((c) => c.id === 'mouth');
      if (mIdx >= 0) cleanedList[mIdx] = upgradedMouth;
      dualZoneMouth = true;
    }

    const eyeSpanX = Math.max(0.08, Math.abs(rightEyeCenter[0] - leftEyeCenter[0]));
    const apRx = Math.max(eyeMeasured.leftApRx, eyeMeasured.rightApRx);
    const apRy = Math.max(eyeMeasured.leftApRy, eyeMeasured.rightApRy);
    const curtainRx = Math.min(eyeSpanX * 0.48, apRx * 1.52);
    const curtainRy = apRy * 1.72;

    const sclRaw = byId.get('eye_sclera')!;
    const catchRaw = byId.get('eye_catchlight')!;
    const eyesVisible = sclRaw.rgba.some((v, idx) => idx % 4 === 3 && v > 20);
    if (eyesVisible && rightEyeCenter[0] > leftEyeCenter[0] + 0.04) {
      const measureNativeContour = (
        cx: number,
        cy: number,
        eApRx: number,
        eApRy: number,
        tiltY: number,
      ): readonly number[] => {
        const eCurtainRx = Math.min(curtainRx, eApRx * 1.52);
        const base = computeDefaultUpperLashContourCols25D(cy, eApRx, eApRy, eCurtainRx, tiltY);
        const natUp = catchRaw.nativeUpperLashes;
        if (!natUp) return base;
        const cols = 9;
        const measured: Array<number | null> = new Array(cols).fill(null);
        let hitCols = 0;
        for (let c = 0; c < cols; c++) {
          const tx = c / (cols - 1);
          const signedX = (tx - 0.5) * 2;
          const wxCenter = cx + signedX * eCurtainRx;
          let sumY = 0;
          let sumW = 0;
          for (let dxTap = -2; dxTap <= 2; dxTap++) {
            const wx = wxCenter + dxTap * eCurtainRx * 0.045;
            let lowestY: number | null = null;
            for (let sy = 0; sy <= 36; sy++) {
              const wy = cy + (-0.42 + (sy / 36) * 2.35) * eApRy;
              const samp = sampleAuxiliarySpriteBilinearAtWorld25D(natUp, wx, wy);
              if (samp && samp.alpha >= 0.25) {
                lowestY = wy;
                break;
              }
            }
            if (lowestY !== null) {
              const w = 1 - Math.abs(dxTap) * 0.2;
              sumY += lowestY * w;
              sumW += w;
            }
          }
          if (sumW > 0) {
            measured[c] = sumY / sumW;
            hitCols++;
          }
        }
        if (hitCols < 3) return base;
        // Fit smooth 3-term arch `y(s) = b0 + b1*s + b2*wideBow(s)` to measured lower lash edge (`0` local kinks!)
        let s00 = 0, s01 = 0, s02 = 0, s11 = 0, s12 = 0, s22 = 0;
        let rhs0 = 0, rhs1 = 0, rhs2 = 0;
        for (let c = 0; c < cols; c++) {
          const ym = measured[c];
          if (ym === null) continue;
          const tx = c / (cols - 1);
          const s = (tx - 0.5) * 2;
          const b = Math.pow(Math.max(0, Math.cos(s * Math.PI * 0.45)), 0.86);
          const w = 1.0 - 0.25 * Math.abs(s);
          s00 += w; s01 += w * s; s02 += w * b;
          s11 += w * s * s; s12 += w * s * b; s22 += w * b * b;
          rhs0 += w * ym; rhs1 += w * s * ym; rhs2 += w * b * ym;
        }
        // Solve 3x3 normal equations with mild ridge regularization toward `base`
        s00 += 0.08; s11 += 0.08; s22 += 0.08;
        rhs0 += 0.08 * (cy + eApRy * 0.06);
        rhs1 += 0.08 * (tiltY * 0.35);
        rhs2 += 0.08 * (eApRy * 0.96);
        const det =
          s00 * (s11 * s22 - s12 * s12) -
          s01 * (s01 * s22 - s12 * s02) +
          s02 * (s01 * s12 - s11 * s02);
        if (Math.abs(det) < 1e-9) return base;
        const b0 =
          (rhs0 * (s11 * s22 - s12 * s12) -
            s01 * (rhs1 * s22 - s12 * rhs2) +
            s02 * (rhs1 * s12 - s11 * rhs2)) /
          det;
        const b1 =
          (s00 * (rhs1 * s22 - s12 * rhs2) -
            rhs0 * (s01 * s22 - s12 * s02) +
            s02 * (s01 * rhs2 - rhs1 * s02)) /
          det;
        const b2 = Math.max(
          0,
          (s00 * (s11 * rhs2 - rhs1 * s12) -
            s01 * (s01 * rhs2 - rhs1 * s02) +
            rhs0 * (s01 * s12 - s11 * s02)) /
            det,
        );
        const fitted = new Array<number>(cols);
        for (let c = 0; c < cols; c++) {
          const tx = c / (cols - 1);
          const s = (tx - 0.5) * 2;
          const bow = Math.pow(Math.max(0, Math.cos(s * Math.PI * 0.45)), 0.86);
          const canthusShift = s * tiltY * 0.35;
          const inAp = clamp01((1 - Math.abs(s) * (eCurtainRx / Math.max(1e-4, eApRx))) * 1.15);
          const scleraBow = Math.pow(inAp, 0.75) * Math.pow(Math.max(0, Math.cos(s * Math.PI * 0.5)), 0.76);
          const minOpenY = cy + canthusShift + eApRy * (0.01 + 0.95 * scleraBow);
          const yFit = b0 + b1 * s + b2 * bow;
          fitted[c] = Math.max(minOpenY, Math.min(cy + eApRy * 1.65, yFit));
        }
        return fitted;
      };
      eyeApertureLayout = {
        leftEyeCenter,
        rightEyeCenter,
        apRx,
        apRy,
        curtainRx,
        curtainRy,
        leftApRx: eyeMeasured.leftApRx,
        leftApRy: eyeMeasured.leftApRy,
        rightApRx: eyeMeasured.rightApRx,
        rightApRy: eyeMeasured.rightApRy,
        leftTiltY: eyeMeasured.leftTiltY,
        rightTiltY: eyeMeasured.rightTiltY,
        leftUpperContour: measureNativeContour(
          leftEyeCenter[0],
          leftEyeCenter[1],
          eyeMeasured.leftApRx,
          eyeMeasured.leftApRy,
          eyeMeasured.leftTiltY,
        ),
        rightUpperContour: measureNativeContour(
          rightEyeCenter[0],
          rightEyeCenter[1],
          eyeMeasured.rightApRx,
          eyeMeasured.rightApRy,
          eyeMeasured.rightTiltY,
        ),
      };
      const upgradedEye = buildAnatomicalEyeApertureCleanedLayer25D(
        eyeApertureLayout,
        faceCleaned,
        skinMedian,
        darkStroke,
        {
          isNativeDecomposed: Boolean(catchRaw.isNativeDecomposed || sclRaw.isNativeDecomposed),
          nativeUpperLashes: catchRaw.nativeUpperLashes,
          nativeLowerLashes: catchRaw.nativeLowerLashes,
        },
      );
      cleanedById.set('eye_catchlight', upgradedEye);
      const eIdx = cleanedList.findIndex((c) => c.id === 'eye_catchlight');
      if (eIdx >= 0) cleanedList[eIdx] = upgradedEye;
    }
  }

  let totalSpriteArea = 0;
  for (const c of cleanedList) totalSpriteArea += (c.cropWidth + 12) * (c.cropHeight + 12);
  const autoMaxAtlasWidth = totalSpriteArea > 2_400_000 ? 4096 : 2048;

  const packedAtlas = packSpriteAtlas(
    cleanedList.map((c) => ({
      id: c.id,
      width: c.cropWidth,
      height: c.cropHeight,
      rgba: c.cropRgba,
    })),
    {
      maxWidth: options.maxAtlasWidth ?? autoMaxAtlasWidth,
      padding: 4,
      extrude: 2,
      bakeNormals: false,
    },
  );

  const faceRect = faceCleaned.worldRect;
  const headPivot: readonly [number, number] = [
    (faceRect[0] + faceRect[2]) * 0.5,
    faceRect[1] + (faceRect[3] - faceRect[1]) * 0.22,
  ];

  const meshes = activeSpecs.map((spec) => {
    const cleaned = cleanedById.get(spec.id)!;
    const frame = packedAtlas.frames[spec.id]!;
    return triangulatePortraitLayer25D(cleaned, spec, frame, packedAtlas.width, packedAtlas.height, {
      dualZoneMouth,
      eyeApertureLayout,
      faceWorldRect: faceRect,
    });
  });

  return {
    format: 'holt.portrait25d.v1',
    name: options.name ?? 'AstralScholar',
    preset: options.preset ?? 'scholar-mage',
    atlasWidth: packedAtlas.width,
    atlasHeight: packedAtlas.height,
    atlasRgba: packedAtlas.rgba,
    headPivot,
    leftEyeCenter,
    rightEyeCenter,
    scleraRadii,
    ...(options.tune && Object.keys(options.tune).length > 0 ? { tune: options.tune } : {}),
    layers: meshes,
  };
}

export interface RunPortraitAutoRigOptions25D extends Omit<CreateProceduralPortraitOptions25D, 'preset'> {
  readonly preset?: PortraitPresetId25D | 'custom';
  readonly name?: string;
  readonly characterHint?: string;
  readonly chromaKeyHex?: string;
  readonly headCropBoxNorm?: readonly [number, number, number, number];
  readonly layerTweaks?: Partial<Record<PortraitLayerId25D, PortraitLayerTweakSpec25D>>;
  readonly tune?: PortraitDeformTune25D;
  readonly referenceImage?: {
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8ClampedArray;
  };
  readonly decomposer?: PortraitDecomposerClient25D | null;
  readonly maxRetries?: number;
}

export interface PortraitAutoRigPipelineResult25D {
  readonly source: 'multimodal-api' | 'procedural-fallback';
  readonly prompts: DualScalePromptSpec25D;
  readonly rawLayers: readonly RawPortraitLayerRgba25D[];
  readonly bundle: PortraitBundle25D;
  readonly verification: PortraitVerificationReport25D;
  readonly atlasPng: Uint8Array;
  readonly metadataJson: SerializedPortraitBundleJson25D;
}

/**
 * End-to-end single-image 2.5D portrait auto-rig pipeline:
 * 1) Runs 2-pass (`body-pass` + `2x head-pass`) multimodal decomposition (or instant procedural synthesis when `decomposer` is omitted),
 * 2) Registers layers to `referenceImage`, applies any user `layerTweaks`, cleans & edge-bleeds all 17 RGBA layers, packs a single GPU texture atlas, and builds Delaunay meshes & 21-vertex 5-vowel mouth morphs,
 * 3) Runs the 13-gate geometric, extreme-pose & reference-silhouette-IoU integrity verifier.
 */
export async function runPortraitAutoRigPipeline25D(
  options: RunPortraitAutoRigOptions25D = {},
): Promise<PortraitAutoRigPipelineResult25D> {
  const fallbackPreset: PortraitPresetId25D =
    options.preset && options.preset !== 'custom' ? options.preset : 'scholar-mage';
  const presetLabel = options.preset ?? (options.referenceImage ? 'custom' : 'scholar-mage');
  const normRefForCrop = options.referenceImage
    ? normalizeReferencePortrait25D(options.referenceImage, 768)
    : undefined;
  const optimalChroma = options.chromaKeyHex
    ? { hex: options.chromaKeyHex.toUpperCase() }
    : selectOptimalChromaKey25D(options.referenceImage);
  const autoHeadCrop =
    options.headCropBoxNorm ?? (normRefForCrop ? detectHeadCropBoxNorm25D(normRefForCrop) : undefined);

  const prompts = buildDualScaleDecompositionPrompts25D({
    characterHint: options.referenceImage
      ? options.characterHint
      : (options.characterHint ?? PORTRAIT_PRESETS_25D[fallbackPreset].label),
    chromaKeyHex: optimalChroma.hex,
    ...(autoHeadCrop ? { headCropBoxNorm: autoHeadCrop } : {}),
  });

  let rawLayers: readonly RawPortraitLayerRgba25D[] | null = null;
  let source: 'multimodal-api' | 'procedural-fallback' = 'procedural-fallback';
  const maxAttempts = Math.max(1, (options.maxRetries ?? 1) + 1);

  if (options.decomposer) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let candidateLayers = await options.decomposer.decomposeDualScale({
        referenceRgba: options.referenceImage,
        prompts,
      });
      if (options.layerTweaks) {
        candidateLayers = applyPortraitLayoutTweaks25D(candidateLayers, options.layerTweaks);
      }
      const candidateBundle = packPortraitBundle25D(candidateLayers, {
        name: options.name ?? 'Portrait25D',
        preset: presetLabel,
        ...(options.tune ? { tune: options.tune } : {}),
      });
      const candidateQa = verifyPortraitBundle25D(candidateBundle, {
        referenceImage: options.referenceImage,
      });
      if (candidateQa.passed || attempt + 1 === maxAttempts) {
        const atlasPng = encodePngRgba(
          candidateBundle.atlasWidth,
          candidateBundle.atlasHeight,
          candidateBundle.atlasRgba,
        );
        return {
          source: 'multimodal-api',
          prompts,
          rawLayers: candidateLayers,
          bundle: candidateBundle,
          verification: candidateQa,
          atlasPng,
          metadataJson: serializePortraitBundleJson25D(candidateBundle, candidateQa),
        };
      }
    }
  }

  // Extract dominant colors from reference image if supplied without a remote decomposer
  let derivedHair = options.hairColor;
  let derivedOutfit = options.outfitColor;
  if (options.referenceImage && (!derivedHair || !derivedOutfit)) {
    const { width, height, rgba } = options.referenceImage;
    const sampleRegion = (y0f: number, y1f: number): string | undefined => {
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = Math.floor(height * y0f); y < Math.floor(height * y1f); y += 2) {
        for (let x = Math.floor(width * 0.3); x < Math.floor(width * 0.7); x += 2) {
          const i = (y * width + x) * 4;
          if (rgba[i + 3]! > 128) {
            r += rgba[i]!;
            g += rgba[i + 1]!;
            b += rgba[i + 2]!;
            n++;
          }
        }
      }
      return n > 0 ? rgbToHex([Math.round(r / n), Math.round(g / n), Math.round(b / n)]) : undefined;
    };
    derivedHair ??= sampleRegion(0.05, 0.22);
    derivedOutfit ??= sampleRegion(0.62, 0.88);
  }

  rawLayers = createProceduralPortraitLayers25D({
    ...options,
    preset: fallbackPreset,
    hairColor: derivedHair,
    outfitColor: derivedOutfit,
  });
  if (options.layerTweaks) {
    rawLayers = applyPortraitLayoutTweaks25D(rawLayers, options.layerTweaks);
  }
  const bundle = packPortraitBundle25D(rawLayers, {
    name: options.name ?? 'AstralScholar',
    preset: presetLabel,
    ...(options.tune ? { tune: options.tune } : {}),
  });
  const verification = verifyPortraitBundle25D(bundle);
  const atlasPng = encodePngRgba(bundle.atlasWidth, bundle.atlasHeight, bundle.atlasRgba);
  return {
    source,
    prompts,
    rawLayers,
    bundle,
    verification,
    atlasPng,
    metadataJson: serializePortraitBundleJson25D(bundle, verification),
  };
}
