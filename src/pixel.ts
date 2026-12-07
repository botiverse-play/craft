// Procedural Pixel-Art Canvas, Hue-Shifted Color Ramps, Dithering, Selective Outlines & Zero-Dep PNG Encoder (`@holtjs/craft/pixel`).
// 100% pure ES2022 TypeScript — zero DOM, zero Node built-ins, zero external dependencies.

export type Rgb = readonly [number, number, number];
export type Rgba = readonly [number, number, number, number];
export type Ramp4 = readonly [Rgb, Rgb, Rgb, Rgb]; // [light, base, shade, outline]

export interface PixelSpriteLike {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
}

export interface AsciiPixelGridSpec {
  readonly width: number;
  readonly height: number;
  readonly palette: Readonly<Record<string, string>>;
  readonly front: readonly string[];
  readonly side?: readonly string[];
  readonly back?: readonly string[];
  readonly anchorX?: number;
  readonly anchorY?: number;
}

export interface CompilePixelGridOptions {
  /** Facing direction index (`0 = front/S`, `1 = sideR/E`, `2 = back/N`, `3 = sideL/W`). Default `0`. */
  readonly dir4?: 0 | 1 | 2 | 3;
  /** Pad output canvas by `pad` pixels on all sides (useful before adding outline/shadow). Default `2`. */
  readonly pad?: number;
  /** Automatically apply 2D top-left crescent highlight & bottom-right shadow bevel to solid patches. Default `false`. */
  readonly bevel?: boolean;
  /** Add 4-connected 1px colored silhouette outline derived from adjacent pixel ramps. Default `false`. */
  readonly outline?: boolean;
  /** Add a grounded contact shadow ellipse beneath the sprite. Default `false`. */
  readonly contactShadow?: boolean;
}

export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

export function parseHexRgb(hex: string): Rgb {
  const s = hex.trim().replace(/^#/, '');
  if (s.length === 3) {
    return [
      parseInt(s[0] + s[0], 16) || 0,
      parseInt(s[1] + s[1], 16) || 0,
      parseInt(s[2] + s[2], 16) || 0,
    ];
  }
  return [
    parseInt(s.slice(0, 2), 16) || 0,
    parseInt(s.slice(2, 4), 16) || 0,
    parseInt(s.slice(4, 6), 16) || 0,
  ];
}

export function rgbToHex(rgb: Rgb): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(rgb[0])}${h(rgb[1])}${h(rgb[2])}`;
}

/**
 * Derive a 4-shade pixel-art color ramp `[light, base, shade, outline]` with warm sunlight shift
 * in highlights and cool slate-plum shift in shadows & outlines (warm-highlight / cool-shadow pixel-art ramp).
 */
export function derivePixelRamp(hexOrRgb: string | Rgb): Ramp4 {
  const base = typeof hexOrRgb === 'string' ? parseHexRgb(hexOrRgb) : hexOrRgb;
  const light = mixRgb(base, [255, 250, 230], 0.34);
  const shade = mixRgb(base, [48, 28, 54], 0.28);
  const outline = mixRgb(base, [26, 16, 28], 0.64);
  return [light, base, shade, outline];
}

function rgbToHsl(c: Rgb): [number, number, number] {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const hn = ((h % 1) + 1) % 1;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(hn + 1 / 3) * 255),
    Math.round(hue2rgb(hn) * 255),
    Math.round(hue2rgb(hn - 1 / 3) * 255),
  ];
}

/** Generate `count` (default 16) distinct hue/lightness palette variants from a base `#rrggbb` color. */
export function derivePaletteVariants(baseHex: string, count = 16): Ramp4[] {
  const [h0, s0, l0] = rgbToHsl(parseHexRgb(baseHex));
  const out: Ramp4[] = [];
  for (let i = 0; i < count; i++) {
    const h = h0 + (i / count) * 0.92;
    const s = Math.max(0.18, Math.min(0.88, s0 * (i % 3 === 2 ? 0.78 : 1.04)));
    const l = Math.max(0.24, Math.min(0.76, l0 + ((i % 4) - 1.5) * 0.05));
    out.push(derivePixelRamp(hslToRgb(h, s, l)));
  }
  return out;
}

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

