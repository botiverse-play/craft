// End-to-End Stylized 3D Character & Prop Generation, Auto-Rigging, Binary `.glb` Normalization & `@botiverse/oar` HostTools (`@holtjs/craft/ai3d`).
// 100% pure ES2022 TypeScript — zero forced runtime dependencies, zero static `node:*` imports.

import { encodePngRgba, parseHexRgb, rgbToHex, type Rgb } from './pixel.ts';

// ============================================================================
// 1. Style Presets (`cozy-island-chibi`, `stylized-quadruped-companion`, ...)
// ============================================================================

export type Stylized3DPresetId =
  | 'cozy-island-chibi'
  | 'stylized-quadruped-companion'
  | 'lowpoly-adventure'
  | 'cozy-island-prop';

export type AutoRigType3D = 'biped' | 'quadruped' | 'none';
export type AutoRigSkeletonSpec3D = 'tripo' | 'mixamo' | 'vrm' | 'unity' | 'unreal';

export interface Stylized3DPresetSpec {
  readonly id: Stylized3DPresetId;
  readonly label: string;
  readonly rigType: AutoRigType3D;
  readonly targetHeightMeters: number;
  readonly roughnessRange: readonly [number, number];
  readonly maxMetalness: number;
  readonly specularFactor: number;
  readonly stylePromptPrefix: string;
  readonly poseDirective: string;
  readonly negativePrompt: string;
}

export const STYLE_PRESETS_3D: Readonly<Record<Stylized3DPresetId, Stylized3DPresetSpec>> = {
  'cozy-island-chibi': {
    id: 'cozy-island-chibi',
    label: 'Cozy Island Chibi Villager (2.1:1 Rounded Proportions)',
    rigType: 'biped',
    targetHeightMeters: 1.35,
    roughnessRange: [0.62, 0.90],
    maxMetalness: 0.08,
    specularFactor: 0.35,
    stylePromptPrefix:
      'cozy life-sim island villager 3D character, adorable 2.1:1 large rounded chibi head-to-body ratio, warm oval button eyes, soft rosy cheeks, rounded pastel matte clay and woven fabric finish, clean toy-like silhouette',
    poseDirective:
      'full-body front view standing in a symmetric 35-degree A-pose, arms clearly separated from torso, legs slightly apart, flat shoes planted level on ground, no floor pedestal',
    negativePrompt:
      'photorealistic human skin pores, uncanny realistic proportions, merged arms, touching legs, floating pedestal base, harsh metallic glare, dark horror clutter, motion blur, cropped feet',
  },
  'stylized-quadruped-companion': {
    id: 'stylized-quadruped-companion',
    label: 'Stylized Quadruped Companion (Wolf / Dog / Fox)',
    rigType: 'quadruped',
    targetHeightMeters: 0.78,
    roughnessRange: [0.64, 0.92],
    maxMetalness: 0.06,
    specularFactor: 0.32,
    stylePromptPrefix:
      'stylized cozy adventure 3D quadruped animal companion, soft sculpted fur clumps, expressive friendly eyes, clean stylized silhouette, warm matte finish',
    poseDirective:
      'full-body neutral standing 4-legged pose facing forward, all four paws clearly separated and planted flat on ground, tail extended cleanly behind, no ground base',
    negativePrompt:
      'merged legs, sitting pose, curled tail touching body, pedestal base, photorealistic noisy fur strands, cropped paws',
  },
  'lowpoly-adventure': {
    id: 'lowpoly-adventure',
    label: 'Clean Stylized Adventure Character',
    rigType: 'biped',
    targetHeightMeters: 1.65,
    roughnessRange: [0.52, 0.86],
    maxMetalness: 0.15,
    specularFactor: 0.42,
    stylePromptPrefix:
      'clean stylized 3D adventure game character, crisp readable color blocks, soft hand-painted matte shading, charming proportions',
    poseDirective:
      'full-body symmetric A-pose, arms and legs cleanly separated for skeletal skinning, no floor stand',
    negativePrompt: 'photorealistic noise, pedestal stand, merged fingers, tangled cape touching legs, cropped feet',
  },
  'cozy-island-prop': {
    id: 'cozy-island-prop',
    label: 'Cozy Island Diorama Prop / Building',
    rigType: 'none',
    targetHeightMeters: 1.2,
    roughnessRange: [0.58, 0.88],
    maxMetalness: 0.12,
    specularFactor: 0.38,
    stylePromptPrefix:
      'cozy stylized 3D island game prop, bevelled rounded wood and pastel painted clay edges, warm inviting miniature diorama aesthetic',
    poseDirective: 'isolated single 3D object centered on flat bottom base, clean silhouette',
    negativePrompt: 'background room, messy wires, realistic grime, cropped edges, thin floating splinters',
  },
};

export interface BuildStylized3DPromptOptions {
  readonly preset?: Stylized3DPresetId;
  readonly paletteHint?: ExtractedReferencePalette3D | null;
  readonly extraTraits?: readonly string[];
  readonly customNegativePrompt?: string;
}

export interface BuiltStylized3DPrompt {
  readonly preset: Stylized3DPresetSpec;
  readonly prompt: string;
  readonly negativePrompt: string;
}

/** Build a rigging-safe, proportion-locked stylized 3D generation prompt & negative prompt. */
export function buildStylized3DPrompt(
  subject: string,
  options: Stylized3DPresetId | BuildStylized3DPromptOptions = 'cozy-island-chibi',
): BuiltStylized3DPrompt {
  const opts: BuildStylized3DPromptOptions = typeof options === 'string' ? { preset: options } : options;
  const preset = STYLE_PRESETS_3D[opts.preset ?? 'cozy-island-chibi'];
  const parts: string[] = [preset.stylePromptPrefix];
  if (subject.trim()) parts.push(subject.trim());
  if (opts.extraTraits && opts.extraTraits.length > 0) {
    parts.push(opts.extraTraits.map((t) => t.trim()).filter(Boolean).join(', '));
  }
  if (opts.paletteHint) {
    parts.push(
      `harmonious color palette featuring ${opts.paletteHint.topHex} headwear/hair, ${opts.paletteHint.midHex} outfit, and ${opts.paletteHint.accentHex} accents`,
    );
  }
  parts.push(preset.poseDirective);

  const neg = opts.customNegativePrompt
    ? `${preset.negativePrompt}, ${opts.customNegativePrompt}`
    : preset.negativePrompt;
  return {
    preset,
    prompt: parts.join(', '),
    negativePrompt: neg,
  };
}

// ============================================================================
// 2. Reference Photo Preprocessing & Palette Extraction (`prepareReferenceImageFor3D`)
// ============================================================================

export interface ExtractedReferencePalette3D {
  readonly topHex: string;
  readonly midHex: string;
  readonly lowerHex: string;
  readonly skinHex: string;
  readonly accentHex: string;
}

export interface PrepareReferenceImageOptions3D {
  /** Target square output resolution in pixels (`default = 512`). */
  readonly targetSize?: number;
  /** Safe empty margin fraction around the subject silhouette (`0.04..0.30`, `default = 0.12`). */
  readonly marginRatio?: number;
  /** Neutral background fill `[R, G, B, A]` (`default = [245, 244, 240, 255]` warm studio off-white). */
  readonly backgroundRgba?: readonly [number, number, number, number];
  /** Alpha threshold (`1..254`) or corner color tolerance (`default = 22`) used to isolate the foreground subject. */
  readonly backgroundTolerance?: number;
}

export interface PreparedReferenceImage3D {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
  readonly pngBytes: Uint8Array;
  readonly subjectBounds: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number };
  readonly palette: ExtractedReferencePalette3D;
}

/** Extract dominant regional colors (hair/hat, outfit, shoes, warm skin, saturated accent) from an RGBA8 reference image. */
export function extractReferenceImagePalette(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): ExtractedReferencePalette3D {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) {
    return {
      topHex: '#6d4c3d',
      midHex: '#5bb5a2',
      lowerHex: '#4f5d75',
      skinHex: '#ffdfc4',
      accentHex: '#f4a261',
    };
  }

  // Detect corner background color in case image is opaque JPEG-decoded RGBA
  const c0: Rgb = [rgba[0]!, rgba[1]!, rgba[2]!];
  const cornerAlpha = rgba[3]!;

  let minY = height, maxY = -1, minX = width, maxX = -1;
  const isFg = (idx4: number): boolean => {
    const a = rgba[idx4 + 3]!;
    if (a < 32) return false;
    if (cornerAlpha >= 245) {
      const dr = Math.abs(rgba[idx4]! - c0[0]);
      const dg = Math.abs(rgba[idx4 + 1]! - c0[1]);
      const db = Math.abs(rgba[idx4 + 2]! - c0[2]);
      if (dr + dg + db < 28) return false;
    }
    return true;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isFg((y * width + x) * 4)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxY < minY) {
    minX = 0; maxX = width - 1; minY = 0; maxY = height - 1;
  }

  const spanH = Math.max(1, maxY - minY + 1);
  let topR = 0, topG = 0, topB = 0, topN = 0;
  let midR = 0, midG = 0, midB = 0, midN = 0;
  let lowR = 0, lowG = 0, lowB = 0, lowN = 0;
  let skinR = 0, skinG = 0, skinB = 0, skinN = 0;
  let bestSat = -1;
  let accent: Rgb = [244, 162, 97];

  for (let y = minY; y <= maxY; y++) {
    const relY = (y - minY) / spanH;
    for (let x = minX; x <= maxX; x++) {
      const i = (y * width + x) * 4;
      if (!isFg(i)) continue;
      const r = rgba[i]!, g = rgba[i + 1]!, b = rgba[i + 2]!;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const sat = mx > 0 ? (mx - mn) / mx : 0;

      // Warm peach/tan heuristic in upper-half face region
      if (relY >= 0.12 && relY <= 0.55 && r > 135 && g > 95 && b > 70 && r > g && g >= b - 12 && sat < 0.58) {
        skinR += r; skinG += g; skinB += b; skinN++;
      } else if (relY < 0.34) {
        topR += r; topG += g; topB += b; topN++;
      } else if (relY < 0.74) {
        midR += r; midG += g; midB += b; midN++;
      } else {
        lowR += r; lowG += g; lowB += b; lowN++;
      }

      if (sat > bestSat && mx > 64 && mn < 230) {
        bestSat = sat;
        accent = [r, g, b];
      }
    }
  }

  const avgHex = (sr: number, sg: number, sb: number, n: number, fallback: string): string =>
    n > 0 ? rgbToHex([Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)]) : fallback;

  return {
    topHex: avgHex(topR, topG, topB, topN, '#6d4c3d'),
    midHex: avgHex(midR, midG, midB, midN, '#5bb5a2'),
    lowerHex: avgHex(lowR, lowG, lowB, lowN, '#4f5d75'),
    skinHex: skinN > 4 ? avgHex(skinR, skinG, skinB, skinN, '#ffdfc4') : '#ffdfc4',
    accentHex: bestSat > 0.15 ? rgbToHex(accent) : '#f4a261',
  };
}

/**
 * Auto-trim, center, and pad an arbitrary reference photo/sketch into a clean `1:1` square studio PNG
 * so Image-to-3D generation preserves full head-to-shoe proportions without clipping hats, ears, or feet!
 */
