// Shelf Sprite & Normal-Map Atlas Packer with Stage Metadata (`@holtjs/craft/atlas`).
// 100% pure ES2022 TypeScript — zero DOM, zero external dependencies.

import { encodePngRgba, encodePng8Rgba, type PixelSpriteLike } from './pixel.ts';
import { bakeNormalMapRgba } from './tilemap.ts';

export interface AtlasInputItem {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
  /** Optional sub-frames inside this strip/grid (relative to item `(0, 0)`). */
  readonly subFrames?: ReadonlyArray<{
    readonly key: string;
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly pivotX?: number;
    readonly pivotY?: number;
  }>;
  readonly pivotX?: number;
  readonly pivotY?: number;
}

export interface PackedFrameRect {
  readonly key: string;
  readonly page?: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly pivotX: number;
  readonly pivotY: number;
}

export interface PackAtlasOptions {
  readonly maxWidth?: number; // default 1024
  readonly padding?: number;  // default 2 (prevents UV bleeding)
  /**
   * Per-side edge-texel extrusion into the padding gutter (`default = Math.floor(padding / 2)` = `1` when `padding = 2`).
   * Repeats each frame's outermost edge and corner texels outward so `FilterMode.LINEAR` rotated/scaled sprites never bleed transparent gutters.
   */
  readonly extrude?: number;
  readonly powerOfTwo?: boolean; // default false
  readonly bakeNormals?: boolean; // default true
}

export interface PackMultiAtlasOptions extends PackAtlasOptions {
  /** Maximum width per atlas page (`default = 4096`). */
  readonly maxWidth?: number;
  /** Maximum height per atlas page (`default = 4096`). */
  readonly maxHeight?: number;
}

export interface PackedSpriteAtlas {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
  readonly frames: Readonly<Record<string, PackedFrameRect>>;
  toPng(): Uint8Array;
  toPng8(maxColors?: number): Uint8Array;
  toNormalPng(): Uint8Array | null;
}

export interface PackedAtlasPage extends PixelSpriteLike {
  readonly page: number;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
  toPng(): Uint8Array;
  toPng8(maxColors?: number): Uint8Array;
  toNormalPng(): Uint8Array | null;
}

export interface PackedMultiSpriteAtlas {
  readonly pageCount: number;
  readonly pages: ReadonlyArray<PackedAtlasPage>;
  readonly frames: Readonly<Record<string, PackedFrameRect>>;
}

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/**
 * Repeat the outermost edge and corner texels of rectangle `(rx, ry, rw, rh)` outward by `extrude` pixels
 * inside an RGBA buffer `(bufW × bufH)` so bilinear filtering never bleeds transparent or adjacent-cell texels.
 */
export function extrudeRectRgba(
  buf: Uint8Array | Uint8ClampedArray,
  bufW: number,
  bufH: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  extrude: number,
): void {
  const ext = Math.max(0, Math.floor(extrude));
  if (ext <= 0 || rw <= 0 || rh <= 0) return;
  const rowBytes = rw * 4;
  const topSrc = (ry * bufW + rx) * 4;
  const botSrc = ((ry + rh - 1) * bufW + rx) * 4;
  for (let e = 1; e <= ext; e++) {
    if (ry - e >= 0) {
      buf.set(buf.subarray(topSrc, topSrc + rowBytes), ((ry - e) * bufW + rx) * 4);
    }
    if (ry + rh - 1 + e < bufH) {
      buf.set(buf.subarray(botSrc, botSrc + rowBytes), ((ry + rh - 1 + e) * bufW + rx) * 4);
    }
  }
  const yStart = Math.max(0, ry - ext);
  const yEnd = Math.min(bufH, ry + rh + ext);
  for (let cy = yStart; cy < yEnd; cy++) {
    const leftSrc = (cy * bufW + rx) * 4;
    const rightSrc = (cy * bufW + rx + rw - 1) * 4;
    for (let e = 1; e <= ext; e++) {
      if (rx - e >= 0) {
        const lDst = leftSrc - e * 4;
        buf[lDst] = buf[leftSrc];
        buf[lDst + 1] = buf[leftSrc + 1];
        buf[lDst + 2] = buf[leftSrc + 2];
        buf[lDst + 3] = buf[leftSrc + 3];
      }
      if (rx + rw - 1 + e < bufW) {
        const rDst = rightSrc + e * 4;
        buf[rDst] = buf[rightSrc];
        buf[rDst + 1] = buf[rightSrc + 1];
        buf[rDst + 2] = buf[rightSrc + 2];
        buf[rDst + 3] = buf[rightSrc + 3];
      }
    }
  }
}

/**
 * Pack multiple sprites, animation strips, or tilesets into one tight RGBA sprite atlas
 * (plus optional synchronized tangent-space normal-map atlas) with border padding and edge extrusion.
 */
