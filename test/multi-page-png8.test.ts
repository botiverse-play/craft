import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodePngRgba,
  encodePng8Rgba,
  quantizeRgbaPalette,
} from '../src/pixel.ts';
import {
  packSpriteAtlas,
  packMultiSpriteAtlas,
  registerMultiAtlasOnStage,
  type AtlasInputItem,
} from '../src/atlas.ts';
import { bakePixelDualGridSheet } from '../src/tilemap.ts';
import * as THREE from 'three';
import { renderHdCharacterCell, KRAFTEERS_PRESETS } from '../src/hd3d.ts';
import { createThreeBaker, registerThreeAtlasOnStage, type ThreeBakedItem } from '../src/three.ts';

function parsePngHeaderAndChunks(png: Uint8Array): { width: number; height: number; bitDepth: number; colorType: number; chunks: string[] } {
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const chunks: string[] = [];
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  while (pos < png.length) {
    const len = dv.getUint32(pos, false);
    const type = String.fromCharCode(png[pos + 4], png[pos + 5], png[pos + 6], png[pos + 7]);
    chunks.push(type);
    if (type === 'IHDR') {
      width = dv.getUint32(pos + 8, false);
      height = dv.getUint32(pos + 12, false);
      bitDepth = png[pos + 16];
      colorType = png[pos + 17];
    }
    pos += 12 + len;
  }
  return { width, height, bitDepth, colorType, chunks };
}

test('v0.6.0 encodePng8Rgba quantizes 3D->2D RGBA sprites with exact alpha=0 preservation and >2.5x size reduction', () => {
  // Render a real stylized 3D->2D isometric character with 3x3 SSAA outlines and soft shading via @holtjs/craft/hd3d
  const tree = renderHdCharacterCell(KRAFTEERS_PRESETS.explorerBody, 'walk', 0, Math.PI * 0.25, {
    cellSize: 96,
    ss: 3,
    cosmetics: [KRAFTEERS_PRESETS.cosmetics.goldenPickaxe, KRAFTEERS_PRESETS.cosmetics.expeditionTorch],
  });
  const png32 = encodePngRgba(tree.width, tree.height, tree.rgba);
  const png8 = encodePng8Rgba(tree.width, tree.height, tree.rgba, 256);

  const info = parsePngHeaderAndChunks(png8);
  assert.equal(info.width, tree.width);
  assert.equal(info.height, tree.height);
  assert.equal(info.bitDepth, 8);
  assert.equal(info.colorType, 3, 'PNG8 must use indexed colorType 3');
  assert.ok(info.chunks.includes('PLTE'), 'PNG8 must emit PLTE chunk');
  assert.ok(info.chunks.includes('tRNS'), 'PNG8 with transparency must emit tRNS chunk');
  assert.equal(info.chunks[info.chunks.length - 1], 'IEND');

  // Verify compression ratio vs 32-bit RGBA PNG
  const ratio = png32.byteLength / png8.byteLength;
  assert.ok(ratio > 2.5, `Expected PNG8 to shrink stylized sprite by >2.5x, got ${ratio.toFixed(2)}x (${png32.byteLength}B -> ${png8.byteLength}B)`);

  // Verify exact alpha=0 preservation & low perceptual error across quantized pixels
  const q = quantizeRgbaPalette(tree.width, tree.height, tree.rgba, 256);
  assert.ok(q.paletteCount <= 256);
  assert.equal(q.paletteRgba[3], 0, 'Index 0 must be reserved for exact alpha=0 transparency');

  let maxChannelErr = 0;
  let sumErr = 0;
  let nonTransCount = 0;
  for (let i = 0; i < q.indices.length; i++) {
    const idx = q.indices[i];
    const srcA = tree.rgba[i * 4 + 3];
    const dstA = q.paletteRgba[idx * 4 + 3];
    if (srcA === 0) {
      assert.equal(dstA, 0, 'Transparent pixel must remain strictly alpha=0');
    } else {
      nonTransCount++;
      const er = Math.abs(tree.rgba[i * 4] - q.paletteRgba[idx * 4]);
      const eg = Math.abs(tree.rgba[i * 4 + 1] - q.paletteRgba[idx * 4 + 1]);
      const eb = Math.abs(tree.rgba[i * 4 + 2] - q.paletteRgba[idx * 4 + 2]);
      const ea = Math.abs(srcA - dstA);
      const m = Math.max(er, eg, eb, ea);
      if (m > maxChannelErr) maxChannelErr = m;
      sumErr += (er + eg + eb + ea) / 4;
    }
  }
  const meanErr = sumErr / Math.max(1, nonTransCount);
  assert.ok(meanErr < 4.5, `Expected mean RGBA quantization error < 4.5/255, got ${meanErr.toFixed(2)}`);
});