export function prepareReferenceImageFor3D(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  options: PrepareReferenceImageOptions3D = {},
): PreparedReferenceImage3D {
  const size = Math.max(32, Math.min(2048, (options.targetSize ?? 512) | 0));
  const margin = Math.max(0.04, Math.min(0.32, options.marginRatio ?? 0.12));
  const bg = options.backgroundRgba ?? [245, 244, 240, 255];
  const tol = Math.max(4, options.backgroundTolerance ?? 24);

  const cornerR = rgba[0] ?? 255;
  const cornerG = rgba[1] ?? 255;
  const cornerB = rgba[2] ?? 255;
  const cornerA = rgba[3] ?? 0;

  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3] ?? 0;
      if (a < 16) continue;
      if (cornerA >= 245) {
        const diff = Math.abs((rgba[i] ?? 0) - cornerR) + Math.abs((rgba[i + 1] ?? 0) - cornerG) + Math.abs((rgba[i + 2] ?? 0) - cornerB);
        if (diff <= tol) continue;
      }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) {
    minX = 0; minY = 0; maxX = Math.max(0, width - 1); maxY = Math.max(0, height - 1);
  }

  const cropW = Math.max(1, maxX - minX + 1);
  const cropH = Math.max(1, maxY - minY + 1);
  const innerSpan = Math.max(8, Math.round(size * (1 - margin * 2)));
  const scale = Math.min(innerSpan / cropW, innerSpan / cropH);
  const dstW = Math.max(1, Math.round(cropW * scale));
  const dstH = Math.max(1, Math.round(cropH * scale));
  const offX = Math.floor((size - dstW) * 0.5);
  const offY = Math.floor((size - dstH) * 0.5);

  const out = new Uint8Array(size * size * 4);
  for (let p = 0; p < out.length; p += 4) {
    out[p] = bg[0];
    out[p + 1] = bg[1];
    out[p + 2] = bg[2];
    out[p + 3] = bg[3];
  }

  // Bilinear resample foreground crop onto neutral studio square
  for (let dy = 0; dy < dstH; dy++) {
    const sy = minY + ((dy + 0.5) / dstH) * cropH - 0.5;
    const y0 = Math.max(minY, Math.min(maxY, Math.floor(sy)));
    const y1 = Math.max(minY, Math.min(maxY, y0 + 1));
    const ty = Math.max(0, Math.min(1, sy - y0));
    for (let dx = 0; dx < dstW; dx++) {
      const sx = minX + ((dx + 0.5) / dstW) * cropW - 0.5;
      const x0 = Math.max(minX, Math.min(maxX, Math.floor(sx)));
      const x1 = Math.max(minX, Math.min(maxX, x0 + 1));
      const tx = Math.max(0, Math.min(1, sx - x0));

      const i00 = (y0 * width + x0) * 4;
      const i10 = (y0 * width + x1) * 4;
      const i01 = (y1 * width + x0) * 4;
      const i11 = (y1 * width + x1) * 4;

      const sampleC = (c: number) =>
        ((rgba[i00 + c] ?? 0) * (1 - tx) + (rgba[i10 + c] ?? 0) * tx) * (1 - ty) +
        ((rgba[i01 + c] ?? 0) * (1 - tx) + (rgba[i11 + c] ?? 0) * tx) * ty;

      const sr = sampleC(0);
      const sg = sampleC(1);
      const sb = sampleC(2);
      const sa = Math.max(0, Math.min(255, sampleC(3))) / 255;

      const dstIdx = ((offY + dy) * size + (offX + dx)) * 4;
      out[dstIdx] = Math.round(sr * sa + bg[0] * (1 - sa));
      out[dstIdx + 1] = Math.round(sg * sa + bg[1] * (1 - sa));
      out[dstIdx + 2] = Math.round(sb * sa + bg[2] * (1 - sa));
      out[dstIdx + 3] = Math.round(255 * (sa + (bg[3] / 255) * (1 - sa)));
    }
  }

  return {
    width: size,
    height: size,
    rgba: out,
    pngBytes: encodePngRgba(size, size, out),
    subjectBounds: { minX, minY, maxX, maxY },
    palette: extractReferenceImagePalette(rgba, width, height),
  };
}

// ============================================================================
// 3. Binary `.glb` Inspector & Cozy-Chibi Normalizer (`inspectGlbBytes3D`, `normalizeGlbBytes3D`)
// ============================================================================

export interface GlbInspectionReport3D {
  readonly byteLength: number;
  readonly generator: string;
  readonly meshCount: number;
  readonly vertexCount: number;
  readonly triangleCount: number;
  readonly materialCount: number;
  readonly skinCount: number;
  readonly jointNames: readonly string[];
  readonly animationNames: readonly string[];
  readonly isRiggedHumanoid: boolean;
  readonly isRiggedQuadruped: boolean;
  readonly boundsMin: readonly [number, number, number];
  readonly boundsMax: readonly [number, number, number];
  readonly size: readonly [number, number, number];
}

export interface NormalizeGlbOptions3D {
  /** Desired world height in meters (`default = 1.35` for chibi villagers). */
  readonly targetHeightMeters?: number;
  /** Align lowest vertex `minY` to `groundY` (`default = true`, `groundY = 0`). */
  readonly groundToZeroY?: boolean;
  readonly groundY?: number;
  /** Center horizontal `X/Z` midpoint at `(0, 0)` (`default = true`). */
  readonly centerXZ?: boolean;
  /** Clamp PBR `roughnessFactor` & `metallicFactor` to a stylized preset (`default = 'cozy-island-chibi'`). */
  readonly stylePreset?: Stylized3DPresetId | null;
}

function encodeUtf8Bytes(str: string): Uint8Array {
  const g = globalThis as Record<string, any>;
  if (typeof g.TextEncoder === 'function') {
    return new g.TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) {
      bytes.push(c);
    } else if (c < 0x800) {
      bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else {
      bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

function decodeUtf8Bytes(bytes: Uint8Array): string {
  const g = globalThis as Record<string, any>;
  if (typeof g.TextDecoder === 'function') {
    return new g.TextDecoder().decode(bytes);
  }
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]!);
  return out;
}

function decodeGlbChunks(glb: Uint8Array): { json: Record<string, any>; bin: Uint8Array } {
  if (glb.byteLength < 20) {
    throw new Error('Invalid .glb: buffer shorter than 20-byte header.');
  }
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546c67) {
    throw new Error(`Invalid .glb magic 0x${magic.toString(16)} (expected 0x46546c67 "glTF").`);
  }
  let offset = 12;
  let json: Record<string, any> | null = null;
  let bin: Uint8Array = new Uint8Array(0);
  while (offset + 8 <= glb.byteLength) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    const chunkBytes = glb.subarray(offset + 8, offset + 8 + chunkLen);
    if (chunkType === 0x4e4f534a) {
      json = JSON.parse(decodeUtf8Bytes(chunkBytes));
    } else if (chunkType === 0x004e4942) {
      bin = new Uint8Array(chunkBytes);
    }
    offset += 8 + chunkLen;
  }
  if (!json) throw new Error('Invalid .glb: missing JSON chunk.');
  return { json, bin };
}

function encodeGlbChunks(json: Record<string, any>, bin: Uint8Array): Uint8Array {
  const jsonRaw = encodeUtf8Bytes(JSON.stringify(json));
  const jsonPad = (4 - (jsonRaw.byteLength & 3)) & 3;
  const jsonChunkLen = jsonRaw.byteLength + jsonPad;

  const binPad = (4 - (bin.byteLength & 3)) & 3;
  const binChunkLen = bin.byteLength + binPad;
  const hasBin = bin.byteLength > 0;

  const totalLen = 12 + 8 + jsonChunkLen + (hasBin ? 8 + binChunkLen : 0);
  const out = new Uint8Array(totalLen);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);

  dv.setUint32(12, jsonChunkLen, true);
  dv.setUint32(16, 0x4e4f534a, true);
  out.set(jsonRaw, 20);
  for (let i = 0; i < jsonPad; i++) out[20 + jsonRaw.byteLength + i] = 0x20;

  if (hasBin) {
    const bOff = 20 + jsonChunkLen;
    dv.setUint32(bOff, binChunkLen, true);
    dv.setUint32(bOff + 4, 0x004e4942, true);
    out.set(bin, bOff + 8);
  }
  return out;
}

function measureGlbJsonBounds(json: Record<string, any>, bin: Uint8Array): {
  min: [number, number, number];
  max: [number, number, number];
  vertexCount: number;
  triangleCount: number;
} {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let vertexCount = 0;
  let triangleCount = 0;

  const accessors: any[] = json.accessors ?? [];
  const bufferViews: any[] = json.bufferViews ?? [];
  const meshes: any[] = json.meshes ?? [];
  const nodes: any[] = json.nodes ?? [];

  // Account for root node scale/translation if previously normalized
  let rootScale = 1;
  let rootTx = 0, rootTy = 0, rootTz = 0;
  const sceneIdx = json.scene ?? 0;
  const sceneNodes: number[] = json.scenes?.[sceneIdx]?.nodes ?? [];
  if (sceneNodes.length === 1) {
    const rn = nodes[sceneNodes[0]!];
    if (rn) {
      if (Array.isArray(rn.scale) && typeof rn.scale[1] === 'number') rootScale = rn.scale[1];
      if (Array.isArray(rn.translation)) {
        rootTx = Number(rn.translation[0]) || 0;
        rootTy = Number(rn.translation[1]) || 0;
        rootTz = Number(rn.translation[2]) || 0;
      }
    }
  }

  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  for (const m of meshes) {
    for (const prim of m.primitives ?? []) {
      const posAccIdx = prim.attributes?.POSITION;
      if (typeof posAccIdx !== 'number') continue;
      const acc = accessors[posAccIdx];
      if (!acc) continue;
      const count = Number(acc.count) || 0;
      vertexCount += count;

      if (typeof prim.indices === 'number' && accessors[prim.indices]) {
        triangleCount += Math.floor((Number(accessors[prim.indices].count) || 0) / 3);
      } else {
        triangleCount += Math.floor(count / 3);
      }

      if (acc.componentType === 5126 && typeof acc.bufferView === 'number' && bufferViews[acc.bufferView]) {
        const bv = bufferViews[acc.bufferView];
        const stride = Number(bv.byteStride) || 12;
        const baseOff = (Number(bv.byteOffset) || 0) + (Number(acc.byteOffset) || 0);
        for (let i = 0; i < count; i++) {
          const o = baseOff + i * stride;
          if (o + 12 > bin.byteLength) break;
          const x = dv.getFloat32(o, true) * rootScale + rootTx;
          const y = dv.getFloat32(o + 4, true) * rootScale + rootTy;
          const z = dv.getFloat32(o + 8, true) * rootScale + rootTz;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (z < minZ) minZ = z;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          if (z > maxZ) maxZ = z;
        }
      } else if (Array.isArray(acc.min) && Array.isArray(acc.max)) {
        const ax0 = Number(acc.min[0]) * rootScale + rootTx;
        const ay0 = Number(acc.min[1]) * rootScale + rootTy;
        const az0 = Number(acc.min[2]) * rootScale + rootTz;
        const ax1 = Number(acc.max[0]) * rootScale + rootTx;
        const ay1 = Number(acc.max[1]) * rootScale + rootTy;
        const az1 = Number(acc.max[2]) * rootScale + rootTz;
        if (ax0 < minX) minX = ax0;
        if (ay0 < minY) minY = ay0;
        if (az0 < minZ) minZ = az0;
        if (ax1 > maxX) maxX = ax1;
        if (ay1 > maxY) maxY = ay1;
        if (az1 > maxZ) maxZ = az1;
      }
    }
  }

  if (!Number.isFinite(minX)) {
    minX = minY = minZ = 0;
    maxX = maxY = maxZ = 0;
  }
  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    vertexCount,
    triangleCount,
  };
}

/** Audit a binary `.glb` asset's geometry bounds, triangle budget, rig joint names, and embedded animation clips. */
export function inspectGlbBytes3D(glb: Uint8Array): GlbInspectionReport3D {
  const { json, bin } = decodeGlbChunks(glb);
  const b = measureGlbJsonBounds(json, bin);
  const nodes: any[] = json.nodes ?? [];
  const skins: any[] = json.skins ?? [];
  const jointSet = new Set<string>();
  for (const sk of skins) {
    for (const jIdx of sk.joints ?? []) {
      const jName = nodes[jIdx]?.name;
      if (typeof jName === 'string' && jName) jointSet.add(jName);
    }
  }
  const jointNames = Array.from(jointSet);
  const joinedLower = jointNames.join(' ').toLowerCase();
  const hasHip = /(hips|pelvis)/.test(joinedLower);
  const isRiggedQuadruped = hasHip && /(tail|paw|fl_|fr_|bl_|br_|front.*leg|hind.*leg)/.test(joinedLower);
  const isRiggedHumanoid = hasHip && !isRiggedQuadruped && /(arm|hand|foot|thigh|upleg|upperleg)/.test(joinedLower);

  const animationNames: string[] = (json.animations ?? []).map((a: any, idx: number) =>
    typeof a?.name === 'string' && a.name ? a.name : `clip_${idx}`,
  );

  return {
    byteLength: glb.byteLength,
    generator: String(json.asset?.generator ?? 'unknown'),
    meshCount: (json.meshes ?? []).length,
    vertexCount: b.vertexCount,
    triangleCount: b.triangleCount,
    materialCount: (json.materials ?? []).length,
    skinCount: skins.length,
    jointNames,
    animationNames,
    isRiggedHumanoid,
    isRiggedQuadruped,
    boundsMin: b.min,
    boundsMax: b.max,
    size: [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]],
  };
}