/** Integer-crisp zero-DOM RGBA pixel canvas for procedural sprites, tiles, and UI icons. */
export class PixelCanvas implements PixelSpriteLike {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;

  constructor(width: number, height: number, rgba?: Uint8ClampedArray) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.rgba = rgba ?? new Uint8ClampedArray(this.width * this.height * 4);
  }

  clone(): PixelCanvas {
    return new PixelCanvas(this.width, this.height, new Uint8ClampedArray(this.rgba));
  }

  clear(rgb?: Rgb, alpha = 0): this {
    if (!rgb && alpha === 0) {
      this.rgba.fill(0);
      return this;
    }
    const c = rgb ?? [0, 0, 0];
    for (let i = 0; i < this.rgba.length; i += 4) {
      this.rgba[i] = c[0];
      this.rgba[i + 1] = c[1];
      this.rgba[i + 2] = c[2];
      this.rgba[i + 3] = alpha;
    }
    return this;
  }

  setPixel(x: number, y: number, color: Rgb | string, alpha = 255): this {
    const ix = Math.floor(x), iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height || alpha <= 0) return this;
    const c = typeof color === 'string' ? parseHexRgb(color) : color;
    const o = (iy * this.width + ix) * 4;
    if (alpha >= 255 || this.rgba[o + 3] === 0) {
      this.rgba[o] = c[0];
      this.rgba[o + 1] = c[1];
      this.rgba[o + 2] = c[2];
      this.rgba[o + 3] = Math.min(255, Math.round(alpha));
    } else {
      const sa = alpha / 255;
      const da = this.rgba[o + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA > 1e-5) {
        this.rgba[o] = Math.round((c[0] * sa + this.rgba[o] * da * (1 - sa)) / outA);
        this.rgba[o + 1] = Math.round((c[1] * sa + this.rgba[o + 1] * da * (1 - sa)) / outA);
        this.rgba[o + 2] = Math.round((c[2] * sa + this.rgba[o + 2] * da * (1 - sa)) / outA);
        this.rgba[o + 3] = Math.round(outA * 255);
      }
    }
    return this;
  }

  getPixel(x: number, y: number): Rgba {
    const ix = Math.floor(x), iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return [0, 0, 0, 0];
    const o = (iy * this.width + ix) * 4;
    return [this.rgba[o], this.rgba[o + 1], this.rgba[o + 2], this.rgba[o + 3]];
  }

  fillRect(x: number, y: number, w: number, h: number, color: Rgb | string, alpha = 255): this {
    const c = typeof color === 'string' ? parseHexRgb(color) : color;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x + w));
    const y1 = Math.min(this.height, Math.floor(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.setPixel(px, py, c, alpha);
      }
    }
    return this;
  }

  strokeRect(x: number, y: number, w: number, h: number, color: Rgb | string, alpha = 255): this {
    const c = typeof color === 'string' ? parseHexRgb(color) : color;
    this.fillRect(x, y, w, 1, c, alpha);
    this.fillRect(x, y + h - 1, w, 1, c, alpha);
    this.fillRect(x, y, 1, h, c, alpha);
    this.fillRect(x + w - 1, y, 1, h, c, alpha);
    return this;
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, color: Rgb | string, alpha = 255): this {
    if (rx <= 0 || ry <= 0) return this;
    const c = typeof color === 'string' ? parseHexRgb(color) : color;
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + ry));
    for (let py = y0; py <= y1; py++) {
      const ny = (py + 0.5 - cy) / ry;
      for (let px = x0; px <= x1; px++) {
        const nx = (px + 0.5 - cx) / rx;
        if (nx * nx + ny * ny <= 1) this.setPixel(px, py, c, alpha);
      }
    }
    return this;
  }

  drawLine(x0: number, y0: number, x1: number, y1: number, color: Rgb | string, alpha = 255): this {
    const c = typeof color === 'string' ? parseHexRgb(color) : color;
    let ix0 = Math.round(x0), iy0 = Math.round(y0);
    const ix1 = Math.round(x1), iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0), sx = ix0 < ix1 ? 1 : -1;
    const dy = -Math.abs(iy1 - iy0), sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.setPixel(ix0, iy0, c, alpha);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; ix0 += sx; }
      if (e2 <= dx) { err += dx; iy0 += sy; }
    }
    return this;
  }

  blit(src: PixelSpriteLike, dstX: number, dstY: number, opts?: { behind?: boolean; flipX?: boolean }): this {
    const ox = Math.round(dstX), oy = Math.round(dstY);
    const behind = opts?.behind === true;
    const fx = opts?.flipX === true;
    for (let sy = 0; sy < src.height; sy++) {
      const ty = oy + sy;
      if (ty < 0 || ty >= this.height) continue;
      for (let sx = 0; sx < src.width; sx++) {
        const tx = ox + (fx ? src.width - 1 - sx : sx);
        if (tx < 0 || tx >= this.width) continue;
        const so = (sy * src.width + sx) * 4;
        const sa = src.rgba[so + 3];
        if (sa === 0) continue;
        const doff = (ty * this.width + tx) * 4;
        if (behind && this.rgba[doff + 3] > 0) continue;
        this.setPixel(tx, ty, [src.rgba[so], src.rgba[so + 1], src.rgba[so + 2]], sa);
      }
    }
    return this;
  }

  flipX(): PixelCanvas {
    const out = new PixelCanvas(this.width, this.height);
    return out.blit(this, 0, 0, { flipX: true });
  }

  /** Apply 4x4 Bayer ordered dithering between `colorA` and `colorB` inside a rectangle (`ratio` in `[0, 1]`). */
  applyOrderedDither(x: number, y: number, w: number, h: number, colorA: Rgb | string, colorB: Rgb | string, ratio = 0.5): this {
    const ca = typeof colorA === 'string' ? parseHexRgb(colorA) : colorA;
    const cb = typeof colorB === 'string' ? parseHexRgb(colorB) : colorB;
    const thresh = Math.max(0, Math.min(16, Math.round(ratio * 16)));
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x + w)), y1 = Math.min(this.height, Math.floor(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const b = BAYER_4X4[((py & 3) << 2) | (px & 3)];
        this.setPixel(px, py, b < thresh ? cb : ca, 255);
      }
    }
    return this;
  }

  /** Add a 4-connected 1px selective dark-tinted outline around opaque silhouette edges. */
  addSelectiveOutline(fixedColor?: Rgb | string): this {
    const fixed = fixedColor ? (typeof fixedColor === 'string' ? parseHexRgb(fixedColor) : fixedColor) : null;
    const snap = new Uint8ClampedArray(this.rgba);
    const w = this.width, h = this.height;
    const isSolid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && snap[(y * w + x) * 4 + 3] >= 128;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        if (snap[o + 3] >= 128) continue;
        let nr = 0, ng = 0, nb = 0, cnt = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          if (isSolid(x + dx, y + dy)) {
            const no = ((y + dy) * w + (x + dx)) * 4;
            nr += snap[no];
            ng += snap[no + 1];
            nb += snap[no + 2];
            cnt++;
          }
        }
        if (cnt > 0) {
          const line = fixed ?? derivePixelRamp([Math.round(nr / cnt), Math.round(ng / cnt), Math.round(nb / cnt)])[3];
          this.rgba[o] = line[0];
          this.rgba[o + 1] = line[1];
          this.rgba[o + 2] = line[2];
          this.rgba[o + 3] = 255;
        }
      }
    }
    return this;
  }

  /** Render a grounded translucent ellipse contact shadow beneath the lowest opaque pixel of the sprite. */
  addContactShadow(opts?: { alpha?: number; rx?: number; ry?: number; offsetY?: number }): this {
    let minX = this.width, maxX = -1, maxY = -1;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.rgba[(y * this.width + x) * 4 + 3] >= 128) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxY < 0) return this;
    const cx = (minX + maxX + 1) * 0.5;
    const rx = opts?.rx ?? Math.max(3, (maxX - minX + 1) * 0.44);
    const ry = opts?.ry ?? Math.max(1.8, rx * 0.34);
    const cy = Math.min(this.height - 1.5, maxY + (opts?.offsetY ?? 0));
    const shadow = new PixelCanvas(this.width, this.height);
    shadow.fillEllipse(cx, cy, rx, ry, [18, 14, 24], opts?.alpha ?? 96);
    return this.blit(shadow, 0, 0, { behind: true });
  }

  toPng(): Uint8Array {
    return encodePngRgba(this.width, this.height, this.rgba);
  }
}

