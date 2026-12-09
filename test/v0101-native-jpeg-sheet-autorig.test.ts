import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CRAFT_CLI_VERSION,
  createInMemoryCraftCliIo,
  runCraftCli,
} from '../src/cli.ts';
import {
  createProceduralPortraitLayers25D,
  decodeImageRgbaAsync25D,
  decodeJpegRgba25D,
  extractChromaKeyAlpha25D,
  selectOptimalChromaKey25D,
} from '../src/portrait25d.ts';

const ZIGZAG = new Uint8Array([
  0, 1, 8, 16, 9, 2, 3, 10,
  17, 24, 32, 25, 18, 11, 4, 5,
  12, 19, 26, 33, 40, 48, 41, 34,
  27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36,
  29, 22, 15, 23, 30, 37, 44, 51,
  58, 59, 52, 45, 38, 31, 39, 46,
  53, 60, 61, 54, 47, 55, 62, 63,
]);

// Standard ISO/IEC 10918-1 Annex K Huffman tables
const STD_DC_LUMA_NRCODES = new Uint8Array([0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
const STD_DC_LUMA_VALUES = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
const STD_DC_CHROMA_NRCODES = new Uint8Array([0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0]);
const STD_DC_CHROMA_VALUES = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
const STD_AC_LUMA_NRCODES = new Uint8Array([0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125]);
const STD_AC_LUMA_VALUES = new Uint8Array([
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

function buildEncHuffLut(nrcodes: Uint8Array, values: Uint8Array): { code: Uint16Array; len: Uint8Array } {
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

const FDCT_COS = (() => {
  const t = new Float32Array(64);
  for (let x = 0; x < 8; x++) {
    for (let u = 0; u < 8; u++) {
      t[x * 8 + u] = Math.cos(((2 * x + 1) * u * Math.PI) / 16);
    }
  }
  return t;
})();

function encodePureTsJpeg(
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
  subsample420 = true,
): Uint8Array {
  const out: number[] = [];
  const u16 = (v: number) => out.push((v >>> 8) & 0xff, v & 0xff);
  const qt = new Uint8Array(64).fill(2); // high-fidelity Q~96 quantization

  // SOI
  out.push(0xff, 0xd8);
  // DQT (table 0)
  out.push(0xff, 0xdb);
  u16(2 + 65);
  out.push(0x00);
  for (let i = 0; i < 64; i++) out.push(qt[i]!);

  // SOF0
  out.push(0xff, 0xc0);
  u16(8 + 3 * 3);
  out.push(8);
  u16(height);
  u16(width);
  out.push(3);
  const yHV = subsample420 ? 0x22 : 0x11;
  out.push(1, yHV, 0, 2, 0x11, 0, 3, 0x11, 0);

  // DHT (DC0, AC0, DC1, AC1)
  const writeDht = (info: number, nr: Uint8Array, vals: Uint8Array) => {
    out.push(0xff, 0xc4);
    u16(2 + 1 + 16 + vals.length);
    out.push(info);
    for (let i = 0; i < 16; i++) out.push(nr[i]!);
    for (let i = 0; i < vals.length; i++) out.push(vals[i]!);
  };
  writeDht(0x00, STD_DC_LUMA_NRCODES, STD_DC_LUMA_VALUES);
  writeDht(0x10, STD_AC_LUMA_NRCODES, STD_AC_LUMA_VALUES);
  writeDht(0x01, STD_DC_CHROMA_NRCODES, STD_DC_CHROMA_VALUES);
  writeDht(0x11, STD_AC_LUMA_NRCODES, STD_AC_LUMA_VALUES);

  // SOS
  out.push(0xff, 0xda);
  u16(6 + 3 * 2);
  out.push(3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0);

  const dcL = buildEncHuffLut(STD_DC_LUMA_NRCODES, STD_DC_LUMA_VALUES);
  const acL = buildEncHuffLut(STD_AC_LUMA_NRCODES, STD_AC_LUMA_VALUES);
  const dcC = buildEncHuffLut(STD_DC_CHROMA_NRCODES, STD_DC_CHROMA_VALUES);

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
    const av = Math.abs(v);
    let cat = 0;
    let t = av;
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
        for (let x = 0; x < 8; x++) sum += blk[y * 8 + x]! * FDCT_COS[x * 8 + u]!;
        tmp[y * 8 + u] = sum * (u === 0 ? C0 : 0.5);
      }
    }
    for (let v = 0; v < 8; v++) {
      for (let u = 0; u < 8; u++) {
        let sum = 0;
        for (let y = 0; y < 8; y++) sum += tmp[y * 8 + u]! * FDCT_COS[y * 8 + v]!;
        const natIdx = v * 8 + u;
        const qVal = Math.round((sum * (v === 0 ? C0 : 0.5)) / 2);
        // find zigzag index for natIdx
        for (let k = 0; k < 64; k++) {
          if (ZIGZAG[k] === natIdx) {
            zz[k] = qVal;
            break;
          }
        }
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
    if (zeroRun > 0) {
      putBits(acL.code[0x00]!, acL.len[0x00]!);
    }
    return dc;
  };

  const sampleYCbCr = (px: number, py: number): [number, number, number] => {
    const cx = Math.min(width - 1, Math.max(0, px));
    const cy = Math.min(height - 1, Math.max(0, py));
    const i = (cy * width + cx) * 4;
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    const Y = 0.299 * r + 0.587 * g + 0.114 * b - 128;
    const Cb = -0.168736 * r - 0.331264 * g + 0.5 * b;
    const Cr = 0.5 * r - 0.418688 * g - 0.081312 * b;
    return [Y, Cb, Cr];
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
            for (let x = 0; x < 8; x++) {
              blk[y * 8 + x] = sampleYCbCr(mx + x, my + y)[chIdx];
            }
          }
          if (chIdx === 0) dcY = encodeBlock(blk, dcY, dcL);
          else if (chIdx === 1) dcCb = encodeBlock(blk, dcCb, dcC);
          else dcCr = encodeBlock(blk, dcCr, dcC);
        }
      }
    }
  }
  if (bitCnt > 0) {
    putBits((1 << (8 - bitCnt)) - 1, 8 - bitCnt);
  }
  out.push(0xff, 0xd9);
  return new Uint8Array(out);
}