/**
 * Normalize a binary `.glb` in-place (`0` external dependencies):
 * - Wraps scene root nodes in a clean normalization root node that scales height to `targetHeightMeters`,
 *   centers `[X, Z]` at `(0, 0)`, and plants `minY = groundY` (`0`) without breaking skin `inverseBindMatrices`!
 * - Calibrates `materials[]` roughness, metalness, and `KHR_materials_specular` to match `stylePreset` (`'cozy-island-chibi'`).
 */
export function normalizeGlbBytes3D(
  glb: Uint8Array,
  options: NormalizeGlbOptions3D = {},
): { readonly glb: Uint8Array; readonly report: GlbInspectionReport3D } {
  const { json, bin } = decodeGlbChunks(glb);
  const preset = options.stylePreset === null ? null : STYLE_PRESETS_3D[options.stylePreset ?? 'cozy-island-chibi'];
  const targetH = options.targetHeightMeters ?? preset?.targetHeightMeters ?? 1.35;
  const centerXZ = options.centerXZ !== false;
  const groundToZero = options.groundToZeroY !== false;
  const groundY = options.groundY ?? 0;

  const measured = measureGlbJsonBounds(json, bin);
  const rawH = measured.max[1] - measured.min[1];
  const s = targetH > 1e-4 && rawH > 1e-5 ? targetH / rawH : 1.0;

  const cx = (measured.min[0] + measured.max[0]) * 0.5 * s;
  const cz = (measured.min[2] + measured.max[2]) * 0.5 * s;
  const minYScaled = measured.min[1] * s;

  const tx = centerXZ ? -cx : 0;
  const ty = groundToZero ? groundY - minYScaled : 0;
  const tz = centerXZ ? -cz : 0;

  if (Math.abs(s - 1) > 1e-4 || Math.abs(tx) > 1e-4 || Math.abs(ty) > 1e-4 || Math.abs(tz) > 1e-4) {
    json.nodes = json.nodes ?? [];
    const sceneIdx = json.scene ?? 0;
    const sceneObj = json.scenes?.[sceneIdx];
    if (sceneObj && Array.isArray(sceneObj.nodes) && sceneObj.nodes.length > 0) {
      // If already wrapped in `NormalizedRoot`, compose onto it; otherwise wrap cleanly so skin IBM matrices stay valid!
      const firstNode = sceneObj.nodes.length === 1 ? json.nodes[sceneObj.nodes[0]] : null;
      if (firstNode && firstNode.name === 'NormalizedCharacterRoot') {
        const prevS = Array.isArray(firstNode.scale) ? Number(firstNode.scale[1]) || 1 : 1;
        const prevT = Array.isArray(firstNode.translation) ? firstNode.translation : [0, 0, 0];
        const nextS = prevS * s;
        firstNode.scale = [nextS, nextS, nextS];
        firstNode.translation = [prevT[0] * s + tx, prevT[1] * s + ty, prevT[2] * s + tz];
      } else {
        const wrapperIdx = json.nodes.length;
        json.nodes.push({
          name: 'NormalizedCharacterRoot',
          children: sceneObj.nodes.slice(),
          scale: [s, s, s],
          translation: [tx, ty, tz],
        });
        sceneObj.nodes = [wrapperIdx];
      }
    }
  }

  // Calibrate stylized PBR materials (warm matte clay/cloth finish)
  if (preset && Array.isArray(json.materials)) {
    const extUsed = new Set<string>(Array.isArray(json.extensionsUsed) ? json.extensionsUsed : []);
    for (const mat of json.materials) {
      mat.pbrMetallicRoughness = mat.pbrMetallicRoughness ?? {};
      const pbr = mat.pbrMetallicRoughness;
      const curR = typeof pbr.roughnessFactor === 'number' ? pbr.roughnessFactor : 0.72;
      const curM = typeof pbr.metallicFactor === 'number' ? pbr.metallicFactor : 0.0;
      pbr.roughnessFactor = Math.max(preset.roughnessRange[0], Math.min(preset.roughnessRange[1], curR));
      pbr.metallicFactor = Math.min(preset.maxMetalness, Math.max(0, curM));
      mat.extensions = mat.extensions ?? {};
      if (!mat.extensions.KHR_materials_specular) {
        mat.extensions.KHR_materials_specular = { specularFactor: preset.specularFactor };
        extUsed.add('KHR_materials_specular');
      }
    }
    if (extUsed.size > 0) {
      json.extensionsUsed = Array.from(extUsed);
    }
  }

  const outGlb = encodeGlbChunks(json, bin);
  return {
    glb: outGlb,
    report: inspectGlbBytes3D(outGlb),
  };
}

// ============================================================================
// 4. Procedural Rigged Skinned `.glb` Generators (`createCozyChibiVillagerGlb`, `createStylizedQuadrupedGlb`)
// ============================================================================

export type CozyVillagerHeadwear3D = 'straw-hat' | 'beret' | 'leaf-sprout' | 'bob-hair' | 'cat-ears';

export interface CozyChibiVillagerOptions3D {
  readonly name?: string;
  readonly skinHex?: string;
  readonly hairHex?: string;
  readonly outfitHex?: string;
  readonly accentHex?: string;
  readonly shoeHex?: string;
  readonly blushHex?: string;
  readonly headwear?: CozyVillagerHeadwear3D;
  /** Optional palette extracted from a user photo (`extractReferenceImagePalette`) overriding default colors. */
  readonly palette?: ExtractedReferencePalette3D | null;
  readonly targetHeightMeters?: number;
}

export interface StylizedQuadrupedOptions3D {
  readonly name?: string;
  readonly coatHex?: string;
  readonly bellyHex?: string;
  readonly accentHex?: string;
  readonly targetHeightMeters?: number;
}

interface SkinnedVertexAccum {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  joints: number[];
  weights: number[];
  indices: number[];
}

function srgbByteToLinear(c255: number): number {
  const s = Math.max(0, Math.min(255, c255)) / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function hexToLinearRgb(hex: string): [number, number, number] {
  const [r, g, b] = parseHexRgb(hex);
  return [srgbByteToLinear(r), srgbByteToLinear(g), srgbByteToLinear(b)];
}

function appendSkinnedEllipsoid(
  acc: SkinnedVertexAccum,
  center: readonly [number, number, number],
  radii: readonly [number, number, number],
  colorLin: readonly [number, number, number],
  jointIdx: number,
  latSegs = 12,
  lonSegs = 16,
  secondaryJoint?: { readonly idx: number; readonly blendYMin: number; readonly blendYMax: number },
): void {
  const baseV = (acc.positions.length / 3) | 0;
  const [cx, cy, cz] = center;
  const [rx, ry, rz] = radii;

  for (let y = 0; y <= latSegs; y++) {
    const v = y / latSegs;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    for (let x = 0; x <= lonSegs; x++) {
      const u = x / lonSegs;
      const phi = u * Math.PI * 2;
      const ux = -Math.cos(phi) * sinT;
      const uy = cosT;
      const uz = Math.sin(phi) * sinT;

      const px = cx + ux * rx;
      const py = cy + uy * ry;
      const pz = cz + uz * rz;

      let nx = ux / Math.max(1e-4, rx);
      let ny = uy / Math.max(1e-4, ry);
      let nz = uz / Math.max(1e-4, rz);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;

      acc.positions.push(px, py, pz);
      acc.normals.push(nx, ny, nz);
      acc.uvs.push(u, v);
      acc.colors.push(colorLin[0], colorLin[1], colorLin[2], 1.0);

      if (secondaryJoint) {
        const t = Math.max(
          0,
          Math.min(1, (py - secondaryJoint.blendYMin) / Math.max(1e-4, secondaryJoint.blendYMax - secondaryJoint.blendYMin)),
        );
        acc.joints.push(jointIdx, secondaryJoint.idx, 0, 0);
        acc.weights.push(1 - t, t, 0, 0);
      } else {
        acc.joints.push(jointIdx, 0, 0, 0);
        acc.weights.push(1, 0, 0, 0);
      }
    }
  }

  const stride = lonSegs + 1;
  for (let y = 0; y < latSegs; y++) {
    for (let x = 0; x < lonSegs; x++) {
      const a = baseV + y * stride + x;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Outward CCW winding: (c - a) x (b - a) points along outward normal (+ux, +uy, +uz)
      acc.indices.push(a, c, b, b, c, d);
    }
  }
}

function appendSkinnedTaperedCapsuleY(
  acc: SkinnedVertexAccum,
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  r0: number,
  r1: number,
  colorLin: readonly [number, number, number],
  joint0: number,
  joint1 = joint0,
  rings = 8,
  sides = 12,
): void {
  const baseV = (acc.positions.length / 3) | 0;
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const ax = dx / len, ay = dy / len, az = dz / len;
  // Orthonormal frame around `a`
  const refX = Math.abs(ay) > 0.9 ? 1 : 0;
  const refY = Math.abs(ay) > 0.9 ? 0 : 1;
  let tx = refY * az, ty = -refX * az, tz = refX * ay - refY * ax;
  const tl = Math.hypot(tx, ty, tz) || 1;
  tx /= tl; ty /= tl; tz /= tl;
  const bx = ay * tz - az * ty;
  const by = az * tx - ax * tz;
  const bz = ax * ty - ay * tx;

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    // Rounded end-caps via smooth hemispherical profile at v near 0 and 1
    let axialT = v;
    let radScale = 1.0;
    let capNormalA = 0;
    if (v === 0) {
      axialT = -0.18 * (r0 / len);
      radScale = 0.02;
      capNormalA = -1;
    } else if (v === 1) {
      axialT = 1 + 0.18 * (r1 / len);
      radScale = 0.02;
      capNormalA = 1;
    } else if (v < 0.18) {
      radScale = Math.sin((v / 0.18) * (Math.PI * 0.5));
      capNormalA = -Math.cos((v / 0.18) * (Math.PI * 0.5));
    } else if (v > 0.82) {
      radScale = Math.sin(((1 - v) / 0.18) * (Math.PI * 0.5));
      capNormalA = Math.cos(((1 - v) / 0.18) * (Math.PI * 0.5));
    }

    const rad = (r0 + (r1 - r0) * v) * radScale;
    const cx = p0[0] + dx * axialT;
    const cy = p0[1] + dy * axialT;
    const cz = p0[2] + dz * axialT;
    const w1 = joint1 !== joint0 ? Math.max(0, Math.min(1, (v - 0.35) / 0.3)) : 0;

    for (let s = 0; s <= sides; s++) {
      const u = s / sides;
      const phi = u * Math.PI * 2;
      const cp = Math.cos(phi), sp = Math.sin(phi);
      const rx = tx * cp + bx * sp;
      const ry = ty * cp + by * sp;
      const rz = tz * cp + bz * sp;

      acc.positions.push(cx + rx * rad, cy + ry * rad, cz + rz * rad);
      let nx = rx * Math.sqrt(Math.max(0, 1 - capNormalA * capNormalA)) + ax * capNormalA;
      let ny = ry * Math.sqrt(Math.max(0, 1 - capNormalA * capNormalA)) + ay * capNormalA;
      let nz = rz * Math.sqrt(Math.max(0, 1 - capNormalA * capNormalA)) + az * capNormalA;
      const nl = Math.hypot(nx, ny, nz) || 1;
      acc.normals.push(nx / nl, ny / nl, nz / nl);
      acc.uvs.push(u, v);
      acc.colors.push(colorLin[0], colorLin[1], colorLin[2], 1.0);
      acc.joints.push(joint0, joint1, 0, 0);
      acc.weights.push(1 - w1, w1, 0, 0);
    }
  }

  const stride = sides + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = baseV + r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Outward CCW winding: (b - a) x (c - a) = b_vec x axis = +r_vec (outward radial normal)
      acc.indices.push(a, b, c, b, d, c);
    }
  }
}

function quatFromEulerXyz(rx: number, ry: number, rz: number): [number, number, number, number] {
  const cx = Math.cos(rx * 0.5), sx = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5), sy = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5), sz = Math.sin(rz * 0.5);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

interface JointSpec3D {
  readonly name: string;
  readonly parent: number; // -1 for root bone
  readonly worldBind: readonly [number, number, number];
}

interface AnimTrackSpec3D {
  readonly jointIndex: number;
  readonly path: 'rotation' | 'translation';
  readonly times: readonly number[];
  readonly values: readonly number[];
}