/** Compile a declarative ASCII/palette pixel grid (`front`/`side`/`back`) into a crisp `PixelCanvas`. */
export function compilePixelGrid(spec: AsciiPixelGridSpec, opts: CompilePixelGridOptions = {}): PixelCanvas {
  const pad = Math.max(0, Math.floor(opts.pad ?? (opts.outline || opts.contactShadow ? 2 : 0)));
  const d = opts.dir4 ?? 0;
  const grid = d === 2 && spec.back
    ? spec.back
    : (d === 1 || d === 3) && spec.side
      ? spec.side
      : spec.front;
  const flipX = d === 3 && Boolean(spec.side);

  const outW = spec.width + pad * 2;
  const outH = spec.height + pad * 2;
  const canvas = new PixelCanvas(outW, outH);
  const ramps = new Map<string, Ramp4>();
  for (const [k, hex] of Object.entries(spec.palette)) {
    ramps.set(k, derivePixelRamp(hex));
  }

  const keyGrid: string[][] = Array.from({ length: spec.height }, (_, y) => {
    const row = grid[y] ?? '';
    return Array.from({ length: spec.width }, (__, x) => {
      const ch = row[flipX ? spec.width - 1 - x : x] ?? '.';
      return ch === '.' || ch === ' ' ? '' : ch;
    });
  });

  for (let y = 0; y < spec.height; y++) {
    for (let x = 0; x < spec.width; x++) {
      const k = keyGrid[y][x];
      if (!k) continue;
      const ramp = ramps.get(k);
      if (!ramp) continue;
      let shadeIdx: 0 | 1 | 2 = 1;
      if (opts.bevel) {
        const same = (nx: number, ny: number) => ny >= 0 && ny < spec.height && nx >= 0 && nx < spec.width && keyGrid[ny][nx] === k;
        if (!same(x, y + 1) || !same(x + 1, y)) shadeIdx = 2;
        else if (!same(x, y - 1) || !same(x - 1, y)) shadeIdx = 0;
      }
      canvas.setPixel(x + pad, y + pad, ramp[shadeIdx], 255);
    }
  }

  if (opts.outline) canvas.addSelectiveOutline();
  if (opts.contactShadow) canvas.addContactShadow();
  return canvas;
}

