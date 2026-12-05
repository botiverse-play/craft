// Textured Pixel-Art Dual-Grid (16-tile) & Blob (47-tile) Autotile Sheet + Sobel Normal-Map Baker (`@holtjs/craft/tilemap`).
// 100% pure ES2022 TypeScript — zero DOM, zero external dependencies.

import { PixelCanvas, derivePixelRamp, mixRgb, parseHexRgb, type Ramp4, type Rgb } from './pixel.ts';

export type TerrainTextureStyle = 'cobble' | 'grass' | 'dirt' | 'water' | 'stone_brick' | 'sand';

export interface PixelDualGridSpec {
  readonly id: string;
  readonly tileSize?: number; // default 32
  readonly baseColor: string;
  readonly style?: TerrainTextureStyle;
  readonly seed?: number;
  /** Optional under-terrain fill color (transparent when omitted so layers stack cleanly). */
  readonly backgroundColor?: string | null;
  /** Generate a paired 3x3 Sobel normal map (`normalRgba`) alongside `rgba`. Default `true`. */
  readonly bakeNormals?: boolean;
  readonly normalStrength?: number;
  /** Optional per-side edge-texel extrusion around every cell (`default = 0` for tight `4x4` sheets; pass `2` for `FilterMode.LINEAR` rotated tiles). */
  readonly extrude?: number;
}

export interface BakedPixelTileset {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
  readonly columns: number;
  readonly rows: number;
  readonly tileCount: number;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
  readonly frames: ReadonlyArray<{
    readonly index: number;
    readonly mask: number;
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  }>;
}

export interface PixelBlob47Spec {
  readonly id: string;
  readonly tileSize?: number; // default 32
  readonly capColor: string;
  readonly faceColor?: string;
  readonly style?: 'stone_wall' | 'iron_fence' | 'wood_fence';
  readonly seed?: number;
  readonly bakeNormals?: boolean;
}

function hash2D(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 4-corner half-offset Dual-Grid mask (`bit0=TL, bit1=TR, bit2=BL, bit3=BR` -> `0..15`). */
export function computeDualGridMask(tl: boolean, tr: boolean, bl: boolean, br: boolean): number {
  return (tl ? 1 : 0) | (tr ? 2 : 0) | (bl ? 4 : 0) | (br ? 8 : 0);
}

/** Canonical 47-tile Blob bitmasks (`N=1, NE=2, E=4, SE=8, S=16, SW=32, W=64, NW=128` with diagonal gating). */
export const BLOB47_CANONICAL_MASKS: readonly number[] = (() => {
  const set = new Set<number>();
  for (let m = 0; m < 256; m++) {
    const n = (m & 1) !== 0, e = (m & 4) !== 0, s = (m & 16) !== 0, w = (m & 64) !== 0;
    let gm = (n ? 1 : 0) | (e ? 4 : 0) | (s ? 16 : 0) | (w ? 64 : 0);
    if (n && e && (m & 2)) gm |= 2;
    if (s && e && (m & 8)) gm |= 8;
    if (s && w && (m & 32)) gm |= 32;
    if (n && w && (m & 128)) gm |= 128;
    set.add(gm);
  }
  return Array.from(set).sort((a, b) => a - b);
})();

const BLOB47_LOOKUP = (() => {
  const map = new Map<number, number>();
  BLOB47_CANONICAL_MASKS.forEach((m, idx) => map.set(m, idx));
  return map;
})();

export function computeBlob47Index(
  n: boolean, ne: boolean, e: boolean, se: boolean,
  s: boolean, sw: boolean, w: boolean, nw: boolean,
): number {
  let gm = (n ? 1 : 0) | (e ? 4 : 0) | (s ? 16 : 0) | (w ? 64 : 0);
  if (n && e && ne) gm |= 2;
  if (s && e && se) gm |= 8;
  if (s && w && sw) gm |= 32;
  if (n && w && nw) gm |= 128;
  return BLOB47_LOOKUP.get(gm) ?? 0;
}

/** Bake a tangent-space 3x3 Sobel normal map (`RGBA`) from pixel luminance + alpha silhouette height. */
export function bakeNormalMapRgba(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  opts?: { strength?: number; alphaWeight?: number },
): Uint8ClampedArray {
  const strength = opts?.strength ?? 2.4;
  const alphaWeight = opts?.alphaWeight ?? 0.65;
  const out = new Uint8ClampedArray(width * height * 4);
  const hMap = new Float32Array(width * height);

  for (let i = 0, p = 0; i < hMap.length; i++, p += 4) {
    const a = rgba[p + 3] / 255;
    const lum = (rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114) / 255;
    hMap[i] = a * (alphaWeight + (1 - alphaWeight) * lum);
  }

  const sampleH = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(width - 1, x));
    const cy = Math.max(0, Math.min(height - 1, y));
    return hMap[cy * width + cx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (rgba[o + 3] === 0) {
        out[o] = 128; out[o + 1] = 128; out[o + 2] = 255; out[o + 3] = 0;
        continue;
      }
      const tl = sampleH(x - 1, y - 1), t = sampleH(x, y - 1), tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y), r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1), b = sampleH(x, y + 1), br = sampleH(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      out[o] = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[o + 3] = rgba[o + 3];
    }
  }
  return out;
}