function compileSkinnedCharacterGlb(
  characterName: string,
  joints: readonly JointSpec3D[],
  acc: SkinnedVertexAccum,
  clips: ReadonlyArray<{ readonly name: string; readonly tracks: readonly AnimTrackSpec3D[] }>,
  roughness = 0.74,
): Uint8Array {
  const vCount = (acc.positions.length / 3) | 0;
  const idxCount = acc.indices.length;

  const chunks: Uint8Array[] = [];
  const bufferViews: any[] = [];
  const accessors: any[] = [];
  let byteLen = 0;

  const pushTyped = (arr: ArrayBufferView, componentType: number, count: number, type: string, target?: number, minMax?: { min: number[]; max: number[] }): number => {
    const raw = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (raw.byteLength & 3)) & 3;
    const bvIdx = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset: byteLen,
      byteLength: raw.byteLength,
      ...(target ? { target } : {}),
    });
    chunks.push(raw);
    if (pad > 0) chunks.push(new Uint8Array(pad));
    byteLen += raw.byteLength + pad;

    const accIdx = accessors.length;
    accessors.push({
      bufferView: bvIdx,
      componentType,
      count,
      type,
      ...(minMax ? { min: minMax.min, max: minMax.max } : {}),
    });
    return accIdx;
  };

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < vCount; i++) {
    const x = acc.positions[i * 3]!, y = acc.positions[i * 3 + 1]!, z = acc.positions[i * 3 + 2]!;
    if (x < minX) minX = x; if (y < minY) minY = y; if (z < minZ) minZ = z;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y; if (z > maxZ) maxZ = z;
  }

  // Bake discrete linear vertex colors into an embedded 4x4-padded sRGB PNG palette `baseColorTexture` + cell-center `TEXCOORD_0`
  // so generated `.glb` characters render crisp, zero-bleed matte swatches in Blender, Three.js, QuickLook, and `@holtjs/stage`!
  const swatchMap = new Map<number, number>();
  const swatchSrgb: number[] = [];
  const vertSwatch = new Uint16Array(vCount);
  for (let i = 0; i < vCount; i++) {
    const lr = Math.max(0, Math.min(1, acc.colors[i * 4] ?? 1));
    const lg = Math.max(0, Math.min(1, acc.colors[i * 4 + 1] ?? 1));
    const lb = Math.max(0, Math.min(1, acc.colors[i * 4 + 2] ?? 1));
    const r8 = Math.max(0, Math.min(255, Math.round(Math.pow(lr, 1 / 2.2) * 255)));
    const g8 = Math.max(0, Math.min(255, Math.round(Math.pow(lg, 1 / 2.2) * 255)));
    const b8 = Math.max(0, Math.min(255, Math.round(Math.pow(lb, 1 / 2.2) * 255)));
    const key = ((r8 << 16) | (g8 << 8) | b8) >>> 0;
    let sIdx = swatchMap.get(key);
    if (sIdx === undefined) {
      sIdx = swatchMap.size;
      swatchMap.set(key, sIdx);
      swatchSrgb.push(r8, g8, b8);
    }
    vertSwatch[i] = sIdx;
  }
  const palCols = Math.max(2, Math.ceil(Math.sqrt(Math.max(1, swatchMap.size))));
  const palRows = Math.max(2, Math.ceil(Math.max(1, swatchMap.size) / palCols));
  const palCell = 4;
  const palW = palCols * palCell;
  const palH = palRows * palCell;
  const palRgba = new Uint8Array(palW * palH * 4);
  palRgba.fill(255);
  for (let s = 0; s < swatchMap.size; s++) {
    const gx = s % palCols;
    const gy = (s / palCols) | 0;
    const r8 = swatchSrgb[s * 3]!;
    const g8 = swatchSrgb[s * 3 + 1]!;
    const b8 = swatchSrgb[s * 3 + 2]!;
    for (let dy = 0; dy < palCell; dy++) {
      for (let dx = 0; dx < palCell; dx++) {
        const dst = ((gy * palCell + dy) * palW + (gx * palCell + dx)) * 4;
        palRgba[dst] = r8;
        palRgba[dst + 1] = g8;
        palRgba[dst + 2] = b8;
        palRgba[dst + 3] = 255;
      }
    }
  }
  const paletteUvs = new Float32Array(vCount * 2);
  for (let i = 0; i < vCount; i++) {
    const s = vertSwatch[i]!;
    const gx = s % palCols;
    const gy = (s / palCols) | 0;
    paletteUvs[i * 2] = (gx * palCell + 2.0) / palW;
    paletteUvs[i * 2 + 1] = (gy * palCell + 2.0) / palH;
  }
  const palPng = encodePngRgba(palW, palH, palRgba);
  const palPad = (4 - (palPng.byteLength & 3)) & 3;
  const palBvIdx = bufferViews.length;
  bufferViews.push({
    buffer: 0,
    byteOffset: byteLen,
    byteLength: palPng.byteLength,
  });
  chunks.push(palPng);
  if (palPad > 0) chunks.push(new Uint8Array(palPad));
  byteLen += palPng.byteLength + palPad;

  const posAcc = pushTyped(new Float32Array(acc.positions), 5126, vCount, 'VEC3', 34962, {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  });
  const normAcc = pushTyped(new Float32Array(acc.normals), 5126, vCount, 'VEC3', 34962);
  const uvAcc = pushTyped(paletteUvs, 5126, vCount, 'VEC2', 34962);
  const jntAcc = pushTyped(new Uint16Array(acc.joints), 5123, vCount, 'VEC4', 34962);
  const wgtAcc = pushTyped(new Float32Array(acc.weights), 5126, vCount, 'VEC4', 34962);
  const idxAcc = pushTyped(new Uint32Array(acc.indices), 5125, idxCount, 'SCALAR', 34963);

  // Build inverseBindMatrices (`T(-worldBind)`) and node hierarchy (`node 0 = CharacterRoot`, `node 1 = SkinnedMesh`, `nodes 2..2+J-1 = joints`)
  const ibm = new Float32Array(joints.length * 16);
  const nodes: any[] = [
    { name: characterName, children: [1, 2] },
    { name: `${characterName}_Mesh`, mesh: 0, skin: 0 },
  ];
  const jointNodeIndices: number[] = [];

  for (let j = 0; j < joints.length; j++) {
    const js = joints[j]!;
    const mOff = j * 16;
    ibm[mOff] = 1; ibm[mOff + 5] = 1; ibm[mOff + 10] = 1; ibm[mOff + 15] = 1;
    ibm[mOff + 12] = -js.worldBind[0];
    ibm[mOff + 13] = -js.worldBind[1];
    ibm[mOff + 14] = -js.worldBind[2];

    const parentWorld = js.parent >= 0 ? joints[js.parent]!.worldBind : [0, 0, 0];
    const lx = js.worldBind[0] - parentWorld[0];
    const ly = js.worldBind[1] - parentWorld[1];
    const lz = js.worldBind[2] - parentWorld[2];

    const nodeIdx = nodes.length;
    jointNodeIndices.push(nodeIdx);
    nodes.push({
      name: js.name,
      translation: [lx, ly, lz],
      rotation: [0, 0, 0, 1],
    });
  }
  for (let j = 0; j < joints.length; j++) {
    const p = joints[j]!.parent;
    if (p >= 0) {
      const pNode = nodes[jointNodeIndices[p]!];
      pNode.children = pNode.children ?? [];
      pNode.children.push(jointNodeIndices[j]!);
    }
  }

  const ibmAcc = pushTyped(ibm, 5126, joints.length, 'MAT4');

  const animations: any[] = [];
  for (const clip of clips) {
    const samplers: any[] = [];
    const channels: any[] = [];
    for (const tr of clip.tracks) {
      const tAcc = pushTyped(
        new Float32Array(tr.times),
        5126,
        tr.times.length,
        'SCALAR',
        undefined,
        { min: [tr.times[0] ?? 0], max: [tr.times[tr.times.length - 1] ?? 0] },
      );
      const vAcc = pushTyped(
        new Float32Array(tr.values),
        5126,
        tr.times.length,
        tr.path === 'rotation' ? 'VEC4' : 'VEC3',
      );
      const sampIdx = samplers.length;
      samplers.push({ input: tAcc, output: vAcc, interpolation: 'LINEAR' });
      channels.push({
        sampler: sampIdx,
        target: { node: jointNodeIndices[tr.jointIndex]!, path: tr.path },
      });
    }
    if (channels.length > 0) {
      animations.push({ name: clip.name, samplers, channels });
    }
  }

  const bin = new Uint8Array(byteLen);
  let off = 0;
  for (const c of chunks) {
    bin.set(c, off);
    off += c.byteLength;
  }

  const gltfJson: Record<string, any> = {
    asset: { version: '2.0', generator: '@holtjs/craft/ai3d' },
    extensionsUsed: ['KHR_materials_specular'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    skins: [
      {
        name: `${characterName}_Armature`,
        inverseBindMatrices: ibmAcc,
        skeleton: jointNodeIndices[0],
        joints: jointNodeIndices,
      },
    ],
    meshes: [
      {
        name: `${characterName}_Geo`,
        primitives: [
          {
            attributes: {
              POSITION: posAcc,
              NORMAL: normAcc,
              TEXCOORD_0: uvAcc,
              JOINTS_0: jntAcc,
              WEIGHTS_0: wgtAcc,
            },
            indices: idxAcc,
            material: 0,
          },
        ],
      },
    ],
    images: [{ bufferView: palBvIdx, mimeType: 'image/png' }],
    samplers: [{ magFilter: 9728, minFilter: 9728, wrapS: 33071, wrapT: 33071 }],
    textures: [{ sampler: 0, source: 0 }],
    materials: [
      {
        name: `${characterName}_CozyClayMat`,
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: 0 },
          metallicFactor: 0.02,
          roughnessFactor: roughness,
        },
        extensions: {
          KHR_materials_specular: { specularFactor: 0.25 },
        },
      },
    ],
    accessors,
    bufferViews,
    buffers: [{ byteLength: byteLen }],
    ...(animations.length > 0 ? { animations } : {}),
  };

  return encodeGlbChunks(gltfJson, bin);
}

/**
 * Generate a ready-to-animate 15-bone skinned Animal-Crossing-style cozy chibi villager `.glb` (`2.1:1` head-to-body ratio,
 * oval button eyes, rosy cheeks, selectable hat/hair, A-pose limbs, and embedded `idle` / `walk` / `wave` / `talk` clips)!
 */