test('v0.6.0 packMultiSpriteAtlas splits items cleanly across <= maxWidth x maxHeight pages and registers all pages on Stage', () => {
  const mkSolidItem = (id: string, w: number, h: number, r: number, g: number, b: number): AtlasInputItem => {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = r;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = b;
      rgba[i * 4 + 3] = 255;
    }
    return { id, width: w, height: h, rgba, pivotX: 0.5, pivotY: 0.8 };
  };

  // 6 sprites of 48x48 packed with maxWidth=128, maxHeight=112 -> max 2 per row (2*48+6=102 <= 128), max 2 rows per page (2*48+6=102 <= 112) => 4 sprites on page 0, 2 sprites on page 1!
  const items: AtlasInputItem[] = [
    mkSolidItem('a', 48, 48, 255, 20, 40),
    mkSolidItem('b', 48, 48, 20, 220, 60),
    mkSolidItem('c', 48, 48, 40, 100, 255),
    mkSolidItem('d', 48, 48, 240, 200, 30),
    mkSolidItem('e', 48, 48, 200, 60, 240),
    mkSolidItem('f', 48, 48, 40, 220, 220),
  ];

  const multi = packMultiSpriteAtlas(items, { maxWidth: 128, maxHeight: 112, padding: 2, bakeNormals: true });
  assert.equal(multi.pageCount, 2);
  assert.equal(multi.pages.length, 2);
  for (const pg of multi.pages) {
    assert.ok(pg.width <= 128 && pg.height <= 112, `Page ${pg.page} exceeded 128x112: ${pg.width}x${pg.height}`);
    assert.ok(pg.toPng8().byteLength < pg.toPng().byteLength);
    assert.ok(pg.toNormalPng() instanceof Uint8Array);
  }

  const page0Keys = Object.values(multi.frames).filter((f) => f.page === 0).map((f) => f.key);
  const page1Keys = Object.values(multi.frames).filter((f) => f.page === 1).map((f) => f.key);
  assert.equal(page0Keys.length, 4);
  assert.equal(page1Keys.length, 2);

  // Verify registerMultiAtlasOnStage wires addCanvas + addSource + sourceIndex per frame for both diffuse and normal textures!
  const addedSources: Record<string, number> = {};
  const addedFrames: Record<string, Array<{ name: string | number; sourceIndex: number }>> = {};
  const mockScene = {
    textures: {
      exists: (k: string) => Boolean(addedSources[k]),
      addCanvas: (k: string, _c: unknown) => {
        addedSources[k] = 1;
        addedFrames[k] = [];
        return {
          addSource: (_img: unknown) => {
            addedSources[k]++;
          },
          add: (name: string | number, sourceIndex: number) => {
            addedFrames[k].push({ name, sourceIndex });
          },
        };
      },
    },
  };

  const mockCreateCanvas = (w: number, h: number) => ({
    width: w,
    height: h,
    getContext: () => ({
      createImageData: (iw: number, ih: number) => ({ data: new Uint8ClampedArray(iw * ih * 4) }),
      putImageData: () => {},
    }),
  });

  registerMultiAtlasOnStage(mockScene, 'world', multi, mockCreateCanvas);
  assert.equal(addedSources['world'], 2);
  assert.equal(addedSources['world_normal'], 2);
  assert.equal(addedFrames['world'].filter((f) => f.sourceIndex === 0).length, 4);
  assert.equal(addedFrames['world'].filter((f) => f.sourceIndex === 1).length, 2);
});