function buildCompositeChromaSheet(
  layers: ReadonlyArray<{ width: number; height: number; rgba: Uint8ClampedArray }>,
  cols: number,
  rows: number,
  cellSize: number,
  bgRgb: readonly [number, number, number],
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const outW = cols * cellSize;
  const outH = rows * cellSize;
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let i = 0; i < outW * outH; i++) {
    out[i * 4] = bgRgb[0];
    out[i * 4 + 1] = bgRgb[1];
    out[i * 4 + 2] = bgRgb[2];
    out[i * 4 + 3] = 255;
  }

  for (let idx = 0; idx < layers.length; idx++) {
    const layer = layers[idx]!;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    let minX = layer.width;
    let minY = layer.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < layer.height; y++) {
      for (let x = 0; x < layer.width; x++) {
        if (layer.rgba[(y * layer.width + x) * 4 + 3]! > 16) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) continue;
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const inner = Math.floor(cellSize * 0.78);
    const scale = Math.min(inner / bw, inner / bh);
    const dw = Math.max(2, Math.round(bw * scale));
    const dh = Math.max(2, Math.round(bh * scale));
    const cellX0 = col * cellSize + Math.floor((cellSize - dw) * 0.5);
    const cellY0 = row * cellSize + Math.floor((cellSize - dh) * 0.5);

    for (let dy = 0; dy < dh; dy++) {
      const sy = Math.min(maxY, minY + Math.floor((dy + 0.5) / scale));
      for (let dx = 0; dx < dw; dx++) {
        const sx = Math.min(maxX, minX + Math.floor((dx + 0.5) / scale));
        const si = (sy * layer.width + sx) * 4;
        const a = layer.rgba[si + 3]! / 255;
        if (a <= 0.01) continue;
        const di = ((cellY0 + dy) * outW + (cellX0 + dx)) * 4;
        out[di] = Math.round(layer.rgba[si]! * a + bgRgb[0] * (1 - a));
        out[di + 1] = Math.round(layer.rgba[si + 1]! * a + bgRgb[1] * (1 - a));
        out[di + 2] = Math.round(layer.rgba[si + 2]! * a + bgRgb[2] * (1 - a));
        out[di + 3] = 255;
      }
    }
  }
  return { width: outW, height: outH, rgba: out };
}