export function createCozyChibiVillagerGlb(options: CozyChibiVillagerOptions3D = {}): Uint8Array {
  const pal = options.palette;
  const skinCol = hexToLinearRgb(options.skinHex ?? pal?.skinHex ?? '#ffdfc4');
  const hairCol = hexToLinearRgb(options.hairHex ?? pal?.topHex ?? '#6d4c3d');
  const outfitCol = hexToLinearRgb(options.outfitHex ?? pal?.midHex ?? '#5bb5a2');
  const accentCol = hexToLinearRgb(options.accentHex ?? pal?.accentHex ?? '#f4a261');
  const shoeCol = hexToLinearRgb(options.shoeHex ?? pal?.lowerHex ?? '#4a5568');
  const blushCol = hexToLinearRgb(options.blushHex ?? '#ff8fa3');
  const eyeCol = hexToLinearRgb('#1f242d');
  const whiteCol = hexToLinearRgb('#ffffff');
  const strawCol = hexToLinearRgb('#f3c969');
  const leafCol = hexToLinearRgb('#52b788');
  const headwear = options.headwear ?? 'straw-hat';

  // 15-bone humanoid skeleton (`totalHeight ~ 1.35m`: shoes 0..0.10, legs 0.10..0.34, torso 0.34..0.68, big chibi head 0.68..1.28 + hat!)
  const joints: JointSpec3D[] = [
    { name: 'Hips', parent: -1, worldBind: [0, 0.35, 0] },           // 0
    { name: 'Spine', parent: 0, worldBind: [0, 0.46, 0] },           // 1
    { name: 'Chest', parent: 1, worldBind: [0, 0.58, 0] },           // 2
    { name: 'Neck', parent: 2, worldBind: [0, 0.69, 0] },            // 3
    { name: 'Head', parent: 3, worldBind: [0, 0.74, 0] },            // 4
    { name: 'LeftShoulder', parent: 2, worldBind: [-0.12, 0.63, 0] }, // 5
    { name: 'LeftUpperArm', parent: 5, worldBind: [-0.18, 0.62, 0] }, // 6
    { name: 'LeftLowerArm', parent: 6, worldBind: [-0.30, 0.51, 0] }, // 7
    { name: 'LeftHand', parent: 7, worldBind: [-0.40, 0.42, 0] },     // 8
    { name: 'RightShoulder', parent: 2, worldBind: [0.12, 0.63, 0] }, // 9
    { name: 'RightUpperArm', parent: 9, worldBind: [0.18, 0.62, 0] }, // 10
    { name: 'RightLowerArm', parent: 10, worldBind: [0.30, 0.51, 0] }, // 11
    { name: 'RightHand', parent: 11, worldBind: [0.40, 0.42, 0] },     // 12
    { name: 'LeftUpperLeg', parent: 0, worldBind: [-0.11, 0.32, 0] }, // 13
    { name: 'LeftLowerLeg', parent: 13, worldBind: [-0.11, 0.19, 0] }, // 14
    { name: 'LeftFoot', parent: 14, worldBind: [-0.11, 0.07, 0.02] }, // 15
    { name: 'RightUpperLeg', parent: 0, worldBind: [0.11, 0.32, 0] }, // 16
    { name: 'RightLowerLeg', parent: 16, worldBind: [0.11, 0.19, 0] }, // 17
    { name: 'RightFoot', parent: 17, worldBind: [0.11, 0.07, 0.02] }, // 18
  ];

  const acc: SkinnedVertexAccum = {
    positions: [], normals: [], uvs: [], colors: [], joints: [], weights: [], indices: [],
  };

  // Rounded cozy tunic / overalls torso + collar + buttons
  appendSkinnedEllipsoid(acc, [0, 0.49, 0], [0.22, 0.21, 0.18], outfitCol, 1, 12, 18, {
    idx: 2, blendYMin: 0.44, blendYMax: 0.64,
  });
  appendSkinnedEllipsoid(acc, [0, 0.66, 0.02], [0.14, 0.045, 0.13], accentCol, 2, 8, 14);
  appendSkinnedEllipsoid(acc, [0, 0.53, 0.175], [0.028, 0.028, 0.018], accentCol, 2, 6, 10);
  appendSkinnedEllipsoid(acc, [0, 0.44, 0.18], [0.028, 0.028, 0.018], accentCol, 1, 6, 10);

  // Stubby chibi legs & rounded cozy shoes
  appendSkinnedTaperedCapsuleY(acc, [-0.11, 0.33, 0], [-0.11, 0.09, 0], 0.075, 0.062, skinCol, 13, 14, 8, 12);
  appendSkinnedTaperedCapsuleY(acc, [0.11, 0.33, 0], [0.11, 0.09, 0], 0.075, 0.062, skinCol, 16, 17, 8, 12);
  appendSkinnedEllipsoid(acc, [-0.11, 0.062, 0.035], [0.082, 0.062, 0.115], shoeCol, 15, 8, 14);
  appendSkinnedEllipsoid(acc, [0.11, 0.062, 0.035], [0.082, 0.062, 0.115], shoeCol, 18, 8, 14);

  // Clean 35-deg A-pose rounded arms & mitten hands
  appendSkinnedTaperedCapsuleY(acc, [-0.17, 0.62, 0], [-0.30, 0.51, 0], 0.066, 0.056, outfitCol, 6, 7, 7, 12);
  appendSkinnedTaperedCapsuleY(acc, [-0.30, 0.51, 0], [-0.39, 0.43, 0], 0.054, 0.048, skinCol, 7, 8, 6, 12);
  appendSkinnedEllipsoid(acc, [-0.41, 0.41, 0.01], [0.056, 0.054, 0.052], skinCol, 8, 8, 12);

  appendSkinnedTaperedCapsuleY(acc, [0.17, 0.62, 0], [0.30, 0.51, 0], 0.066, 0.056, outfitCol, 10, 11, 7, 12);
  appendSkinnedTaperedCapsuleY(acc, [0.30, 0.51, 0], [0.39, 0.43, 0], 0.054, 0.048, skinCol, 11, 12, 6, 12);
  appendSkinnedEllipsoid(acc, [0.41, 0.41, 0.01], [0.056, 0.054, 0.052], skinCol, 12, 8, 12);

  // Iconic 2.1:1 Cozy Chibi Rounded Head + Ears + Nose + Oval Button Eyes + Catchlights + Rosy Cheeks
  appendSkinnedEllipsoid(acc, [0, 0.97, 0.01], [0.30, 0.27, 0.28], skinCol, 4, 16, 22);
  appendSkinnedEllipsoid(acc, [-0.295, 0.95, 0.0], [0.055, 0.065, 0.045], skinCol, 4, 8, 10);
  appendSkinnedEllipsoid(acc, [0.295, 0.95, 0.0], [0.055, 0.065, 0.045], skinCol, 4, 8, 10);
  // Cute warm button nose
  appendSkinnedEllipsoid(acc, [0, 0.93, 0.288], [0.036, 0.028, 0.032], blushCol, 4, 7, 10);
  // Rosy cheeks
  appendSkinnedEllipsoid(acc, [-0.165, 0.895, 0.242], [0.054, 0.034, 0.022], blushCol, 4, 7, 10);
  appendSkinnedEllipsoid(acc, [0.165, 0.895, 0.242], [0.054, 0.034, 0.022], blushCol, 4, 7, 10);
  // Glossy oval eyes + sparkle catchlight
  appendSkinnedEllipsoid(acc, [-0.108, 0.955, 0.266], [0.034, 0.048, 0.024], eyeCol, 4, 8, 12);
  appendSkinnedEllipsoid(acc, [0.108, 0.955, 0.266], [0.034, 0.048, 0.024], eyeCol, 4, 8, 12);
  appendSkinnedEllipsoid(acc, [-0.096, 0.974, 0.285], [0.013, 0.015, 0.012], whiteCol, 4, 6, 8);
  appendSkinnedEllipsoid(acc, [0.120, 0.974, 0.285], [0.013, 0.015, 0.012], whiteCol, 4, 6, 8);

  // Hair bangs & back hair cap
  appendSkinnedEllipsoid(acc, [0, 1.03, -0.02], [0.312, 0.245, 0.288], hairCol, 4, 12, 18);
  appendSkinnedEllipsoid(acc, [-0.11, 1.12, 0.21], [0.11, 0.065, 0.08], hairCol, 4, 8, 12);
  appendSkinnedEllipsoid(acc, [0.09, 1.13, 0.21], [0.12, 0.065, 0.08], hairCol, 4, 8, 12);

  // Selectable Headwear
  if (headwear === 'straw-hat') {
    appendSkinnedEllipsoid(acc, [0, 1.17, 0.0], [0.43, 0.036, 0.42], strawCol, 4, 8, 20);
    appendSkinnedEllipsoid(acc, [0, 1.24, 0.0], [0.245, 0.105, 0.24], strawCol, 4, 10, 18);
    appendSkinnedEllipsoid(acc, [0, 1.195, 0.0], [0.255, 0.028, 0.25], accentCol, 4, 8, 18);
  } else if (headwear === 'beret') {
    appendSkinnedEllipsoid(acc, [0.04, 1.21, 0.01], [0.27, 0.095, 0.26], accentCol, 4, 10, 18);
    appendSkinnedEllipsoid(acc, [0.04, 1.305, 0.01], [0.025, 0.035, 0.025], accentCol, 4, 6, 8);
  } else if (headwear === 'leaf-sprout') {
    appendSkinnedTaperedCapsuleY(acc, [0, 1.22, 0], [0.02, 1.33, 0], 0.018, 0.014, leafCol, 4, 4, 5, 8);
    appendSkinnedEllipsoid(acc, [0.09, 1.34, 0.02], [0.085, 0.024, 0.048], leafCol, 4, 7, 12);
    appendSkinnedEllipsoid(acc, [-0.06, 1.32, -0.01], [0.072, 0.022, 0.042], leafCol, 4, 7, 12);
  } else if (headwear === 'cat-ears') {
    appendSkinnedTaperedCapsuleY(acc, [-0.18, 1.16, 0.02], [-0.23, 1.33, 0.02], 0.085, 0.018, hairCol, 4, 4, 5, 10);
    appendSkinnedTaperedCapsuleY(acc, [0.18, 1.16, 0.02], [0.23, 1.33, 0.02], 0.085, 0.018, hairCol, 4, 4, 5, 10);
  }

  // Embedded keyframe clips (`idle`, `walk`, `wave`, `talk`)
  const q0 = [0, 0, 0, 1];
  const idleClip = {
    name: 'idle',
    tracks: [
      {
        jointIndex: 0,
        path: 'translation' as const,
        times: [0, 0.9, 1.8],
        values: [0, 0.35, 0, 0, 0.362, 0, 0, 0.35, 0],
      },
      {
        jointIndex: 4,
        path: 'rotation' as const,
        times: [0, 0.9, 1.8],
        values: [...q0, ...quatFromEulerXyz(0.04, 0.06, 0.03), ...q0],
      },
    ],
  };

  const walkClip = {
    name: 'walk',
    tracks: [
      {
        jointIndex: 0,
        path: 'translation' as const,
        times: [0, 0.25, 0.5, 0.75, 1.0],
        values: [0, 0.35, 0, 0, 0.375, 0, 0, 0.35, 0, 0, 0.375, 0, 0, 0.35, 0],
      },
      {
        jointIndex: 13,
        path: 'rotation' as const,
        times: [0, 0.25, 0.5, 0.75, 1.0],
        values: [...q0, ...quatFromEulerXyz(-0.52, 0, 0), ...q0, ...quatFromEulerXyz(0.52, 0, 0), ...q0],
      },
      {
        jointIndex: 16,
        path: 'rotation' as const,
        times: [0, 0.25, 0.5, 0.75, 1.0],
        values: [...q0, ...quatFromEulerXyz(0.52, 0, 0), ...q0, ...quatFromEulerXyz(-0.52, 0, 0), ...q0],
      },
      {
        jointIndex: 6,
        path: 'rotation' as const,
        times: [0, 0.25, 0.5, 0.75, 1.0],
        values: [...q0, ...quatFromEulerXyz(0.42, 0, 0), ...q0, ...quatFromEulerXyz(-0.42, 0, 0), ...q0],
      },
      {
        jointIndex: 10,
        path: 'rotation' as const,
        times: [0, 0.25, 0.5, 0.75, 1.0],
        values: [...q0, ...quatFromEulerXyz(-0.42, 0, 0), ...q0, ...quatFromEulerXyz(0.42, 0, 0), ...q0],
      },
    ],
  };

  const waveClip = {
    name: 'wave',
    tracks: [
      {
        jointIndex: 10,
        path: 'rotation' as const,
        times: [0, 0.25, 0.5, 0.75, 1.0],
        values: [
          ...quatFromEulerXyz(0, 0, 1.25),
          ...quatFromEulerXyz(0, 0.2, 1.52),
          ...quatFromEulerXyz(0, -0.2, 1.18),
          ...quatFromEulerXyz(0, 0.2, 1.52),
          ...quatFromEulerXyz(0, 0, 1.25),
        ],
      },
      {
        jointIndex: 4,
        path: 'rotation' as const,
        times: [0, 0.5, 1.0],
        values: [...quatFromEulerXyz(0, 0, -0.08), ...quatFromEulerXyz(0, 0, 0.1), ...quatFromEulerXyz(0, 0, -0.08)],
      },
    ],
  };

  const talkClip = {
    name: 'talk',
    tracks: [
      {
        jointIndex: 4,
        path: 'rotation' as const,
        times: [0, 0.22, 0.45, 0.68, 0.9],
        values: [
          ...q0,
          ...quatFromEulerXyz(0.09, 0.05, 0.04),
          ...quatFromEulerXyz(-0.04, -0.05, -0.03),
          ...quatFromEulerXyz(0.08, 0.02, 0.02),
          ...q0,
        ],
      },
      {
        jointIndex: 6,
        path: 'rotation' as const,
        times: [0, 0.45, 0.9],
        values: [...q0, ...quatFromEulerXyz(-0.32, 0.18, -0.22), ...q0],
      },
      {
        jointIndex: 10,
        path: 'rotation' as const,
        times: [0, 0.45, 0.9],
        values: [...q0, ...quatFromEulerXyz(-0.32, -0.18, 0.22), ...q0],
      },
    ],
  };

  const rawGlb = compileSkinnedCharacterGlb(
    options.name ?? 'CozyVillager',
    joints,
    acc,
    [idleClip, walkClip, waveClip, talkClip],
    0.74,
  );
  return normalizeGlbBytes3D(rawGlb, {
    targetHeightMeters: options.targetHeightMeters ?? 1.35,
    stylePreset: 'cozy-island-chibi',
  }).glb;
}