export function packSpriteAtlas(items: readonly AtlasInputItem[], opts: PackAtlasOptions = {}): PackedSpriteAtlas {
  const rawPad = Math.max(0, Math.floor(opts.padding ?? 2));
  const extrude =
    opts.extrude !== undefined ? Math.max(0, Math.floor(opts.extrude)) : Math.floor(rawPad / 2);
  const pad = Math.max(rawPad, extrude * 2);
  const maxW = Math.max(64, Math.floor(opts.maxWidth ?? 1024));

  // Sort tallest-first for compact shelf packing
  const sorted = [...items].sort((a, b) => b.height - a.height || b.width - a.width);
  const placements: Array<{ item: AtlasInputItem; x: number; y: number }> = [];

  let curX = pad;
  let curY = pad;
  let rowH = 0;
  let usedW = pad * 2;

  for (const item of sorted) {
    if (curX + item.width + pad > maxW && curX > pad) {
      curX = pad;
      curY += rowH + pad;
      rowH = 0;
    }
    placements.push({ item, x: curX, y: curY });
    curX += item.width + pad;
    if (curX > usedW) usedW = curX;
    if (item.height > rowH) rowH = item.height;
  }

  const rawW = Math.max(1, usedW);
  const rawH = Math.max(1, curY + rowH + pad);
  const width = opts.powerOfTwo ? nextPow2(rawW) : rawW;
  const height = opts.powerOfTwo ? nextPow2(rawH) : rawH;

  const rgba = new Uint8ClampedArray(width * height * 4);
  const wantNormals = opts.bakeNormals !== false;
  const normalRgba = wantNormals ? new Uint8ClampedArray(width * height * 4) : undefined;
  const frames: Record<string, PackedFrameRect> = {};

  for (const { item, x, y } of placements) {
    const itemNorm = wantNormals
      ? (item.normalRgba ?? bakeNormalMapRgba(item.rgba, item.width, item.height))
      : undefined;

    for (let sy = 0; sy < item.height; sy++) {
      const srcOff = sy * item.width * 4;
      const dstOff = ((y + sy) * width + x) * 4;
      rgba.set(item.rgba.subarray(srcOff, srcOff + item.width * 4), dstOff);
      if (normalRgba && itemNorm) {
        normalRgba.set(itemNorm.subarray(srcOff, srcOff + item.width * 4), dstOff);
      }
    }
    if (extrude > 0) {
      extrudeRectRgba(rgba, width, height, x, y, item.width, item.height, extrude);
      if (normalRgba) {
        extrudeRectRgba(normalRgba, width, height, x, y, item.width, item.height, extrude);
      }
    }

    frames[item.id] = {
      key: item.id,
      x,
      y,
      w: item.width,
      h: item.height,
      pivotX: item.pivotX ?? 0.5,
      pivotY: item.pivotY ?? 0.5,
    };

    if (item.subFrames?.length) {
      for (const sf of item.subFrames) {
        frames[sf.key] = {
          key: sf.key,
          x: x + sf.x,
          y: y + sf.y,
          w: sf.w,
          h: sf.h,
          pivotX: sf.pivotX ?? 0.5,
          pivotY: sf.pivotY ?? 0.5,
        };
      }
    }
  }

  return {
    width,
    height,
    rgba,
    ...(normalRgba ? { normalRgba } : {}),
    frames,
    toPng() {
      return encodePngRgba(width, height, rgba);
    },
    toPng8(maxColors = 256) {
      return encodePng8Rgba(width, height, rgba, maxColors);
    },
    toNormalPng() {
      return normalRgba ? encodePngRgba(width, height, normalRgba) : null;
    },
  };
}

/**
 * Pack sprites across as many `<= maxWidth x maxHeight` pages (default `4096 x 4096`) as needed so
 * no texture page ever exceeds GPU `MAX_TEXTURE_SIZE`, emitting `page: 0..P-1` on every frame for `@holtjs/stage@>=0.13.0`!
 */