test('v0.6.0 Three.js baker packAtlas({ width, maxHeight }) paginates cleanly across pages and registers all pages on Stage', () => {
  const mockRenderer = {
    shadowMap: { enabled: false, type: null },
    outputColorSpace: null,
    setPixelRatio() {},
    setClearColor() {},
    setSize() {},
    render() {},
    getContext: () => ({
      RGBA: 0x1908,
      UNSIGNED_BYTE: 0x1401,
      readPixels() {},
    }),
    dispose() {},
  };
  const baker = createThreeBaker(THREE as any, { renderer: mockRenderer });
  const mkItem = (name: string, w: number, h: number, color: number): ThreeBakedItem => {
    const rgba = new Uint8ClampedArray(w * h * 4);
    const normalRgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = (color >> 16) & 255;
      rgba[i * 4 + 1] = (color >> 8) & 255;
      rgba[i * 4 + 2] = color & 255;
      rgba[i * 4 + 3] = 255;
      normalRgba[i * 4] = 128;
      normalRgba[i * 4 + 1] = 128;
      normalRgba[i * 4 + 2] = 255;
      normalRgba[i * 4 + 3] = 255;
    }
    return {
      name,
      meta: { char: 'wolf', clip: 'walk', dir: 0, frame: 0, frames: 1, loop: true },
      sprite: {
        width: w, height: h, w, h,
        ax: [w / 2, h - 4],
        rgba,
        normalRgba,
        untrimmedSize: [w + 10, h + 10],
        trimOffset: [5, 5],
      },
    };
  };

  const items = [
    mkItem('wolf/0', 50, 50, 0xff4040),
    mkItem('wolf/1', 50, 50, 0x40ff60),
    mkItem('wolf/2', 50, 50, 0x4080ff),
    mkItem('wolf/3', 50, 50, 0xffe040),
    mkItem('wolf/4', 50, 50, 0xe040ff),
  ];

  // With width=120, maxHeight=115: 2 items per row (2*50+6=106 <= 120), 2 rows per page (2*50+6=106 <= 115) -> 4 items on page 0, 1 item on page 1!
  const packed = baker.packAtlas(items, { width: 120, maxHeight: 115, gap: 2 });
  assert.equal(packed.pages.length, 2);
  assert.equal(packed.json.pageSizes?.length, 2);
  assert.ok(packed.pages[0].height <= 115 && packed.pages[1].height <= 115);
  assert.equal(Object.values(packed.json.frames).filter((f) => f.page === 0).length, 4);
  assert.equal(Object.values(packed.json.frames).filter((f) => f.page === 1).length, 1);
  assert.ok(packed.pages[0].toPng8().byteLength < packed.pages[0].toPng().byteLength);

  // Single-page backwards compatibility: no `page` field emitted when everything fits on 1 page
  const single = baker.packAtlas(items.slice(0, 2), { width: 256, gap: 2 });
  assert.equal(single.pages.length, 1);
  assert.equal(single.json.pageSizes, undefined);
  assert.equal(single.json.frames['wolf/0'].page, undefined);

  const pageCounts: Record<string, number> = {};
  registerThreeAtlasOnStage(
    {
      textures: {
        exists: (k) => Boolean(pageCounts[k]),
        addCanvas: (k) => {
          pageCounts[k] = 1;
          return {
            addSource: () => { pageCounts[k]++; },
            add: () => {},
          };
        },
      },
    },
    'creatures',
    packed,
    (w, h) => ({
      width: w,
      height: h,
      getContext: () => ({
        createImageData: (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4) }),
        putImageData: () => {},
      }),
    }),
  );
  assert.equal(pageCounts['creatures'], 2);
  assert.equal(pageCounts['creatures_normal'], 2);
  baker.dispose();
});

test('v0.6.1 packSpriteAtlas & bakePixelDualGridSheet extrude edge & corner texels into gutters cleanly', () => {
  const red = new Uint8ClampedArray(16 * 16 * 4);
  const blue = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < 256; i++) {
    red[i * 4] = 220; red[i * 4 + 1] = 40; red[i * 4 + 2] = 60; red[i * 4 + 3] = 255;
    blue[i * 4] = 30; blue[i * 4 + 1] = 90; blue[i * 4 + 2] = 240; blue[i * 4 + 3] = 255;
  }
  const packed = packSpriteAtlas(
    [
      { id: 'red', width: 16, height: 16, rgba: red },
      { id: 'blue', width: 16, height: 16, rgba: blue },
    ],
    { extrude: 2 },
  );
  const rf = packed.frames.red;
  const bf = packed.frames.blue;
  // 2px gutter outside red's top-left corner and right edge must hold red's exact edge pixel, while blue's left gutter holds blue's pixel
  const rCornerOff = ((rf.y - 2) * packed.width + (rf.x - 2)) * 4;
  const rRightOff = (rf.y * packed.width + (rf.x + rf.w + 1)) * 4;
  const bLeftOff = (bf.y * packed.width + (bf.x - 2)) * 4;
  assert.deepEqual(Array.from(packed.rgba.subarray(rCornerOff, rCornerOff + 4)), [220, 40, 60, 255]);
  assert.deepEqual(Array.from(packed.rgba.subarray(rRightOff, rRightOff + 4)), [220, 40, 60, 255]);
  assert.deepEqual(Array.from(packed.rgba.subarray(bLeftOff, bLeftOff + 4)), [30, 90, 240, 255]);

  const dg = bakePixelDualGridSheet({ id: 'meadow_dg', tileSize: 16, baseColor: '#5c9e47', extrude: 2 });
  assert.equal(dg.width, 4 * 20);
  assert.equal(dg.height, 4 * 20);
  const f15 = dg.frames[15];
  const inOff = (f15.y * dg.width + f15.x) * 4;
  const exOff = ((f15.y - 2) * dg.width + (f15.x - 2)) * 4;
  assert.deepEqual(
    Array.from(dg.rgba.subarray(exOff, exOff + 4)),
    Array.from(dg.rgba.subarray(inOff, inOff + 4)),
  );
});