/** Generate a 14-bone skinned stylized quadruped companion `.glb` (wolf / dog / fox) with `idle` & `walk` clips! */
export function createStylizedQuadrupedGlb(options: StylizedQuadrupedOptions3D = {}): Uint8Array {
  const coatCol = hexToLinearRgb(options.coatHex ?? '#7a8899');
  const bellyCol = hexToLinearRgb(options.bellyHex ?? '#e8edf2');
  const accentCol = hexToLinearRgb(options.accentHex ?? '#d97757');
  const noseCol = hexToLinearRgb('#1f242d');

  const joints: JointSpec3D[] = [
    { name: 'Pelvis', parent: -1, worldBind: [0, 0.44, -0.20] },     // 0
    { name: 'Spine01', parent: 0, worldBind: [0, 0.45, 0.0] },       // 1
    { name: 'Spine02', parent: 1, worldBind: [0, 0.47, 0.20] },      // 2 (Chest)
    { name: 'Neck', parent: 2, worldBind: [0, 0.56, 0.30] },         // 3
    { name: 'Head', parent: 3, worldBind: [0, 0.64, 0.38] },         // 4
    { name: 'Jaw', parent: 4, worldBind: [0, 0.59, 0.48] },          // 5
    { name: 'Tail01', parent: 0, worldBind: [0, 0.48, -0.34] },      // 6
    { name: 'Tail02', parent: 6, worldBind: [0, 0.54, -0.50] },      // 7
    { name: 'FL_UpperLeg', parent: 2, worldBind: [-0.11, 0.40, 0.20] }, // 8
    { name: 'FL_Paw', parent: 8, worldBind: [-0.11, 0.05, 0.22] },      // 9
    { name: 'FR_UpperLeg', parent: 2, worldBind: [0.11, 0.40, 0.20] },  // 10
    { name: 'FR_Paw', parent: 10, worldBind: [0.11, 0.05, 0.22] },      // 11
    { name: 'BL_UpperLeg', parent: 0, worldBind: [-0.11, 0.40, -0.20] }, // 12
    { name: 'BL_Paw', parent: 12, worldBind: [-0.11, 0.05, -0.18] },     // 13
    { name: 'BR_UpperLeg', parent: 0, worldBind: [0.11, 0.40, -0.20] },  // 14
    { name: 'BR_Paw', parent: 14, worldBind: [0.11, 0.05, -0.18] },      // 15
  ];

  const acc: SkinnedVertexAccum = {
    positions: [], normals: [], uvs: [], colors: [], joints: [], weights: [], indices: [],
  };

  // Torso, fluffy chest ruff & collar
  appendSkinnedTaperedCapsuleY(acc, [0, 0.44, -0.24], [0, 0.47, 0.24], 0.145, 0.165, coatCol, 0, 2, 10, 14);
  appendSkinnedEllipsoid(acc, [0, 0.49, 0.23], [0.175, 0.165, 0.155], bellyCol, 2, 10, 14);
  appendSkinnedEllipsoid(acc, [0, 0.56, 0.29], [0.125, 0.045, 0.125], accentCol, 3, 8, 14);

  // Head, snout, nose, eyes & perked ears
  appendSkinnedEllipsoid(acc, [0, 0.65, 0.38], [0.155, 0.145, 0.16], coatCol, 4, 12, 16);
  appendSkinnedEllipsoid(acc, [0, 0.60, 0.51], [0.085, 0.068, 0.10], bellyCol, 5, 10, 14);
  appendSkinnedEllipsoid(acc, [0, 0.625, 0.605], [0.032, 0.025, 0.028], noseCol, 4, 6, 10);
  appendSkinnedEllipsoid(acc, [-0.072, 0.67, 0.50], [0.022, 0.028, 0.02], noseCol, 4, 7, 10);
  appendSkinnedEllipsoid(acc, [0.072, 0.67, 0.50], [0.022, 0.028, 0.02], noseCol, 4, 7, 10);
  appendSkinnedTaperedCapsuleY(acc, [-0.095, 0.75, 0.36], [-0.13, 0.90, 0.37], 0.056, 0.014, coatCol, 4, 4, 5, 10);
  appendSkinnedTaperedCapsuleY(acc, [0.095, 0.75, 0.36], [0.13, 0.90, 0.37], 0.056, 0.014, coatCol, 4, 4, 5, 10);

  // Fluffy tail
  appendSkinnedTaperedCapsuleY(acc, [0, 0.47, -0.32], [0, 0.56, -0.58], 0.062, 0.085, coatCol, 6, 7, 7, 10);
  appendSkinnedEllipsoid(acc, [0, 0.57, -0.61], [0.065, 0.065, 0.075], bellyCol, 7, 8, 10);

  // 4 separated legs & white paws
  appendSkinnedTaperedCapsuleY(acc, [-0.11, 0.40, 0.20], [-0.11, 0.06, 0.21], 0.055, 0.042, coatCol, 8, 9, 7, 10);
  appendSkinnedEllipsoid(acc, [-0.11, 0.045, 0.23], [0.052, 0.042, 0.068], bellyCol, 9, 7, 10);
  appendSkinnedTaperedCapsuleY(acc, [0.11, 0.40, 0.20], [0.11, 0.06, 0.21], 0.055, 0.042, coatCol, 10, 11, 7, 10);
  appendSkinnedEllipsoid(acc, [0.11, 0.045, 0.23], [0.052, 0.042, 0.068], bellyCol, 11, 7, 10);

  appendSkinnedTaperedCapsuleY(acc, [-0.11, 0.40, -0.20], [-0.11, 0.06, -0.19], 0.058, 0.042, coatCol, 12, 13, 7, 10);
  appendSkinnedEllipsoid(acc, [-0.11, 0.045, -0.17], [0.052, 0.042, 0.068], bellyCol, 13, 7, 10);
  appendSkinnedTaperedCapsuleY(acc, [0.11, 0.40, -0.20], [0.11, 0.06, -0.19], 0.058, 0.042, coatCol, 14, 15, 7, 10);
  appendSkinnedEllipsoid(acc, [0.11, 0.045, -0.17], [0.052, 0.042, 0.068], bellyCol, 15, 7, 10);

  const q0 = [0, 0, 0, 1];
  const idleClip = {
    name: 'idle',
    tracks: [
      {
        jointIndex: 6,
        path: 'rotation' as const,
        times: [0, 0.3, 0.6, 0.9, 1.2],
        values: [
          ...q0,
          ...quatFromEulerXyz(0, 0.38, 0),
          ...q0,
          ...quatFromEulerXyz(0, -0.38, 0),
          ...q0,
        ],
      },
    ],
  };
  const walkClip = {
    name: 'walk',
    tracks: [
      {
        jointIndex: 8,
        path: 'rotation' as const,
        times: [0, 0.2, 0.4, 0.6, 0.8],
        values: [...q0, ...quatFromEulerXyz(-0.48, 0, 0), ...q0, ...quatFromEulerXyz(0.48, 0, 0), ...q0],
      },
      {
        jointIndex: 14,
        path: 'rotation' as const,
        times: [0, 0.2, 0.4, 0.6, 0.8],
        values: [...q0, ...quatFromEulerXyz(-0.48, 0, 0), ...q0, ...quatFromEulerXyz(0.48, 0, 0), ...q0],
      },
      {
        jointIndex: 10,
        path: 'rotation' as const,
        times: [0, 0.2, 0.4, 0.6, 0.8],
        values: [...q0, ...quatFromEulerXyz(0.48, 0, 0), ...q0, ...quatFromEulerXyz(-0.48, 0, 0), ...q0],
      },
      {
        jointIndex: 12,
        path: 'rotation' as const,
        times: [0, 0.2, 0.4, 0.6, 0.8],
        values: [...q0, ...quatFromEulerXyz(0.48, 0, 0), ...q0, ...quatFromEulerXyz(-0.48, 0, 0), ...q0],
      },
    ],
  };

  const rawGlb = compileSkinnedCharacterGlb(
    options.name ?? 'WolfCompanion',
    joints,
    acc,
    [idleClip, walkClip],
    0.78,
  );
  return normalizeGlbBytes3D(rawGlb, {
    targetHeightMeters: options.targetHeightMeters ?? 0.78,
    stylePreset: 'stylized-quadruped-companion',
  }).glb;
}

// ============================================================================
// 5. Tripo3D OpenAPI (`v3` & `v2`) Async Text/Image -> Model -> Auto-Rig Client
// ============================================================================

export type TripoApiVersion = 'v3' | 'v2';

export interface Ai3dAbortSignalLike {
  readonly aborted: boolean;
}