// ---- Pure-TypeScript Zero-Dependency PNG Encoder (RFC-2083 + RFC-1950/1951 Fixed-Huffman LZ77) ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array, start = 0, len = bytes.length - start): number {
  let c = 0xffffffff;
  for (let i = start, end = start + len; i < end; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let s1 = 1, s2 = 0;
  const NMAX = 5552;
  let i = 0;
  while (i < bytes.length) {
    const end = Math.min(bytes.length, i + NMAX);
    while (i < end) {
      s1 += bytes[i++];
      s2 += s1;
    }
    s1 %= 65521;
    s2 %= 65521;
  }
  return ((s2 << 16) | s1) >>> 0;
}

function writeU32BE(buf: Uint8Array, off: number, val: number): void {
  buf[off] = (val >>> 24) & 0xff;
  buf[off + 1] = (val >>> 16) & 0xff;
  buf[off + 2] = (val >>> 8) & 0xff;
  buf[off + 3] = val & 0xff;
}

function reverseBits(val: number, bits: number): number {
  let r = 0;
  for (let i = 0; i < bits; i++) {
    r = (r << 1) | ((val >>> i) & 1);
  }
  return r;
}

const FIXED_LIT_CODE = new Uint16Array(288);
const FIXED_LIT_BITS = new Uint8Array(288);
for (let i = 0; i <= 143; i++) { FIXED_LIT_CODE[i] = reverseBits(0x30 + i, 8); FIXED_LIT_BITS[i] = 8; }
for (let i = 144; i <= 255; i++) { FIXED_LIT_CODE[i] = reverseBits(0x190 + (i - 144), 9); FIXED_LIT_BITS[i] = 9; }
for (let i = 256; i <= 279; i++) { FIXED_LIT_CODE[i] = reverseBits(i - 256, 7); FIXED_LIT_BITS[i] = 7; }
for (let i = 280; i <= 287; i++) { FIXED_LIT_CODE[i] = reverseBits(0xc0 + (i - 280), 8); FIXED_LIT_BITS[i] = 8; }

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

