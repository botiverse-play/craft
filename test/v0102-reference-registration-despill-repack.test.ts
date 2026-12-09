import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CRAFT_CLI_VERSION,
  createInMemoryCraftCliIo,
  parseCraftCliArgs,
  runCraftCli,
} from '../src/cli.ts';
import {
  applyPortraitLayoutTweaks25D,
  createMultimodalPortraitDecomposer25D,
  createProceduralPortraitLayers25D,
  decodeImageRgbaAsync25D,
  encodeJpegRgba25D,
  extractChromaKeyAlpha25D,
  packPortraitBundle25D,
  parsePortraitLayerTweaks25D,
  verifyPortraitBundle25D,
} from '../src/portrait25d.ts';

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

test('v0.10.2 @holtjs/craft/portrait25d: 2D-EDT 5px boundary despill eliminates 4:2:0 JPEG magenta outline fringes on opaque border pixels', async () => {
  assert.equal(CRAFT_CLI_VERSION, '0.12.0');
  // Draw a dark brown anime hair circle (RGB [64, 42, 34]) with charcoal outline ([34, 24, 22]) on solid #FF00FF magenta
  const W = 80;
  const H = 80;
  const raw = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i4 = (y * W + x) * 4;
      const d = Math.hypot(x - 40, y - 40);
      if (d <= 22) {
        const isLine = d >= 19.5;
        raw[i4] = isLine ? 34 : 92;
        raw[i4 + 1] = isLine ? 24 : 62;
        raw[i4 + 2] = isLine ? 22 : 46;
        raw[i4 + 3] = 255;
      } else {
        raw[i4] = 255;
        raw[i4 + 1] = 0;
        raw[i4 + 2] = 255;
        raw[i4 + 3] = 255;
      }
    }
  }
  // Round-trip through 4:2:0 JPEG to induce real chroma subsampling magenta bleed onto the dark brown outline
  const jpg = encodeJpegRgba25D(W, H, raw, { quality: 86, subsample420: true });
  const dec = await decodeImageRgbaAsync25D(jpg);
  const keyed = extractChromaKeyAlpha25D(dec.rgba, W, H, { despillStrength: 1.25, alphaTrimPx: 0.9 });
  assert.equal(keyed.keyed, true);

  let maxPurpleExcess = 0;
  let opaqueCount = 0;
  for (let i = 0; i < W * H; i++) {
    const a = keyed.rgba[i * 4 + 3]!;
    if (a < 64) continue;
    opaqueCount++;
    const r = keyed.rgba[i * 4]!;
    const g = keyed.rgba[i * 4 + 1]!;
    const b = keyed.rgba[i * 4 + 2]!;
    const magentaExcess = Math.min(r, b) - g;
    if (magentaExcess > maxPurpleExcess) maxPurpleExcess = magentaExcess;
  }
  assert.ok(opaqueCount > 800);
  assert.ok(maxPurpleExcess <= 10, `Expected <= 10 residual magenta excess on despilled outline, got ${maxPurpleExcess}`);
});

test('v0.10.2 Gate 13 (13-reference-rest-pose-alignment): passes aligned bundle and catches stretched/misaligned layers', () => {
  const proc = createProceduralPortraitLayers25D({ preset: 'scholar-mage', resolutionPx: 144 });
  const refRgba = new Uint8ClampedArray(144 * 144 * 4);
  for (let i = 0; i < 144 * 144; i++) {
    refRgba[i * 4] = 246;
    refRgba[i * 4 + 1] = 246;
    refRgba[i * 4 + 2] = 244;
    refRgba[i * 4 + 3] = 255;
  }
  for (const l of proc) {
    for (let i = 0; i < 144 * 144; i++) {
      const a = l.rgba[i * 4 + 3]! / 255;
      if (a <= 0.01) continue;
      refRgba[i * 4] = Math.round(l.rgba[i * 4]! * a + refRgba[i * 4]! * (1 - a));
      refRgba[i * 4 + 1] = Math.round(l.rgba[i * 4 + 1]! * a + refRgba[i * 4 + 1]! * (1 - a));
      refRgba[i * 4 + 2] = Math.round(l.rgba[i * 4 + 2]! * a + refRgba[i * 4 + 2]! * (1 - a));
    }
  }
  const refImg = { width: 144, height: 144, rgba: refRgba };
  const alignedBundle = packPortraitBundle25D(proc, { name: 'Aligned', preset: 'custom' });
  const okReport = verifyPortraitBundle25D(alignedBundle, { referenceImage: refImg });
  assert.equal(okReport.totalGates, 13);
  assert.equal(okReport.passed, true);

  // Reverse verification: severely mis-scaling and shifting torso + hair must fail Gate 13!
  const warpedLayers = applyPortraitLayoutTweaks25D(
    proc,
    parsePortraitLayerTweaks25D('torso:dx=0.55,scale=0.35;back_hair:dx=-0.55,scale=0.35;cloak_back:visible=false'),
  );
  const badBundle = packPortraitBundle25D(warpedLayers, { name: 'Misaligned', preset: 'custom' });
  const badReport = verifyPortraitBundle25D(badBundle, { referenceImage: refImg });
  const gate13 = badReport.gates.find((g) => g.id === '13-reference-rest-pose-alignment');
  assert.ok(gate13);
  assert.equal(gate13.passed, false, `Expected Gate 13 to reject mis-assembled rig, got ${gate13.detail}`);
});