function sampleStyleTexel(style: TerrainTextureStyle, px: number, py: number, ramp: Ramp4, seed: number): Rgb {
  const n = hash2D(px, py, seed);
  if (style === 'cobble') {
    // Staggered rounded cobblestone courses with mortar joints & per-stone bevel!
    const row = Math.floor(py / 6);
    const shift = (row & 1) * 4;
    const lx = (px + shift) % 8;
    const ly = py % 6;
    if (ly === 0 || lx === 0) return ramp[3]; // dark mortar joint
    if (ly === 1 && lx < 6) return ramp[0];   // sunlit top stone rim
    if (ly === 5 || lx === 7) return ramp[2]; // lower stone bevel
    const stoneTone = hash2D(Math.floor((px + shift) / 8), row, seed + 17);
    return stoneTone > 0.65 ? mixRgb(ramp[1], ramp[0], 0.25) : stoneTone < 0.28 ? mixRgb(ramp[1], ramp[2], 0.28) : ramp[1];
  }
  if (style === 'stone_brick') {
    const row = Math.floor(py / 8);
    const shift = (row & 1) * 8;
    const lx = (px + shift) % 16;
    const ly = py % 8;
    if (ly === 0 || lx === 0) return ramp[3];
    if (ly === 1) return ramp[0];
    if (ly === 7) return ramp[2];
    return n > 0.82 ? ramp[2] : ramp[1];
  }
  if (style === 'grass') {
    // Crisp vertical 2px grass tuft blades
    const tuft = hash2D(px >> 1, py >> 2, seed + 31);
    if (tuft > 0.76 && (py & 3) < 2) return ramp[0];
    if (tuft < 0.2 && (py & 3) >= 2) return ramp[2];
    return n > 0.62 ? mixRgb(ramp[1], ramp[0], 0.18) : ramp[1];
  }
  if (style === 'water') {
    const wave = Math.sin(px * 0.45 + (py >> 2) * 1.7);
    if (wave > 0.82 && (py % 5 === 1)) return ramp[0];
    return n > 0.55 ? ramp[1] : mixRgb(ramp[1], ramp[2], 0.22);
  }
  // 'dirt' / 'sand'
  if (n > 0.9) return ramp[0];
  if (n < 0.12) return ramp[2];
  return ramp[1];
}

function evalDualGridInside(mask: number, u: number, v: number): number {
  // Smooth bilinear SDF across the 4 Dual-Grid corners with organic rounded corners!
  const tl = (mask & 1) ? 1 : 0;
  const tr = (mask & 2) ? 1 : 0;
  const bl = (mask & 4) ? 1 : 0;
  const br = (mask & 8) ? 1 : 0;
  const top = tl * (1 - u) + tr * u;
  const bot = bl * (1 - u) + br * u;
  return top * (1 - v) + bot * v;
}

/**
 * Bake a 16-tile (`4x4` grid) Dual-Grid pixel-art tileset with rich surface micro-texture,
 * 1px sunlit/shaded transition bevels, optional edge extrusion, and 3x3 Sobel normal map for `@holtjs/stage`.
 */