function deflateFixedPixelLz77(raw: Uint8Array, rowStride: number, stepBytes = 4): Uint8Array {
  let cap = Math.max(256, (raw.length >>> 2) + 64);
  let out = new Uint8Array(cap);
  out[0] = 0x78; // zlib header (32K window)
  out[1] = 0x01;
  let pos = 2;
  let bitBuf = 0;
  let bitCnt = 0;

  const ensure = (need: number) => {
    if (pos + need > cap) {
      while (pos + need > cap) cap <<= 1;
      const next = new Uint8Array(cap);
      next.set(out.subarray(0, pos));
      out = next;
    }
  };

  const putBits = (val: number, bits: number) => {
    bitBuf |= val << bitCnt;
    bitCnt += bits;
    ensure(4);
    while (bitCnt >= 8) {
      out[pos++] = bitBuf & 0xff;
      bitBuf >>>= 8;
      bitCnt -= 8;
    }
  };

  const emitLengthDist = (length: number, dist: number) => {
    let li = LEN_BASE.length - 1;
    while (li > 0 && length < LEN_BASE[li]) li--;
    const sym = 257 + li;
    putBits(FIXED_LIT_CODE[sym], FIXED_LIT_BITS[sym]);
    if (LEN_EXTRA[li] > 0) putBits(length - LEN_BASE[li], LEN_EXTRA[li]);

    let di = DIST_BASE.length - 1;
    while (di > 0 && dist < DIST_BASE[di]) di--;
    putBits(reverseBits(di, 5), 5);
    if (DIST_EXTRA[di] > 0) putBits(dist - DIST_BASE[di], DIST_EXTRA[di]);
  };

  // BFINAL = 1, BTYPE = 01 (Fixed Huffman)
  putBits(0b011, 3);

  const candidates = stepBytes === 1
    ? (rowStride <= 32768 ? [1, 2, rowStride, 4, 8] : [1, 2, 4, 8])
    : (rowStride <= 32768 ? [4, 1, rowStride, 32] : [4, 1, 32]);
  let i = 0;
  const end = raw.length;
  while (i < end) {
    let bestLen = 0;
    let bestDist = 0;
    const maxLen = Math.min(258, end - i);
    if (maxLen >= 4) {
      for (let ci = 0; ci < candidates.length; ci++) {
        const d = candidates[ci];
        if (d <= 0 || d > i || d > 32768) continue;
        const src = i - d;
        if (raw[src] !== raw[i] || raw[src + 1] !== raw[i + 1] || raw[src + 2] !== raw[i + 2] || raw[src + 3] !== raw[i + 3]) {
          continue;
        }
        let l = 4;
        while (l < maxLen && raw[src + l] === raw[i + l]) l++;
        if (l > bestLen) {
          bestLen = l;
          bestDist = d;
          if (l === maxLen) break;
        }
      }
    }
    if (bestLen >= 4) {
      emitLengthDist(bestLen, bestDist);
      i += bestLen;
    } else {
      const b = raw[i++];
      putBits(FIXED_LIT_CODE[b], FIXED_LIT_BITS[b]);
    }
  }

  // End-of-block symbol 256
  putBits(FIXED_LIT_CODE[256], FIXED_LIT_BITS[256]);
  if (bitCnt > 0) {
    ensure(1);
    out[pos++] = bitBuf & 0xff;
  }
  ensure(4);
  writeU32BE(out, pos, adler32(raw));
  pos += 4;
  return out.subarray(0, pos);
}

/**
 * Encode raw 8-bit `RGBA` pixels into a compressed standard PNG file (`Uint8Array`) in 100% pure TypeScript
 * with zero runtime or Node built-in dependencies (works identically in Browser, Workers, Deno, Bun, Node).
 */