export function packMultiSpriteAtlas(
  items: readonly AtlasInputItem[],
  opts: PackMultiAtlasOptions = {},
): PackedMultiSpriteAtlas {
  const rawPad = Math.max(0, Math.floor(opts.padding ?? 2));
  const extrude =
    opts.extrude !== undefined ? Math.max(0, Math.floor(opts.extrude)) : Math.floor(rawPad / 2);
  const pad = Math.max(rawPad, extrude * 2);
  const maxW = Math.max(64, Math.floor(opts.maxWidth ?? 4096));
  const maxH = Math.max(64, Math.floor(opts.maxHeight ?? 4096));
  const wantNormals = opts.bakeNormals !== false;

  const sorted = [...items].sort((a, b) => b.height - a.height || b.width - a.width);
  const pageBins: Array<{
    placements: Array<{ item: AtlasInputItem; x: number; y: number }>;
    usedW: number;
    usedH: number;
  }> = [];

  let curPlacements: Array<{ item: AtlasInputItem; x: number; y: number }> = [];
  let curX = pad;
  let curY = pad;
  let rowH = 0;
  let usedW = pad * 2;

  const flushPage = () => {
    if (curPlacements.length === 0 && pageBins.length > 0) return;
    pageBins.push({
      placements: curPlacements,
      usedW: Math.max(1, usedW),
      usedH: Math.max(1, curY + rowH + pad),
    });
    curPlacements = [];
    curX = pad;
    curY = pad;
    rowH = 0;
    usedW = pad * 2;
  };

  for (const item of sorted) {
    if (curX + item.width + pad > maxW && curX > pad) {
      curX = pad;
      curY += rowH + pad;
      rowH = 0;
    }
    if (curY + item.height + pad > maxH && curPlacements.length > 0) {
      flushPage();
    }
    curPlacements.push({ item, x: curX, y: curY });
    curX += item.width + pad;
    if (curX > usedW) usedW = curX;
    if (item.height > rowH) rowH = item.height;
  }
  flushPage();

  const frames: Record<string, PackedFrameRect> = {};
  const pages: PackedAtlasPage[] = pageBins.map((bin, pageIdx) => {
    const width = opts.powerOfTwo ? nextPow2(bin.usedW) : bin.usedW;
    const height = opts.powerOfTwo ? nextPow2(bin.usedH) : bin.usedH;
    const rgba = new Uint8ClampedArray(width * height * 4);
    const normalRgba = wantNormals ? new Uint8ClampedArray(width * height * 4) : undefined;

    for (const { item, x, y } of bin.placements) {
      const itemNorm = wantNormals
        ? (item.normalRgba ?? bakeNormalMapRgba(item.rgba, item.width, item.height))
        : undefined;
      for (let sy = 0; sy < item.height; sy++) {
        const srcOff = sy * item.width * 4;
        const dstOff = ((y + sy) * width + x) * 4;
        rgba.set(item.rgba.subarray(srcOff, srcOff + item.width * 4), dstOff);
        if (normalRgba && itemNorm) {
          normalRgba.set(itemNorm.subarray(srcOff, srcOff + item.width * 4), dstOff);
        }
      }
      if (extrude > 0) {
        extrudeRectRgba(rgba, width, height, x, y, item.width, item.height, extrude);
        if (normalRgba) {
          extrudeRectRgba(normalRgba, width, height, x, y, item.width, item.height, extrude);
        }
      }
      frames[item.id] = {
        key: item.id,
        page: pageIdx,
        x,
        y,
        w: item.width,
        h: item.height,
        pivotX: item.pivotX ?? 0.5,
        pivotY: item.pivotY ?? 0.5,
      };
      if (item.subFrames?.length) {
        for (const sf of item.subFrames) {
          frames[sf.key] = {
            key: sf.key,
            page: pageIdx,
            x: x + sf.x,
            y: y + sf.y,
            w: sf.w,
            h: sf.h,
            pivotX: sf.pivotX ?? 0.5,
            pivotY: sf.pivotY ?? 0.5,
          };
        }
      }
    }

    return {
      page: pageIdx,
      width,
      height,
      rgba,
      ...(normalRgba ? { normalRgba } : {}),
      toPng: () => encodePngRgba(width, height, rgba),
      toPng8: (maxColors = 256) => encodePng8Rgba(width, height, rgba, maxColors),
      toNormalPng: () => (normalRgba ? encodePngRgba(width, height, normalRgba) : null),
    };
  });

  return {
    pageCount: pages.length,
    pages,
    frames,
  };
}

export type StageAnchorTuple =
  | readonly [number, number]
  | readonly [number, number, number, number]
  | readonly [number, number, number, number, number, number, number, number];

export interface StageFrameMetaInput {
  readonly ax?: number;
  readonly ay?: number;
  readonly pivotX?: number;
  readonly pivotY?: number;
  readonly anchors?: Readonly<Record<string, StageAnchorTuple>>;
  readonly emissiveCenter?: readonly [number, number];
  readonly emissivePower?: number;
  readonly char?: string;
  readonly actor?: string;
  readonly clip?: string;
  readonly dir?: number | string;
  readonly frame?: number;
  readonly frames?: number;
  readonly loop?: boolean;
}

export interface StageTextureLike {
  atlasYaw?: number | null;
  atlasPitch?: number | null;
  atlasScale?: number | null;
  addSource?(image: unknown): unknown;
  add(
    name: string | number,
    sourceIndex: number,
    x: number,
    y: number,
    width: number,
    height: number,
    meta?: StageFrameMetaInput,
  ): unknown;
}