export function bakePixelDualGridSheet(spec: PixelDualGridSpec): BakedPixelTileset {
  const ts = Math.max(8, Math.floor(spec.tileSize ?? 32));
  const extrude = Math.max(0, Math.floor(spec.extrude ?? 0));
  const stride = ts + extrude * 2;
  const cols = 4, rows = 4;
  const width = stride * cols, height = stride * rows;
  const canvas = new PixelCanvas(width, height);
  const ramp = derivePixelRamp(spec.baseColor);
  const bgRgb = spec.backgroundColor ? parseHexRgb(spec.backgroundColor) : null;
  const style = spec.style ?? 'grass';
  const seed = spec.seed ?? 1337;
  const frames: Array<{ index: number; mask: number; x: number; y: number; w: number; h: number }> = [];

  for (let mask = 0; mask < 16; mask++) {
    const ox = (mask % cols) * stride + extrude;
    const oy = Math.floor(mask / cols) * stride + extrude;
    frames.push({ index: mask, mask, x: ox, y: oy, w: ts, h: ts });

    for (let ly = 0; ly < ts; ly++) {
      const v = (ly + 0.5) / ts;
      for (let lx = 0; lx < ts; lx++) {
        const u = (lx + 0.5) / ts;
        const jitter = (hash2D(lx, ly, seed + mask * 7) - 0.5) * 0.06;
        const f = evalDualGridInside(mask, u, v) + jitter;
        if (f >= 0.5) {
          // Check neighbor SDF to paint a crisp 1px edge bevel & dark border lip!
          const fUp = evalDualGridInside(mask, u, Math.max(0, v - 1.2 / ts));
          const fDn = evalDualGridInside(mask, u, Math.min(1, v + 1.2 / ts));
          const fLf = evalDualGridInside(mask, Math.max(0, u - 1.2 / ts), v);
          const fRt = evalDualGridInside(mask, Math.min(1, u + 1.2 / ts), v);
          if (fDn < 0.5 || fRt < 0.5) {
            canvas.setPixel(ox + lx, oy + ly, ramp[3], 255);
          } else if (fUp < 0.5 || fLf < 0.5) {
            canvas.setPixel(ox + lx, oy + ly, ramp[0], 255);
          } else {
            canvas.setPixel(ox + lx, oy + ly, sampleStyleTexel(style, lx, ly, ramp, seed), 255);
          }
        } else if (bgRgb) {
          canvas.setPixel(ox + lx, oy + ly, bgRgb, 255);
        }
      }
    }

    if (extrude > 0) {
      const buf = canvas.rgba;
      const rowBytes = ts * 4;
      const topSrc = (oy * width + ox) * 4;
      const botSrc = ((oy + ts - 1) * width + ox) * 4;
      for (let e = 1; e <= extrude; e++) {
        buf.set(buf.subarray(topSrc, topSrc + rowBytes), ((oy - e) * width + ox) * 4);
        buf.set(buf.subarray(botSrc, botSrc + rowBytes), ((oy + ts - 1 + e) * width + ox) * 4);
      }
      for (let ry = oy - extrude; ry < oy + ts + extrude; ry++) {
        const leftSrc = (ry * width + ox) * 4;
        const rightSrc = (ry * width + ox + ts - 1) * 4;
        for (let e = 1; e <= extrude; e++) {
          const lDst = leftSrc - e * 4;
          buf[lDst] = buf[leftSrc];
          buf[lDst + 1] = buf[leftSrc + 1];
          buf[lDst + 2] = buf[leftSrc + 2];
          buf[lDst + 3] = buf[leftSrc + 3];
          const rDst = rightSrc + e * 4;
          buf[rDst] = buf[rightSrc];
          buf[rDst + 1] = buf[rightSrc + 1];
          buf[rDst + 2] = buf[rightSrc + 2];
          buf[rDst + 3] = buf[rightSrc + 3];
        }
      }
    }
  }

  const normalRgba = spec.bakeNormals !== false
    ? bakeNormalMapRgba(canvas.rgba, width, height, { strength: spec.normalStrength ?? 2.6 })
    : undefined;

  return {
    id: spec.id,
    width,
    height,
    tileSize: ts,
    columns: cols,
    rows,
    tileCount: 16,
    rgba: canvas.rgba,
    ...(normalRgba ? { normalRgba } : {}),
    frames,
  };
}

/**
 * Bake a 47-tile (`8x6` grid) Blob autotile spritesheet for stone graveyard walls, wrought-iron fences,
 * or wooden palisades with top cap highlights, front-face masonry, and paired normal map.
 */