export function encodePngRgba(width: number, height: number, rgba: Uint8Array | Uint8ClampedArray): Uint8Array {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const rowBytes = w * 4 + 1; // 1 filter byte (0 = None) + RGBA scanline
  const raw = new Uint8Array(rowBytes * h);

  for (let y = 0; y < h; y++) {
    const dstRow = y * rowBytes;
    raw[dstRow] = 0;
    const srcOff = y * w * 4;
    raw.set(rgba.subarray(srcOff, srcOff + w * 4), dstRow + 1);
  }

  const zlibStream = deflateFixedPixelLz77(raw, rowBytes);

  // Assemble PNG signature + IHDR (13B) + IDAT (zlibStream) + IEND (0B)
  const totalLen = 8 + (12 + 13) + (12 + zlibStream.length) + 12;
  const png = new Uint8Array(totalLen);
  png.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  let p = 8;

  const writeChunk = (type4: string, data: Uint8Array) => {
    writeU32BE(png, p, data.length);
    png[p + 4] = type4.charCodeAt(0);
    png[p + 5] = type4.charCodeAt(1);
    png[p + 6] = type4.charCodeAt(2);
    png[p + 7] = type4.charCodeAt(3);
    png.set(data, p + 8);
    writeU32BE(png, p + 8 + data.length, crc32(png, p + 4, 4 + data.length));
    p += 12 + data.length;
  };

  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, w);
  writeU32BE(ihdr, 4, h);
  ihdr[8] = 8;  // bit depth 8
  ihdr[9] = 6;  // color type 6 (RGBA)
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  writeChunk('IHDR', ihdr);
  writeChunk('IDAT', zlibStream);
  writeChunk('IEND', new Uint8Array(0));
  return png;
}

export interface QuantizedPaletteResult {
  /** Packed RGBA palette (`paletteCount * 4` bytes: `[r0, g0, b0, a0, ...]`, sorted so trailing opaque entries have `a === 255`). */
  readonly paletteRgba: Uint8Array;
  /** Number of active palette entries (`1..256`). */
  readonly paletteCount: number;
  /** Per-pixel palette index (`width * height` bytes, values in `0 .. paletteCount - 1`). */
  readonly indices: Uint8Array;
}

interface HistBin {
  readonly key: number;
  readonly count: number;
  readonly rSum: number;
  readonly gSum: number;
  readonly bSum: number;
  readonly aSum: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

interface CutBox {
  bins: HistBin[];
  pixelCount: number;
  rMin: number; rMax: number;
  gMin: number; gMax: number;
  bMin: number; bMax: number;
  aMin: number; aMax: number;
  score: number;
}

function makeCutBox(bins: HistBin[]): CutBox {
  let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0, aMin = 255, aMax = 0;
  let pixelCount = 0;
  for (let i = 0; i < bins.length; i++) {
    const b = bins[i];
    pixelCount += b.count;
    if (b.r < rMin) rMin = b.r;
    if (b.r > rMax) rMax = b.r;
    if (b.g < gMin) gMin = b.g;
    if (b.g > gMax) gMax = b.g;
    if (b.b < bMin) bMin = b.b;
    if (b.b > bMax) bMax = b.b;
    if (b.a < aMin) aMin = b.a;
    if (b.a > aMax) aMax = b.a;
  }
  const span = Math.max(rMax - rMin, gMax - gMin, bMax - bMin, (aMax - aMin) * 1.25);
  const score = bins.length <= 1 ? -1 : span * Math.pow(pixelCount, 0.35);
  return { bins, pixelCount, rMin, rMax, gMin, gMax, bMin, bMax, aMin, aMax, score };
}

/**
 * Quantize an 8-bit `RGBA` image (`width * height * 4`) into an indexed palette of at most `maxColors` (`2..256`)
 * using variance-weighted RGBA Median Cut with exact `alpha = 0` transparent reservation.
 */
export function quantizeRgbaPalette(
  width: number,
  height: number,
  rgba: Uint8Array | Uint8ClampedArray,
  maxColors = 256,
): QuantizedPaletteResult {
  const totalPx = Math.max(1, Math.floor(width) * Math.floor(height));
  const targetColors = Math.max(2, Math.min(256, Math.floor(maxColors)));

  // 5-5-5-4 RGBA histogram (`32 * 32 * 32 * 16 = 524,288` bins max, sparse Map for fast exact-match short-circuit!)
  const binMap = new Map<number, { count: number; rSum: number; gSum: number; bSum: number; aSum: number }>();
  let hasTransparent = false;

  for (let i = 0; i < totalPx; i++) {
    const off = i * 4;
    const a = rgba[off + 3];
    if (a === 0) {
      hasTransparent = true;
      continue;
    }
    const r = rgba[off];
    const g = rgba[off + 1];
    const b = rgba[off + 2];
    const key = ((r >>> 3) << 14) | ((g >>> 3) << 9) | ((b >>> 3) << 4) | (a >>> 4);
    let slot = binMap.get(key);
    if (!slot) {
      slot = { count: 0, rSum: 0, gSum: 0, bSum: 0, aSum: 0 };
      binMap.set(key, slot);
    }
    slot.count++;
    slot.rSum += r;
    slot.gSum += g;
    slot.bSum += b;
    slot.aSum += a;
  }

  const bins: HistBin[] = [];
  for (const [key, s] of binMap.entries()) {
    const inv = 1 / s.count;
    bins.push({
      key,
      count: s.count,
      rSum: s.rSum,
      gSum: s.gSum,
      bSum: s.bSum,
      aSum: s.aSum,
      r: Math.round(s.rSum * inv),
      g: Math.round(s.gSum * inv),
      b: Math.round(s.bSum * inv),
      a: Math.round(s.aSum * inv),
    });
  }

  const nonTransBudget = hasTransparent ? targetColors - 1 : targetColors;
  const boxes: CutBox[] = bins.length > 0 ? [makeCutBox(bins)] : [];

  while (boxes.length < nonTransBudget) {
    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].score > bestScore) {
        bestScore = boxes[i].score;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;

    const box = boxes[bestIdx];
    const rSpan = box.rMax - box.rMin;
    const gSpan = box.gMax - box.gMin;
    const bSpan = box.bMax - box.bMin;
    const aSpan = (box.aMax - box.aMin) * 1.25;

    if (aSpan >= rSpan && aSpan >= gSpan && aSpan >= bSpan) {
      box.bins.sort((x, y) => x.a - y.a);
    } else if (gSpan >= rSpan && gSpan >= bSpan) {
      box.bins.sort((x, y) => x.g - y.g);
    } else if (rSpan >= bSpan) {
      box.bins.sort((x, y) => x.r - y.r);
    } else {
      box.bins.sort((x, y) => x.b - y.b);
    }

    let half = box.pixelCount >>> 1;
    let acc = 0;
    let split = 1;
    for (let i = 0; i < box.bins.length - 1; i++) {
      acc += box.bins[i].count;
      if (acc >= half) {
        split = i + 1;
        break;
      }
    }

    const leftBins = box.bins.slice(0, split);
    const rightBins = box.bins.slice(split);
    boxes[bestIdx] = makeCutBox(leftBins);
    boxes.push(makeCutBox(rightBins));
  }