export interface Ai3dHttpResponseLike {
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type Ai3dFetchLike = (url: string, init?: Record<string, any>) => Promise<Ai3dHttpResponseLike>;

export interface Tripo3DClientOptions {
  readonly apiKey: string;
  /** OpenAPI version (`'v3'` default -> `https://openapi.tripo3d.ai/v3`; `'v2'` -> `https://api.tripo3d.ai/v2/openapi`). */
  readonly apiVersion?: TripoApiVersion;
  readonly baseUrl?: string;
  readonly fetchImpl?: Ai3dFetchLike;
  readonly pollIntervalMs?: number;
  readonly timeoutMs?: number;
}

export interface TripoTaskStatus3D {
  readonly taskId: string;
  readonly status: 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'FAILED' | string;
  readonly progress: number;
  readonly modelGlbUrl: string | null;
  readonly raw: Record<string, any>;
}

export interface TripoGenerateModelInput3D {
  readonly prompt?: string;
  readonly negativePrompt?: string;
  readonly imageToken?: string;
  readonly imageUrl?: string;
  readonly modelVersion?: string;
  readonly faceLimit?: number;
  readonly pbr?: boolean;
}

export interface TripoRigModelInput3D {
  readonly originalTaskId: string;
  readonly rigType?: 'biped' | 'quadruped';
  readonly spec?: AutoRigSkeletonSpec3D;
}

export interface TripoRetargetInput3D {
  readonly rigTaskId: string;
  readonly animations: readonly string[];
}

export interface Tripo3DClient {
  readonly apiVersion: TripoApiVersion;
  readonly baseUrl: string;
  uploadImagePng(pngBytes: Uint8Array, filename?: string, signal?: Ai3dAbortSignalLike): Promise<string>;
  createGenerationTask(input: TripoGenerateModelInput3D, signal?: Ai3dAbortSignalLike): Promise<string>;
  createRigTask(input: TripoRigModelInput3D, signal?: Ai3dAbortSignalLike): Promise<string>;
  createRetargetTask(input: TripoRetargetInput3D, signal?: Ai3dAbortSignalLike): Promise<string>;
  getTask(taskId: string, signal?: Ai3dAbortSignalLike): Promise<TripoTaskStatus3D>;
  waitForTask(
    taskId: string,
    options?: { readonly onProgress?: (task: TripoTaskStatus3D) => void; readonly signal?: Ai3dAbortSignalLike },
  ): Promise<TripoTaskStatus3D>;
  downloadGlb(url: string, signal?: Ai3dAbortSignalLike): Promise<Uint8Array>;
}

function extractGlbUrlFromTripoData(data: Record<string, any>): string | null {
  const out = data?.output ?? data?.result ?? data;
  if (!out || typeof out !== 'object') return null;
  for (const key of ['pbr_model', 'model', 'rigged_model', 'animated_model', 'base_model', 'glb']) {
    const val = (out as Record<string, any>)[key];
    if (typeof val === 'string' && val.startsWith('http')) return val;
    if (val && typeof val === 'object' && typeof val.url === 'string') return val.url;
  }
  return null;
}

/** Create a zero-dependency `fetch`-based client for Tripo3D OpenAPI (`v3` default + `v2` compatibility). */
export function createTripo3DClient(options: Tripo3DClientOptions): Tripo3DClient {
  const apiVersion: TripoApiVersion = options.apiVersion ?? 'v3';
  const baseUrl = (
    options.baseUrl ??
    (apiVersion === 'v3' ? 'https://openapi.tripo3d.ai/v3' : 'https://api.tripo3d.ai/v2/openapi')
  ).replace(/\/+$/, '');
  const g = globalThis as Record<string, any>;
  const fetchFn: Ai3dFetchLike | undefined = options.fetchImpl ?? g.fetch;
  if (typeof fetchFn !== 'function') {
    throw new Error('createTripo3DClient requires globalThis.fetch or options.fetchImpl.');
  }
  const pollMs = Math.max(25, options.pollIntervalMs ?? 2500);
  const timeoutMs = Math.max(1000, options.timeoutMs ?? 300_000);

  const authHeaders = (json = true): Record<string, string> => ({
    Authorization: `Bearer ${options.apiKey}`,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  });

  const parseJsonChecked = async (res: Ai3dHttpResponseLike, endpoint: string): Promise<Record<string, any>> => {
    const text = await res.text();
    let parsed: Record<string, any> = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`Tripo3D ${endpoint} returned non-JSON (${res.status}): ${text.slice(0, 180)}`);
    }
    if (!res.ok || (typeof parsed.code === 'number' && parsed.code !== 0)) {
      const msg = parsed.message ?? parsed.error?.message ?? `HTTP ${res.status}`;
      throw new Error(`Tripo3D ${endpoint} failed: ${msg}`);
    }
    return parsed;
  };

  return {
    apiVersion,
    baseUrl,

    async uploadImagePng(pngBytes: Uint8Array, filename = 'reference.png', signal?: Ai3dAbortSignalLike): Promise<string> {
      let bodyPayload: unknown = pngBytes;
      if (typeof g.FormData === 'function' && typeof g.Blob === 'function') {
        const form = new g.FormData();
        const blob = new g.Blob([pngBytes], { type: 'image/png' });
        form.append('file', blob, filename);
        bodyPayload = form;
      }
      const res = await fetchFn(`${baseUrl}/upload`, {
        method: 'POST',
        headers: authHeaders(false),
        body: bodyPayload,
        signal,
      });
      const json = await parseJsonChecked(res, 'POST /upload');
      const token = json.data?.image_token ?? json.data?.file_token ?? json.image_token ?? json.file_token;
      if (typeof token !== 'string' || !token) {
        throw new Error('Tripo3D /upload response missing image_token / file_token.');
      }
      return token;
    },

    async createGenerationTask(input: TripoGenerateModelInput3D, signal?: Ai3dAbortSignalLike): Promise<string> {
      const isImage = Boolean(input.imageToken || input.imageUrl);
      if (apiVersion === 'v3') {
        const path = isImage ? '/generation/image-to-model' : '/generation/text-to-model';
        const body: Record<string, any> = isImage
          ? {
              file: input.imageToken
                ? { type: 'png', file_token: input.imageToken }
                : { type: 'png', url: input.imageUrl },
              texture: true,
              pbr: input.pbr !== false,
              ...(input.prompt ? { prompt: input.prompt } : {}),
              ...(input.faceLimit ? { face_limit: input.faceLimit } : {}),
              ...(input.modelVersion ? { model: input.modelVersion } : {}),
            }
          : {
              prompt: input.prompt ?? '',
              ...(input.negativePrompt ? { negative_prompt: input.negativePrompt } : {}),
              texture: true,
              pbr: input.pbr !== false,
              ...(input.faceLimit ? { face_limit: input.faceLimit } : {}),
              ...(input.modelVersion ? { model: input.modelVersion } : {}),
            };
        const res = await fetchFn(`${baseUrl}${path}`, {
          method: 'POST',
          headers: authHeaders(true),
          body: JSON.stringify(body),
          signal,
        });
        const json = await parseJsonChecked(res, `POST ${path}`);
        const id = json.data?.task_id ?? json.task_id;
        if (typeof id !== 'string' || !id) throw new Error(`Tripo3D ${path} missing task_id.`);
        return id;
      }

      // OpenAPI v2 unified `/task`
      const body: Record<string, any> = isImage
        ? {
            type: 'image_to_model',
            file: input.imageToken
              ? { type: 'png', file_token: input.imageToken }
              : { type: 'png', url: input.imageUrl },
            texture: true,
            pbr: input.pbr !== false,
            ...(input.faceLimit ? { face_limit: input.faceLimit } : {}),
            ...(input.modelVersion ? { model_version: input.modelVersion } : {}),
          }
        : {
            type: 'text_to_model',
            prompt: input.prompt ?? '',
            ...(input.negativePrompt ? { negative_prompt: input.negativePrompt } : {}),
            texture: true,
            pbr: input.pbr !== false,
            ...(input.faceLimit ? { face_limit: input.faceLimit } : {}),
            ...(input.modelVersion ? { model_version: input.modelVersion } : {}),
          };
      const res = await fetchFn(`${baseUrl}/task`, {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify(body),
        signal,
      });
      const json = await parseJsonChecked(res, 'POST /task (generation)');
      return String(json.data?.task_id ?? json.task_id);
    },

    async createRigTask(input: TripoRigModelInput3D, signal?: Ai3dAbortSignalLike): Promise<string> {
      const rigType = input.rigType ?? 'biped';
      const spec = input.spec ?? 'tripo';
      if (apiVersion === 'v3') {
        const res = await fetchFn(`${baseUrl}/animations/rig`, {
          method: 'POST',
          headers: authHeaders(true),
          body: JSON.stringify({
            input: { task_id: input.originalTaskId },
            rig_type: rigType,
            spec,
            out_format: 'glb',
          }),
          signal,
        });
        const json = await parseJsonChecked(res, 'POST /animations/rig');
        return String(json.data?.task_id ?? json.task_id);
      }
      const res = await fetchFn(`${baseUrl}/task`, {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          type: 'animate_rig',
          original_model_task_id: input.originalTaskId,
          rig_type: rigType,
          spec,
          out_format: 'glb',
        }),
        signal,
      });
      const json = await parseJsonChecked(res, 'POST /task (animate_rig)');
      return String(json.data?.task_id ?? json.task_id);
    },

    async createRetargetTask(input: TripoRetargetInput3D, signal?: Ai3dAbortSignalLike): Promise<string> {
      const animList = input.animations;
      if (apiVersion === 'v3') {
        const res = await fetchFn(`${baseUrl}/animations/retarget`, {
          method: 'POST',
          headers: authHeaders(true),
          body: JSON.stringify({
            input: { task_id: input.rigTaskId },
            animations: animList,
            animation: animList[0],
            out_format: 'glb',
          }),
          signal,
        });
        const json = await parseJsonChecked(res, 'POST /animations/retarget');
        return String(json.data?.task_id ?? json.task_id);
      }
      const res = await fetchFn(`${baseUrl}/task`, {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          type: 'animate_retarget',
          original_model_task_id: input.rigTaskId,
          animations: animList,
          animation: animList[0],
          out_format: 'glb',
        }),
        signal,
      });
      const json = await parseJsonChecked(res, 'POST /task (animate_retarget)');
      return String(json.data?.task_id ?? json.task_id);
    },

    async getTask(taskId: string, signal?: Ai3dAbortSignalLike): Promise<TripoTaskStatus3D> {
      const res = await fetchFn(`${baseUrl}/task/${encodeURIComponent(taskId)}`, {
        method: 'GET',
        headers: authHeaders(false),
        signal,
      });
      const json = await parseJsonChecked(res, `GET /task/${taskId}`);
      const d = json.data ?? json;
      const rawStatus = String(d.status ?? 'RUNNING').toUpperCase();
      const normStatus = rawStatus === 'COMPLETED' ? 'SUCCESS' : rawStatus;
      return {
        taskId,
        status: normStatus,
        progress: typeof d.progress === 'number' ? d.progress : normStatus === 'SUCCESS' ? 100 : 0,
        modelGlbUrl: extractGlbUrlFromTripoData(d),
        raw: d,
      };
    },

    async waitForTask(taskId, waitOpts = {}): Promise<TripoTaskStatus3D> {
      const started = Date.now();
      while (true) {
        if (waitOpts.signal?.aborted) throw new Error(`Tripo3D task ${taskId} polling aborted.`);
        const st = await this.getTask(taskId, waitOpts.signal);
        waitOpts.onProgress?.(st);
        if (st.status === 'SUCCESS') return st;
        if (st.status === 'FAILED' || st.status === 'CANCELLED' || st.status === 'BANNED') {
          throw new Error(`Tripo3D task ${taskId} ended with status ${st.status}.`);
        }
        if (Date.now() - started > timeoutMs) {
          throw new Error(`Tripo3D task ${taskId} timed out after ${timeoutMs}ms.`);
        }
        const setTimer = g.setTimeout as ((cb: () => void, ms: number) => void) | undefined;
        if (typeof setTimer === 'function') {
          await new Promise<void>((resolve) => setTimer(resolve, pollMs));
        }
      }
    },

    async downloadGlb(url: string, signal?: Ai3dAbortSignalLike): Promise<Uint8Array> {
      const res = await fetchFn(url, { method: 'GET', signal });
      if (!res.ok) throw new Error(`Failed to download .glb (${res.status}) from ${url}`);
      return new Uint8Array(await res.arrayBuffer());
    },
  };
}

// ============================================================================
// 6. End-to-End Stylized Character Pipeline + `@botiverse/oar` Vision & HostTools
// ============================================================================

export interface StylizedCharacterPipelineInput3D {
  readonly name?: string;
  /** Subject description (e.g. `"smiling island gardener wearing a straw hat and mint overalls"`). */
  readonly subject?: string;
  readonly stylePreset?: Stylized3DPresetId;
  /** Optional raw RGBA8 reference photo/sketch (`prepareReferenceImageFor3D` crops, pads & extracts palette automatically!). */
  readonly referenceImage?: {
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8Array | Uint8ClampedArray;
  } | null;
  readonly headwear?: CozyVillagerHeadwear3D;
  /**
   * Execution backend:
   * - `'tripo'`: live Tripo3D OpenAPI (`image-to-model` / `text-to-model` -> `animations/rig` -> `normalizeGlbBytes3D`)
   * - `'procedural'`: instant zero-API 15-bone chibi villager / 14-bone quadruped `.glb` synthesized from prompt + photo palette
   * - `'auto'` (`default`): uses `'tripo'` when `tripoClient` or `tripo.apiKey` is supplied, else `'procedural'`
   */
  readonly provider?: 'auto' | 'tripo' | 'procedural';
  readonly tripoClient?: Tripo3DClient | null;
  readonly tripo?: Tripo3DClientOptions | null;
  readonly skeletonSpec?: AutoRigSkeletonSpec3D;
  readonly retargetAnimations?: readonly string[];
  readonly faceLimit?: number;
  readonly targetHeightMeters?: number;
  readonly signal?: Ai3dAbortSignalLike;
  readonly onStage?: (stage: string, detail?: Record<string, unknown>) => void;
}

export interface StylizedCharacterPipelineResult3D {
  readonly providerUsed: 'tripo' | 'procedural';
  readonly glb: Uint8Array;
  readonly report: GlbInspectionReport3D;
  readonly builtPrompt: BuiltStylized3DPrompt;
  readonly preparedImage: PreparedReferenceImage3D | null;
  readonly taskIds: readonly string[];
}

/**
 * Complete end-to-end stylized 3D character & companion factory:
 * `(Reference Photo / Prompt + Style Preset) -> Image Prep & Palette -> 3D Generation -> Auto-Rig -> Binary .glb Normalization`.
 */