export function bakePixelBlob47Sheet(spec: PixelBlob47Spec): BakedPixelTileset {
  const ts = Math.max(12, Math.floor(spec.tileSize ?? 32));
  const cols = 8, rows = 6;
  const width = ts * cols, height = ts * rows;
  const canvas = new PixelCanvas(width, height);
  const capRamp = derivePixelRamp(spec.capColor);
  const faceRamp = derivePixelRamp(spec.faceColor ?? rgbShiftDarker(spec.capColor));
  const style = spec.style ?? 'stone_wall';
  const seed = spec.seed ?? 2026;
  const frames: Array<{ index: number; mask: number; x: number; y: number; w: number; h: number }> = [];

  const half = ts * 0.5;
  const barHalf = style === 'iron_fence' ? Math.max(2, Math.round(ts * 0.12)) : Math.max(4, Math.round(ts * 0.24));

  for (let idx = 0; idx < BLOB47_CANONICAL_MASKS.length; idx++) {
    const mask = BLOB47_CANONICAL_MASKS[idx];
    const ox = (idx % cols) * ts;
    const oy = Math.floor(idx / cols) * ts;
    frames.push({ index: idx, mask, x: ox, y: oy, w: ts, h: ts });

    const n = (mask & 1) !== 0, e = (mask & 4) !== 0, s = (mask & 16) !== 0, w = (mask & 64) !== 0;
    const tile = new PixelCanvas(ts, ts);

    // Center pillar / wall core
    tile.fillRect(half - barHalf, half - barHalf, barHalf * 2, barHalf * 2, capRamp[1]);
    if (n) tile.fillRect(half - barHalf, 0, barHalf * 2, half, capRamp[1]);
    if (s) tile.fillRect(half - barHalf, half, barHalf * 2, half, capRamp[1]);
    if (w) tile.fillRect(0, half - barHalf, half, barHalf * 2, capRamp[1]);
    if (e) tile.fillRect(half, half - barHalf, half, barHalf * 2, capRamp[1]);

    // Front elevation skirt where southern neighbor is open (oblique 2.5D depth!)
    const skirtH = Math.max(3, Math.round(ts * 0.22));
    for (let y = 0; y < ts - 1; y++) {
      for (let x = 0; x < ts; x++) {
        const a = tile.getPixel(x, y)[3];
        const aBelow = tile.getPixel(x, y + 1)[3];
        if (a > 0 && y > 0 && tile.getPixel(x, y - 1)[3] === 0) {
          tile.setPixel(x, y, capRamp[0]); // sunlit top edge
        } else if (a > 0 && aBelow === 0) {
          for (let sy = 1; sy <= skirtH && y + sy < ts; sy++) {
            const brick = ((x + sy * 3) % 6 === 0) ? faceRamp[2] : faceRamp[1];
            tile.setPixel(x, y + sy, sy === skirtH ? faceRamp[3] : brick);
          }
        } else if (a > 0 && hash2D(x, y, seed + idx) > 0.82) {
          tile.setPixel(x, y, capRamp[2]);
        }
      }
    }

    // Iron fence vertical finials
    if (style === 'iron_fence') {
      for (let sx = 3; sx < ts - 2; sx += 6) {
        if (w && sx < half - barHalf || e && sx > half + barHalf) {
          tile.drawLine(sx, half - barHalf - 4, sx, half + barHalf + 2, capRamp[0]);
        }
      }
    }

    tile.addSelectiveOutline(capRamp[3]);
    canvas.blit(tile, ox, oy);
  }

  const normalRgba = spec.bakeNormals !== false
    ? bakeNormalMapRgba(canvas.rgba, width, height, { strength: 2.8 })
    : undefined;

  return {
    id: spec.id,
    width,
    height,
    tileSize: ts,
    columns: cols,
    rows,
    tileCount: BLOB47_CANONICAL_MASKS.length,
    rgba: canvas.rgba,
    ...(normalRgba ? { normalRgba } : {}),
    frames,
  };
}

function rgbShiftDarker(hex: string): string {
  const c = mixRgb(parseHexRgb(hex), [28, 22, 36], 0.32);
  const h = (n: number) => c[n].toString(16).padStart(2, '0');
  return `#${h(0)}${h(1)}${h(2)}`;
}