/** Minimal structural interface matching `@holtjs/stage` `Scene` + canvas factory (zero runtime coupling). */
export interface StageSceneTextureHost {
  readonly textures: {
    exists(key: string): boolean;
    addCanvas(key: string, canvas: unknown): StageTextureLike | null;
  };
  readonly anims?: {
    createFromAtlas?(textureKey: string, options?: unknown): unknown;
  };
}

export interface MinimalCanvas2D {
  width: number;
  height: number;
  getContext(type: '2d'): {
    createImageData(w: number, h: number): { data: Uint8ClampedArray };
    putImageData(img: unknown, x: number, y: number): void;
  } | null;
}

/** Copy any `PixelSpriteLike` (`{ width, height, rgba }`) onto a browser or `@napi-rs/canvas` 2D canvas. */
export function writeRgbaToCanvas(
  sprite: PixelSpriteLike,
  createCanvas: (w: number, h: number) => MinimalCanvas2D,
): MinimalCanvas2D {
  const canvas = createCanvas(sprite.width, sprite.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('writeRgbaToCanvas: 2D context unavailable');
  const img = ctx.createImageData(sprite.width, sprite.height);
  img.data.set(sprite.rgba);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Register a `PackedSpriteAtlas` (and all of its named frames) directly onto a `@holtjs/stage` `Scene`
 * in one call, using `scene.textures.exists(key)` safely.
 */
export function registerAtlasOnStage(
  scene: StageSceneTextureHost,
  textureKey: string,
  atlas: PackedSpriteAtlas,
  createCanvas: (w: number, h: number) => MinimalCanvas2D,
): void {
  if (!scene.textures.exists(textureKey)) {
    const canvas = writeRgbaToCanvas(atlas, createCanvas);
    const tex = scene.textures.addCanvas(textureKey, canvas);
    if (tex) {
      for (const f of Object.values(atlas.frames)) {
        tex.add(f.key, 0, f.x, f.y, f.w, f.h, { pivotX: f.pivotX, pivotY: f.pivotY });
      }
    }
  }
  const normalKey = `${textureKey}_normal`;
  if (atlas.normalRgba && !scene.textures.exists(normalKey)) {
    const nCanvas = writeRgbaToCanvas({ width: atlas.width, height: atlas.height, rgba: atlas.normalRgba }, createCanvas);
    const nTex = scene.textures.addCanvas(normalKey, nCanvas);
    if (nTex) {
      for (const f of Object.values(atlas.frames)) {
        nTex.add(f.key, 0, f.x, f.y, f.w, f.h, { pivotX: f.pivotX, pivotY: f.pivotY });
      }
    }
  }
}

/**
 * Register a `PackedMultiSpriteAtlas` (`1..N` pages `<= 4096x4096`) directly onto a `@holtjs/stage@>=0.13.0` `Scene`!
 */
export function registerMultiAtlasOnStage(
  scene: StageSceneTextureHost,
  textureKey: string,
  atlas: PackedMultiSpriteAtlas,
  createCanvas: (w: number, h: number) => MinimalCanvas2D,
): void {
  if (atlas.pages.length === 0) return;
  if (!scene.textures.exists(textureKey)) {
    const c0 = writeRgbaToCanvas(atlas.pages[0], createCanvas);
    const tex = scene.textures.addCanvas(textureKey, c0);
    if (tex) {
      for (let p = 1; p < atlas.pages.length; p++) {
        tex.addSource?.(writeRgbaToCanvas(atlas.pages[p], createCanvas));
      }
      for (const f of Object.values(atlas.frames)) {
        tex.add(f.key, f.page ?? 0, f.x, f.y, f.w, f.h, { pivotX: f.pivotX, pivotY: f.pivotY });
      }
    }
  }
  const normalKey = `${textureKey}_normal`;
  if (atlas.pages[0].normalRgba && !scene.textures.exists(normalKey)) {
    const p0 = atlas.pages[0];
    const n0 = writeRgbaToCanvas({ width: p0.width, height: p0.height, rgba: p0.normalRgba! }, createCanvas);
    const nTex = scene.textures.addCanvas(normalKey, n0);
    if (nTex) {
      for (let p = 1; p < atlas.pages.length; p++) {
        const pg = atlas.pages[p];
        if (pg.normalRgba) {
          nTex.addSource?.(writeRgbaToCanvas({ width: pg.width, height: pg.height, rgba: pg.normalRgba }, createCanvas));
        }
      }
      for (const f of Object.values(atlas.frames)) {
        nTex.add(f.key, f.page ?? 0, f.x, f.y, f.w, f.h, { pivotX: f.pivotX, pivotY: f.pivotY });
      }
    }
  }
}