export async function runStylizedCharacterPipeline3D(
  input: StylizedCharacterPipelineInput3D = {},
): Promise<StylizedCharacterPipelineResult3D> {
  const presetId = input.stylePreset ?? 'cozy-island-chibi';
  const preset = STYLE_PRESETS_3D[presetId];
  const preparedImage = input.referenceImage
    ? prepareReferenceImageFor3D(input.referenceImage.rgba, input.referenceImage.width, input.referenceImage.height)
    : null;

  const builtPrompt = buildStylized3DPrompt(input.subject ?? 'friendly cozy island villager', {
    preset: presetId,
    paletteHint: preparedImage?.palette ?? null,
  });

  const client = input.tripoClient ?? (input.tripo?.apiKey ? createTripo3DClient(input.tripo) : null);
  const mode = input.provider === 'tripo' || (input.provider !== 'procedural' && client) ? 'tripo' : 'procedural';

  if (mode === 'tripo') {
    if (!client) {
      throw new Error('runStylizedCharacterPipeline3D: provider="tripo" requires tripoClient or tripo.apiKey.');
    }
    const taskIds: string[] = [];
    let imageToken: string | undefined;
    if (preparedImage) {
      input.onStage?.('upload_image', { width: preparedImage.width, height: preparedImage.height });
      imageToken = await client.uploadImagePng(preparedImage.pngBytes, 'stylized-ref.png', input.signal);
    }

    input.onStage?.('generate_model', { prompt: builtPrompt.prompt, hasImage: Boolean(imageToken) });
    const genTaskId = await client.createGenerationTask(
      {
        prompt: builtPrompt.prompt,
        negativePrompt: builtPrompt.negativePrompt,
        imageToken,
        faceLimit: input.faceLimit ?? 12000,
        pbr: true,
      },
      input.signal,
    );
    taskIds.push(genTaskId);
    let finalTask = await client.waitForTask(genTaskId, {
      signal: input.signal,
      onProgress: (t) => input.onStage?.('poll_generate', { taskId: genTaskId, progress: t.progress }),
    });

    if (preset.rigType !== 'none') {
      input.onStage?.('auto_rig', { rigType: preset.rigType, spec: input.skeletonSpec ?? 'tripo' });
      const rigTaskId = await client.createRigTask(
        {
          originalTaskId: genTaskId,
          rigType: preset.rigType,
          spec: input.skeletonSpec ?? 'tripo',
        },
        input.signal,
      );
      taskIds.push(rigTaskId);
      finalTask = await client.waitForTask(rigTaskId, {
        signal: input.signal,
        onProgress: (t) => input.onStage?.('poll_rig', { taskId: rigTaskId, progress: t.progress }),
      });

      if (input.retargetAnimations && input.retargetAnimations.length > 0) {
        input.onStage?.('retarget', { animations: input.retargetAnimations });
        const retTaskId = await client.createRetargetTask(
          { rigTaskId, animations: input.retargetAnimations },
          input.signal,
        );
        taskIds.push(retTaskId);
        finalTask = await client.waitForTask(retTaskId, {
          signal: input.signal,
          onProgress: (t) => input.onStage?.('poll_retarget', { taskId: retTaskId, progress: t.progress }),
        });
      }
    }

    if (!finalTask.modelGlbUrl) {
      throw new Error(`Tripo3D task ${finalTask.taskId} completed without a downloadable .glb URL.`);
    }
    input.onStage?.('download_glb', { url: finalTask.modelGlbUrl });
    const rawGlb = await client.downloadGlb(finalTask.modelGlbUrl, input.signal);
    const normalized = normalizeGlbBytes3D(rawGlb, {
      targetHeightMeters: input.targetHeightMeters ?? preset.targetHeightMeters,
      stylePreset: presetId,
    });
    return {
      providerUsed: 'tripo',
      glb: normalized.glb,
      report: normalized.report,
      builtPrompt,
      preparedImage,
      taskIds,
    };
  }

  // Zero-API procedural rigged `.glb` path driven by subject + extracted photo palette
  input.onStage?.('procedural_synthesize', { presetId });
  const rawGlb =
    preset.rigType === 'quadruped'
      ? createStylizedQuadrupedGlb({
          name: input.name ?? 'QuadrupedCompanion',
          coatHex: preparedImage?.palette.topHex,
          bellyHex: preparedImage?.palette.midHex,
          accentHex: preparedImage?.palette.accentHex,
          targetHeightMeters: input.targetHeightMeters ?? preset.targetHeightMeters,
        })
      : createCozyChibiVillagerGlb({
          name: input.name ?? 'CozyVillager',
          palette: preparedImage?.palette ?? null,
          headwear: input.headwear ?? 'straw-hat',
          targetHeightMeters: input.targetHeightMeters ?? preset.targetHeightMeters,
        });

  return {
    providerUsed: 'procedural',
    glb: rawGlb,
    report: inspectGlbBytes3D(rawGlb),
    builtPrompt,
    preparedImage,
    taskIds: [],
  };
}

// --- Structural `@botiverse/oar` Vision & `serveMcpTools` Integration ---

export interface CraftOarSessionLike {
  prompt(
    input: string,
    options?: { readonly images?: ReadonlyArray<{ readonly path: string; readonly mediaType?: string }> },
  ): Promise<{ readonly kind: 'accepted' | 'rejected'; readonly reason?: string }>;
  events(observer: (event: any) => void): () => void;
}

export interface CozyVillagerDesignSpec3D {
  readonly name: string;
  readonly subjectPrompt: string;
  readonly headwear: CozyVillagerHeadwear3D;
  readonly skinHex: string;
  readonly hairHex: string;
  readonly outfitHex: string;
  readonly accentHex: string;
}

/**
 * Use any multimodal `@botiverse/oar` `Session` (`claude`, `codex`, `grok`, `antigravity`, `pi`, `cursor`, ...)
 * to visually inspect a user's photo (`imagePath`) and design a structured Animal-Crossing-style chibi character spec!
 */
export async function designChibiCharacterWithOar(
  session: CraftOarSessionLike,
  options: {
    readonly imagePath?: string;
    readonly userInstruction?: string;
  },
): Promise<CozyVillagerDesignSpec3D> {
  let collectedText = '';
  let structured: unknown;

  const donePromise = new Promise<void>((resolve, reject) => {
    const unsub = session.events((ev: any) => {
      if (Array.isArray(ev?.agentPath) && ev.agentPath.length > 0) return;
      if (ev?.kind === 'text_delta' && typeof ev.text === 'string') {
        collectedText += ev.text;
      } else if (ev?.kind === 'turn_ended') {
        unsub();
        if (ev.outcome?.kind === 'failed') {
          reject(new Error(ev.outcome.message ?? 'OAR vision design turn failed'));
          return;
        }
        if (ev.outcome?.kind === 'completed' && 'structuredOutput' in ev.outcome) {
          structured = ev.outcome.structuredOutput;
        }
        resolve();
      }
    });
  });

  const prompt = [
    'Analyze the reference image and user request, and design a cozy island chibi 3D villager (2.1:1 rounded head-to-body ratio).',
    'Reply ONLY with a compact JSON object matching:',
    '{"name":"string","subjectPrompt":"string","headwear":"straw-hat|beret|leaf-sprout|bob-hair|cat-ears","skinHex":"#rrggbb","hairHex":"#rrggbb","outfitHex":"#rrggbb","accentHex":"#rrggbb"}',
    options.userInstruction ? `User request: ${options.userInstruction}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const res = await session.prompt(prompt, {
    ...(options.imagePath ? { images: [{ path: options.imagePath }] } : {}),
  });
  if (res.kind === 'rejected') {
    throw new Error(`OAR prompt rejected: ${res.reason ?? 'busy'}`);
  }
  await donePromise;

  let parsed: Record<string, any> = {};
  if (structured && typeof structured === 'object') {
    parsed = structured as Record<string, any>;
  } else {
    const match = /\{[\s\S]*\}/.exec(collectedText);
    if (match) parsed = JSON.parse(match[0]);
  }

  const validHeadwear: readonly CozyVillagerHeadwear3D[] = ['straw-hat', 'beret', 'leaf-sprout', 'bob-hair', 'cat-ears'];
  const hw = validHeadwear.includes(parsed.headwear) ? (parsed.headwear as CozyVillagerHeadwear3D) : 'straw-hat';

  return {
    name: typeof parsed.name === 'string' && parsed.name ? parsed.name : 'IslandVillager',
    subjectPrompt:
      typeof parsed.subjectPrompt === 'string' && parsed.subjectPrompt
        ? parsed.subjectPrompt
        : 'smiling cozy island villager',
    headwear: hw,
    skinHex: typeof parsed.skinHex === 'string' && parsed.skinHex.startsWith('#') ? parsed.skinHex : '#ffdfc4',
    hairHex: typeof parsed.hairHex === 'string' && parsed.hairHex.startsWith('#') ? parsed.hairHex : '#6d4c3d',
    outfitHex: typeof parsed.outfitHex === 'string' && parsed.outfitHex.startsWith('#') ? parsed.outfitHex : '#5bb5a2',
    accentHex: typeof parsed.accentHex === 'string' && parsed.accentHex.startsWith('#') ? parsed.accentHex : '#f4a261',
  };
}

export interface CraftOarHostToolLike {
  readonly name: string;
  readonly description?: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
  readonly annotations?: {
    readonly title?: string;
    readonly readOnlyHint?: boolean;
    readonly destructiveHint?: boolean;
    readonly idempotentHint?: boolean;
    readonly openWorldHint?: boolean;
  };
  readonly handler: (
    input: Readonly<Record<string, unknown>>,
    context: { readonly signal: Ai3dAbortSignalLike },
  ) => string | Promise<string>;
}

export interface CreateAi3dMcpToolsOptions {
  readonly tripoClient?: Tripo3DClient | null;
  /** Callback receiving each newly generated & normalized `.glb` (e.g. to write to disk or hot-spawn into `@holtjs/stage`!). */
  readonly onAssetGenerated?: (asset: {
    readonly id: string;
    readonly glb: Uint8Array;
    readonly report: GlbInspectionReport3D;
  }) => void | Promise<void>;
}

/**
 * Export `@holtjs/craft/ai3d` capabilities as standard `@botiverse/oar` `HostTool[]` definitions for `serveMcpTools`,
 * enabling any OAR coding/chat agent to generate, auto-rig, and normalize stylized 3D characters during conversation!
 */
export function createAi3dMcpTools(options: CreateAi3dMcpToolsOptions = {}): CraftOarHostToolLike[] {
  let nextId = 1;
  return [
    {
      name: 'generate_stylized_character_glb',
      description:
        'Generate, auto-rig, and ground-normalize a cozy island chibi villager or stylized quadruped 3D .glb character.',
      annotations: { readOnlyHint: false },
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Character identifier.' },
          subject: { type: 'string', description: 'Visual character traits (outfit, expression, accessories).' },
          stylePreset: {
            type: 'string',
            enum: ['cozy-island-chibi', 'stylized-quadruped-companion', 'lowpoly-adventure'],
          },
          headwear: {
            type: 'string',
            enum: ['straw-hat', 'beret', 'leaf-sprout', 'bob-hair', 'cat-ears'],
          },
          skinHex: { type: 'string' },
          hairHex: { type: 'string' },
          outfitHex: { type: 'string' },
          accentHex: { type: 'string' },
          provider: { type: 'string', enum: ['auto', 'tripo', 'procedural'] },
        },
        additionalProperties: false,
      },
      handler: async (args, { signal }) => {
        const presetId = (args.stylePreset as Stylized3DPresetId | undefined) ?? 'cozy-island-chibi';
        const hasCustomColors =
          typeof args.skinHex === 'string' ||
          typeof args.hairHex === 'string' ||
          typeof args.outfitHex === 'string' ||
          typeof args.accentHex === 'string';

        const providerReq = (args.provider as 'auto' | 'tripo' | 'procedural' | undefined) ?? 'auto';
        let glb: Uint8Array;
        let report: GlbInspectionReport3D;
        let providerUsed: 'tripo' | 'procedural';

        if (hasCustomColors && providerReq !== 'tripo' && !options.tripoClient && presetId === 'cozy-island-chibi') {
          glb = createCozyChibiVillagerGlb({
            name: typeof args.name === 'string' ? args.name : 'CozyVillager',
            headwear: (args.headwear as CozyVillagerHeadwear3D | undefined) ?? 'straw-hat',
            skinHex: typeof args.skinHex === 'string' ? args.skinHex : undefined,
            hairHex: typeof args.hairHex === 'string' ? args.hairHex : undefined,
            outfitHex: typeof args.outfitHex === 'string' ? args.outfitHex : undefined,
            accentHex: typeof args.accentHex === 'string' ? args.accentHex : undefined,
          });
          report = inspectGlbBytes3D(glb);
          providerUsed = 'procedural';
        } else {
          const res = await runStylizedCharacterPipeline3D({
            name: typeof args.name === 'string' ? args.name : undefined,
            subject: typeof args.subject === 'string' ? args.subject : undefined,
            stylePreset: presetId,
            headwear: args.headwear as CozyVillagerHeadwear3D | undefined,
            provider: providerReq,
            tripoClient: options.tripoClient ?? null,
            signal,
          });
          glb = res.glb;
          report = res.report;
          providerUsed = res.providerUsed;
        }

        const assetId = `${typeof args.name === 'string' && args.name ? args.name : 'char'}_${nextId++}`;
        await options.onAssetGenerated?.({ id: assetId, glb, report });
        return JSON.stringify({
          ok: true,
          assetId,
          providerUsed,
          byteLength: report.byteLength,
          triangleCount: report.triangleCount,
          jointCount: report.jointNames.length,
          animations: report.animationNames,
          heightMeters: +report.size[1].toFixed(3),
          groundedMinY: +report.boundsMin[1].toFixed(4),
        });
      },
    },
  ];
}
