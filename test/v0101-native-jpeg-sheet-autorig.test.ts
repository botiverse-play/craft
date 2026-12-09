import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

import {
  CRAFT_CLI_VERSION,
  createInMemoryCraftCliIo,
  runCraftCli,
} from '../src/cli.ts';
import { encodePngRgba } from '../src/pixel.ts';
import {
  createProceduralPortraitLayers25D,
  decodeImageRgbaAsync25D,
  decodeJpegRgba25D,
  extractChromaKeyAlpha25D,
  selectOptimalChromaKey25D,
} from '../src/portrait25d.ts';

function encodeJpegViaFfmpeg(width: number, height: number, rgba: Uint8ClampedArray, pixFmt = 'yuvj420p'): Uint8Array {
  const png = encodePngRgba(width, height, rgba);
  const jpg = execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-i',
      'pipe:0',
      '-frames:v',
      '1',
      '-pix_fmt',
      pixFmt,
      '-q:v',
      '2',
      '-f',
      'mjpeg',
      'pipe:1',
    ],
    { input: png },
  );
  return new Uint8Array(jpg);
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
    // Find tight foreground bounding box of this procedural layer and draw centered inside its cell!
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

test('v0.10.1 @holtjs/craft/portrait25d: pure-TS JPEG decoder (4:2:0 & 4:4:4) + chroma-key despill', async () => {
  assert.equal(CRAFT_CLI_VERSION, '0.10.1');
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
  for (const fmt of ['yuvj420p', 'yuvj444p']) {
    const jpg = encodeJpegViaFfmpeg(w, h, src, fmt);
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

  // Optimal chroma key avoids green when character wears emerald green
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
  const proc = createProceduralPortraitLayers25D({ preset: 'island-ranger', resolutionPx: 192 });
  // Build an opaque JPEG input character portrait (simulating a user passing `--in character.jpg`)
  const refCanvas = new Uint8ClampedArray(192 * 192 * 4);
  for (let i = 0; i < 192 * 192; i++) {
    refCanvas[i * 4] = 242;
    refCanvas[i * 4 + 1] = 244;
    refCanvas[i * 4 + 2] = 248;
    refCanvas[i * 4 + 3] = 255;
  }
  for (const layer of proc) {
    for (let i = 0; i < 192 * 192; i++) {
      const a = layer.rgba[i * 4 + 3]! / 255;
      if (a <= 0.01) continue;
      refCanvas[i * 4] = Math.round(layer.rgba[i * 4]! * a + refCanvas[i * 4]! * (1 - a));
      refCanvas[i * 4 + 1] = Math.round(layer.rgba[i * 4 + 1]! * a + refCanvas[i * 4 + 1]! * (1 - a));
      refCanvas[i * 4 + 2] = Math.round(layer.rgba[i * 4 + 2]! * a + refCanvas[i * 4 + 2]! * (1 - a));
    }
  }
  const inputPortraitJpg = encodeJpegViaFfmpeg(192, 192, refCanvas, 'yuvj420p');
  const decInput = await decodeImageRgbaAsync25D(inputPortraitJpg);
  assert.equal(decInput.width, 192);

  // Build realistic single-image 3x3 (9 body) & 4x2 (8 head) opaque 4:2:0 JPEG sprite sheets on chroma magenta (#FF00FF)
  // (also leaving optional `cloak_back` cell empty to verify graceful optional accessory handling!)
  const bodyLayersForSheet = proc.slice(0, 9).map((l) =>
    l.id === 'cloak_back' ? { width: l.width, height: l.height, rgba: new Uint8ClampedArray(l.rgba.length) } : l,
  );
  const bodySheet = buildCompositeChromaSheet(bodyLayersForSheet, 3, 3, 144, [255, 0, 255]);
  const headSheet = buildCompositeChromaSheet(proc.slice(9, 17), 4, 2, 144, [255, 0, 255]);
  const bodyJpgB64 = Buffer.from(encodeJpegViaFfmpeg(bodySheet.width, bodySheet.height, bodySheet.rgba, 'yuvj420p')).toString('base64');
  const headJpgB64 = Buffer.from(encodeJpegViaFfmpeg(headSheet.width, headSheet.height, headSheet.rgba, 'yuvj420p')).toString('base64');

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
    // 1. Subcommand --help works and documents gemini-nano-banana-3
    const helpMem = createInMemoryCraftCliIo();
    assert.equal(await runCraftCli(['rig-25d', '--help'], helpMem.io), 0);
    assert.ok(helpMem.stdoutLines.join('').includes('gemini-nano-banana-3'));

    // 2. Missing --api-key when --in is supplied gives actionable error (never silent procedural fallback)
    const errMem = createInMemoryCraftCliIo({ '/in/ranger.jpg': inputPortraitJpg });
    assert.equal(await runCraftCli(['rig-25d', '--in', '/in/ranger.jpg', '--out-dir', '/out/fail'], errMem.io), 1);
    assert.ok(errMem.stderrLines.join('').includes('--api-key'));

    // 3. Full CLI run with --in .jpg + --api-key-file + default model gemini-nano-banana-3
    const mem = createInMemoryCraftCliIo({
      '/in/ranger.jpg': inputPortraitJpg,
      '/secrets/token.txt': new TextEncoder().encode('test-native-token\n'),
    });
    const code = await runCraftCli(
      ['rig-25d', '--in', '/in/ranger.jpg', '--api-key-file', '/secrets/token.txt', '--out-dir', '/out/ranger25d', '--json'],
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
    assert.equal(summary.qaGatesPassed, 12);
    assert.equal(summary.qaGatesTotal, 12);
    assert.ok((mem.files.get('/out/ranger25d/atlas.png')?.byteLength ?? 0) > 1000);
    assert.ok((mem.files.get('/out/ranger25d/contact-sheet.png')?.byteLength ?? 0) > 2000);
  } finally {
    globalThis.fetch = origFetch;
  }
});