test('v0.10.2 timeout + HTTP retry + compact JPEG upload + CLI --repack / --tweak / --rekey / --only-pass / --json errors', async () => {
  // 1. CLI flag parsing for --no-contact-sheet
  const parsed = parseCraftCliArgs(['rig-25d', '--preset', 'scholar-mage', '--no-contact-sheet', '--out-dir', '/out/x']);
  assert.equal(parsed.flags['contact-sheet'], false);

  // 2. --json error output returns structured JSON envelope on stdout
  const errMem = createInMemoryCraftCliIo();
  const errCode = await runCraftCli(['rig-25d', '--in', '/missing.jpg', '--out-dir', '/out/err', '--json'], errMem.io);
  assert.equal(errCode, 1);
  const errJson = JSON.parse(errMem.stdoutLines.join('')) as { ok: boolean; command: string; error: string };
  assert.equal(errJson.ok, false);
  assert.equal(errJson.command, 'rig-25d');
  assert.ok(errJson.error.includes('--api-key'));

  // 3. Timeout & automatic retry recovery in createMultimodalPortraitDecomposer25D
  const proc = createProceduralPortraitLayers25D({ preset: 'island-ranger', resolutionPx: 144 });
  const refCanvas = new Uint8ClampedArray(144 * 144 * 4);
  for (let i = 0; i < 144 * 144; i++) {
    refCanvas[i * 4] = 244;
    refCanvas[i * 4 + 1] = 245;
    refCanvas[i * 4 + 2] = 247;
    refCanvas[i * 4 + 3] = 255;
  }
  for (const l of proc) {
    for (let i = 0; i < 144 * 144; i++) {
      const a = l.rgba[i * 4 + 3]! / 255;
      if (a <= 0.01) continue;
      refCanvas[i * 4] = Math.round(l.rgba[i * 4]! * a + refCanvas[i * 4]! * (1 - a));
      refCanvas[i * 4 + 1] = Math.round(l.rgba[i * 4 + 1]! * a + refCanvas[i * 4 + 1]! * (1 - a));
      refCanvas[i * 4 + 2] = Math.round(l.rgba[i * 4 + 2]! * a + refCanvas[i * 4 + 2]! * (1 - a));
    }
  }
  const inputJpg = encodeJpegRgba25D(144, 144, refCanvas);
  const bodySheet = buildCompositeChromaSheet(proc.slice(0, 9), 3, 3, 96, [255, 0, 255]);
  const headSheet = buildCompositeChromaSheet(proc.slice(9, 17), 4, 2, 96, [255, 0, 255]);
  const bodyB64 = Buffer.from(encodeJpegRgba25D(bodySheet.width, bodySheet.height, bodySheet.rgba)).toString('base64');
  const headB64 = Buffer.from(encodeJpegRgba25D(headSheet.width, headSheet.height, headSheet.rgba)).toString('base64');

  let httpCallCount = 0;
  let sawJpegUpload = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    httpCallCount++;
    const bodyText = String(init?.body ?? '');
    if (bodyText.includes('"mimeType":"image/jpeg"')) sawJpegUpload = true;
    // Simulate a transient HTTP 503 on the very first call to verify automatic retry!
    if (httpCallCount === 1) {
      return {
        ok: false,
        status: 503,
        async json() { return { error: 'transient overload' }; },
        async text() { return 'transient overload'; },
      } as unknown as Response;
    }
    const isBody = bodyText.includes('STEP 1 (BODY PASS');
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/jpeg', data: isBody ? bodyB64 : headB64 } }] } }],
        };
      },
    } as unknown as Response;
  }) as typeof fetch;

  try {
    const mem = createInMemoryCraftCliIo(
      { '/in/hero.jpg': inputJpg },
      { env: { MY_CUSTOM_IMG_TOKEN: 'env-secret-token' } },
    );
    const code1 = await runCraftCli(
      [
        'rig-25d',
        '--in', '/in/hero.jpg',
        '--api-mode', 'generate-content',
        '--api-key-env', 'MY_CUSTOM_IMG_TOKEN',
        '--out-dir', '/out/hero',
        '--no-contact-sheet',
        '--json',
      ],
      mem.io,
    );
    assert.equal(code1, 0, mem.stderrLines.join(''));
    assert.equal(httpCallCount, 3); // 1 transient 503 + 1 body retry + 1 head pass
    assert.equal(sawJpegUpload, true);
    assert.ok(mem.stderrLines.join('').includes('[craft rig-25d]'));
    assert.equal(mem.files.has('/out/hero/contact-sheet.png'), false);
    assert.equal(mem.files.has('/out/hero/rig-layout.json'), true);
    assert.equal(mem.files.has('/out/hero/layers/collar_ribbon.png'), true);
    assert.equal(mem.files.has('/out/hero/raw/body-sheet.jpg'), true);
    assert.equal(mem.files.has('/out/hero/raw/head-sheet.jpg'), true);

    const out1 = JSON.parse(mem.stdoutLines.join('')) as { preset: string; qaGatesTotal: number };
    assert.equal(out1.preset, 'custom');
    assert.equal(out1.qaGatesTotal, 13);

    // 4. Zero-API instant local `--repack` with `--tweak` (0 new HTTP calls!)
    mem.stdoutLines.length = 0;
    const prevCalls = httpCallCount;
    const codeRepack = await runCraftCli(
      [
        'rig-25d',
        '--out-dir', '/out/hero',
        '--repack',
        '--tweak', 'collar_ribbon:dy=0.02,scale=1.05;cloak_back:visible=false',
        '--cell-size', '256',
        '--json',
      ],
      mem.io,
    );
    assert.equal(codeRepack, 0, mem.stderrLines.join(''));
    assert.equal(httpCallCount, prevCalls); // strictly 0 network calls!
    assert.equal(mem.files.has('/out/hero/contact-sheet.png'), true);

    // 5. Zero-API instant local `--repack --rekey --despill 1.4` from cached raw/*-sheet.jpg (0 new HTTP calls!)
    mem.stdoutLines.length = 0;
    const codeRekey = await runCraftCli(
      ['rig-25d', '--out-dir', '/out/hero', '--repack', '--rekey', '--despill', '1.4', '--no-contact-sheet', '--json'],
      mem.io,
    );
    assert.equal(codeRekey, 0, mem.stderrLines.join(''));
    assert.equal(httpCallCount, prevCalls);

    // 6. Single-pass `--only-pass head` dispatches ONLY 1 HTTP call and reuses cached raw/body-sheet.jpg!
    mem.stdoutLines.length = 0;
    const codeOnlyHead = await runCraftCli(
      [
        'rig-25d',
        '--out-dir', '/out/hero',
        '--only-pass', 'head',
        '--api-key-env', 'MY_CUSTOM_IMG_TOKEN',
        '--hint', 'clean oval face',
        '--no-contact-sheet',
        '--json',
      ],
      mem.io,
    );
    assert.equal(codeOnlyHead, 0, mem.stderrLines.join(''));
    assert.equal(httpCallCount, prevCalls + 1);

    // 7. Actual request timeout enforcement on a hung socket
    const hungDecomposer = createMultimodalPortraitDecomposer25D({
      apiKey: 'tok',
      timeoutMs: 1000,
      maxHttpRetries: 0,
      fetchImpl: () => new Promise(() => {}),
    });
    await assert.rejects(
      () =>
        hungDecomposer.decomposeDualScale({
          prompts: {
            bodyPassPrompt: 'b',
            headPassPrompt: 'h',
            bodyLayers: ['back_hair'],
            headLayers: ['face_base'],
            bodyResolutionPx: 512,
            headResolutionPx: 512,
            headCropBoxNorm: [0.2, 0.05, 0.8, 0.55],
            chromaKeyHex: '#00FF00',
            bodyGrid: [3, 3],
            headGrid: [4, 2],
          },
        }),
      /timed out/,
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});