test('v0.10.1 @holtjs/craft/portrait25d: pure-TS JPEG decoder (4:2:0 & 4:4:4) + chroma-key despill', () => {
  assert.equal(CRAFT_CLI_VERSION, '0.12.0');
  const w = 64;
  const h = 48;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inDisc = Math.hypot(x - 32, y - 24) < 14;
      src[i] = inDisc ? 230 : 0;
      src[i + 1] = inDisc ? 90 : 255;
      src[i + 2] = inDisc ? 65 : 0;
      src[i + 3] = 255;
    }
  }
  for (const sub420 of [true, false]) {
    const jpg = encodePureTsJpeg(w, h, src, sub420);
    const dec = decodeJpegRgba25D(jpg);
    assert.equal(dec.width, w);
    assert.equal(dec.height, h);
    const centerIdx = (24 * w + 32) * 4;
    assert.ok(dec.rgba[centerIdx]! > 190 && dec.rgba[centerIdx + 1]! < 130);
    const keyed = extractChromaKeyAlpha25D(dec.rgba, dec.width, dec.height);
    assert.equal(keyed.keyed, true);
    assert.equal(keyed.rgba[3], 0, 'Corner green background must become transparent');
    assert.equal(keyed.rgba[centerIdx + 3], 255, 'Center foreground disc must stay opaque');
  }

  const greenDress = new Uint8ClampedArray(32 * 32 * 4);
  for (let i = 0; i < 32 * 32; i++) {
    greenDress[i * 4] = 25;
    greenDress[i * 4 + 1] = 210;
    greenDress[i * 4 + 2] = 60;
    greenDress[i * 4 + 3] = 255;
  }
  const chosen = selectOptimalChromaKey25D({ width: 32, height: 32, rgba: greenDress });
  assert.notEqual(chosen.hex, '#00FF00');
});