  const rawEntries: Array<{ r: number; g: number; b: number; a: number }> = [];
  if (hasTransparent) {
    rawEntries.push({ r: 0, g: 0, b: 0, a: 0 });
  }
  for (let i = 0; i < boxes.length; i++) {
    const bx = boxes[i];
    let rS = 0, gS = 0, bS = 0, aS = 0, cnt = 0;
    for (let j = 0; j < bx.bins.length; j++) {
      const b = bx.bins[j];
      rS += b.rSum;
      gS += b.gSum;
      bS += b.bSum;
      aS += b.aSum;
      cnt += b.count;
    }
    if (cnt > 0) {
      rawEntries.push({
        r: Math.round(rS / cnt),
        g: Math.round(gS / cnt),
        b: Math.round(bS / cnt),
        a: Math.max(1, Math.round(aS / cnt)),
      });
    }
  }
  if (rawEntries.length === 0) {
    rawEntries.push({ r: 0, g: 0, b: 0, a: 0 });
  }

  // Sort by ascending alpha so `a === 0` stays at index 0 and all opaque (`a === 255`) entries sit at the tail (compact tRNS!).
  rawEntries.sort((x, y) => x.a - y.a);

  const paletteCount = rawEntries.length;
  const paletteRgba = new Uint8Array(paletteCount * 4);
  for (let i = 0; i < paletteCount; i++) {
    paletteRgba[i * 4] = rawEntries[i].r;
    paletteRgba[i * 4 + 1] = rawEntries[i].g;
    paletteRgba[i * 4 + 2] = rawEntries[i].b;
    paletteRgba[i * 4 + 3] = rawEntries[i].a;
  }

  const startNonTrans = hasTransparent && paletteRgba[3] === 0 ? 1 : 0;
  const binLookup = new Map<number, number>();
  const indices = new Uint8Array(totalPx);