test('v0.10.1 craft rig-25d CLI: end-to-end native gemini-nano-banana-3 single-image JPEG 3x3 & 4x2 grid decomposition passes 12/12 QA gates', async () => {
  const proc = createProceduralPortraitLayers25D({ preset: 'island-ranger', resolutionPx: 144 });
  const refCanvas = new Uint8ClampedArray(144 * 144 * 4);
  for (let i = 0; i < 144 * 144; i++) {
    refCanvas[i * 4] = 242;
    refCanvas[i * 4 + 1] = 244;
    refCanvas[i * 4 + 2] = 248;
    refCanvas[i * 4 + 3] = 255;
  }
  for (const layer of proc) {
    for (let i = 0; i < 144 * 144; i++) {
      const a = layer.rgba[i * 4 + 3]! / 255;
      if (a <= 0.01) continue;
      refCanvas[i * 4] = Math.round(layer.rgba[i * 4]! * a + refCanvas[i * 4]! * (1 - a));
      refCanvas[i * 4 + 1] = Math.round(layer.rgba[i * 4 + 1]! * a + refCanvas[i * 4 + 1]! * (1 - a));
      refCanvas[i * 4 + 2] = Math.round(layer.rgba[i * 4 + 2]! * a + refCanvas[i * 4 + 2]! * (1 - a));
    }
  }
  const inputPortraitJpg = encodePureTsJpeg(144, 144, refCanvas, true);
  const decInput = await decodeImageRgbaAsync25D(inputPortraitJpg);
  assert.equal(decInput.width, 144);

  const bodyLayersForSheet = proc.slice(0, 9).map((l) =>
    l.id === 'cloak_back' ? { width: l.width, height: l.height, rgba: new Uint8ClampedArray(l.rgba.length) } : l,
  );
  const bodySheet = buildCompositeChromaSheet(bodyLayersForSheet, 3, 3, 96, [255, 0, 255]);
  const headSheet = buildCompositeChromaSheet(proc.slice(9, 17), 4, 2, 96, [255, 0, 255]);
  const bodyJpgB64 = Buffer.from(encodePureTsJpeg(bodySheet.width, bodySheet.height, bodySheet.rgba, true)).toString('base64');
  const headJpgB64 = Buffer.from(encodePureTsJpeg(headSheet.width, headSheet.height, headSheet.rgba, true)).toString('base64');

  const urlsCalled: string[] = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    urlsCalled.push(url);
    const bodyText = String(init?.body ?? '');
    const isBody = bodyText.includes('STEP 1 (BODY PASS');
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: 'Planning 2.5D part layout...' },
                  {
                    inlineData: {
                      mimeType: 'image/jpeg',
                      data: isBody ? bodyJpgB64 : headJpgB64,
                    },
                  },
                ],
              },
            },
          ],
        };
      },
    } as unknown as Response;
  }) as typeof fetch;

  try {
    const helpMem = createInMemoryCraftCliIo();
    assert.equal(await runCraftCli(['rig-25d', '--help'], helpMem.io), 0);
    assert.ok(helpMem.stdoutLines.join('').includes('gemini-nano-banana-3'));

    const errMem = createInMemoryCraftCliIo({ '/in/ranger.jpg': inputPortraitJpg });
    assert.equal(await runCraftCli(['rig-25d', '--in', '/in/ranger.jpg', '--out-dir', '/out/fail'], errMem.io), 1);
    assert.ok(errMem.stderrLines.join('').includes('--api-key'));

    const mem = createInMemoryCraftCliIo({
      '/in/ranger.jpg': inputPortraitJpg,
      '/secrets/token.txt': new TextEncoder().encode('test-native-token\n'),
    });
    const code = await runCraftCli(
      ['rig-25d', '--in', '/in/ranger.jpg', '--api-mode', 'generate-content', '--api-key-file', '/secrets/token.txt', '--out-dir', '/out/ranger25d', '--json'],
      mem.io,
    );
    assert.equal(code, 0, mem.stderrLines.join(''));
    assert.equal(urlsCalled.length, 2);
    assert.ok(
      urlsCalled[0]!.endsWith('/models/gemini-nano-banana-3:generateContent'),
      `Expected default model gemini-nano-banana-3, got ${urlsCalled[0]}`,
    );

    const summary = JSON.parse(mem.stdoutLines.join('')) as {
      ok: boolean;
      name: string;
      source: string;
      model: string;
      qaPassed: boolean;
      qaGatesPassed: number;
      qaGatesTotal: number;
      failedGates: unknown[];
    };
    assert.equal(summary.ok, true, `Failed gates: ${JSON.stringify(summary.failedGates)}`);
    assert.equal(summary.name, 'ranger');
    assert.equal(summary.source, 'multimodal-api');
    assert.equal(summary.model, 'gemini-nano-banana-3');
    assert.equal(summary.qaPassed, true);
    assert.equal(summary.qaGatesPassed, 13);
    assert.equal(summary.qaGatesTotal, 13);
    assert.ok((mem.files.get('/out/ranger25d/atlas.png')?.byteLength ?? 0) > 1000);
    assert.ok((mem.files.get('/out/ranger25d/contact-sheet.png')?.byteLength ?? 0) > 2000);
  } finally {
    globalThis.fetch = origFetch;
  }
});