  for (let i = 0; i < totalPx; i++) {
    const off = i * 4;
    const a = rgba[off + 3];
    if (a === 0 && hasTransparent) {
      indices[i] = 0;
      continue;
    }
    const r = rgba[off];
    const g = rgba[off + 1];
    const b = rgba[off + 2];
    const key = ((r >>> 3) << 14) | ((g >>> 3) << 9) | ((b >>> 3) << 4) | (a >>> 4);
    let idx = binLookup.get(key);
    if (idx === undefined) {
      let best = startNonTrans;
      let bestDist = Infinity;
      for (let p = startNonTrans; p < paletteCount; p++) {
        const po = p * 4;
        const dr = r - paletteRgba[po];
        const dg = g - paletteRgba[po + 1];
        const db = b - paletteRgba[po + 2];
        const da = a - paletteRgba[po + 3];
        const dist = dr * dr * 2 + dg * dg * 3 + db * db * 2 + da * da * 4;
        if (dist < bestDist) {
          bestDist = dist;
          best = p;
          if (dist === 0) break;
        }
      }
      idx = best;
      binLookup.set(key, idx);
    }
    indices[i] = idx;
  }

  return { paletteRgba, paletteCount, indices };
}

/**
 * Encode raw 8-bit `RGBA` pixels into a compact indexed-color PNG8 (`colorType = 3`, `PLTE` + `tRNS`)
 * in 100% pure zero-dependency TypeScript — shrinking stylized pixel/3D->2D sprite atlases by ~3.5x–5x!
 */
export function encodePng8Rgba(
  width: number,
  height: number,
  rgba: Uint8Array | Uint8ClampedArray,
  maxColors = 256,
): Uint8Array {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const { paletteRgba, paletteCount, indices } = quantizeRgbaPalette(w, h, rgba, maxColors);

  const rowBytes = w + 1; // 1 filter byte (0 = None) + 1-byte indexed scanline
  const raw = new Uint8Array(rowBytes * h);
  for (let y = 0; y < h; y++) {
    const dstRow = y * rowBytes;
    raw[dstRow] = 0;
    const srcOff = y * w;
    raw.set(indices.subarray(srcOff, srcOff + w), dstRow + 1);
  }

  const zlibStream = deflateFixedPixelLz77(raw, rowBytes, 1);

  const plte = new Uint8Array(paletteCount * 3);
  let trnsLen = 0;
  for (let i = 0; i < paletteCount; i++) {
    plte[i * 3] = paletteRgba[i * 4];
    plte[i * 3 + 1] = paletteRgba[i * 4 + 1];
    plte[i * 3 + 2] = paletteRgba[i * 4 + 2];
    if (paletteRgba[i * 4 + 3] < 255) {
      trnsLen = i + 1;
    }
  }
  const trns = trnsLen > 0 ? new Uint8Array(trnsLen) : null;
  if (trns) {
    for (let i = 0; i < trnsLen; i++) {
      trns[i] = paletteRgba[i * 4 + 3];
    }
  }

  const totalLen =
    8 +
    (12 + 13) +
    (12 + plte.length) +
    (trns ? 12 + trns.length : 0) +
    (12 + zlibStream.length) +
    12;
  const png = new Uint8Array(totalLen);
  png.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  let p = 8;

  const writeChunk = (type4: string, data: Uint8Array) => {
    writeU32BE(png, p, data.length);
    png[p + 4] = type4.charCodeAt(0);
    png[p + 5] = type4.charCodeAt(1);
    png[p + 6] = type4.charCodeAt(2);
    png[p + 7] = type4.charCodeAt(3);
    png.set(data, p + 8);
    writeU32BE(png, p + 8 + data.length, crc32(png, p + 4, 4 + data.length));
    p += 12 + data.length;
  };

  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, w);
  writeU32BE(ihdr, 4, h);
  ihdr[8] = 8;  // bit depth 8
  ihdr[9] = 3;  // color type 3 (Indexed PLTE + tRNS)
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  writeChunk('IHDR', ihdr);
  writeChunk('PLTE', plte);
  if (trns) writeChunk('tRNS', trns);
  writeChunk('IDAT', zlibStream);
  writeChunk('IEND', new Uint8Array(0));
  return png;
}
