import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CRAFT_CLI_VERSION,
  GEMINI_INTERACTIONS_API_REVISION_25D,
  NATIVE_ALPHA_NOISE_FLOOR_25D,
  PORTRAIT_EXTENDED_LAYERS_25D,
  buildInteractionsDecompositionPrompts25D,
  chooseInteractionsFrame25D,
  computeReferenceSquareFrameNorm25D,
  createInMemoryCraftCliIo,
  cropReturnedLayerFromPage25D,
  decodeImageRgbaAsync25D,
  encodeJpegRgba25D,
  encodePngRgba,
  evaluatePortraitPoseDeform25D,
  frameImageOnWhitePage25D,
  runCraftCli,
  zeroTransparentNoiseAlpha25D,
  type PortraitLayoutFile25D,
  type SerializedPortraitBundleJson25D,
} from '../src/index.ts';

function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function paintEllipse(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rgb: readonly [number, number, number],
  alpha = 255,
): void {
  const x0 = Math.max(0, Math.floor(cx - rx - 1));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx + 1));
  const y0 = Math.max(0, Math.floor(cy - ry - 1));
  const y1 = Math.min(h - 1, Math.ceil(cy + ry + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot((x - cx) / Math.max(1, rx), (y - cy) / Math.max(1, ry));
      if (d <= 1.0) {
        const edgeA = d > 0.88 ? Math.round(alpha * (1 - (d - 0.88) / 0.12)) : alpha;
        const i4 = (y * w + x) * 4;
        rgba[i4] = rgb[0];
        rgba[i4 + 1] = rgb[1];
        rgba[i4 + 2] = rgb[2];
        rgba[i4 + 3] = Math.max(rgba[i4 + 3]!, edgeA);
      }
    }
  }
}

function compositeOver(dst: Uint8ClampedArray, src: Uint8ClampedArray): void {
  for (let i = 0; i < dst.length; i += 4) {
    const sa = src[i + 3]! / 255;
    if (sa <= 0) continue;
    const da = dst[i + 3]! / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 1e-5) continue;
    dst[i] = Math.round((src[i]! * sa + dst[i]! * da * (1 - sa)) / oa);
    dst[i + 1] = Math.round((src[i + 1]! * sa + dst[i + 1]! * da * (1 - sa)) / oa);
    dst[i + 2] = Math.round((src[i + 2]! * sa + dst[i + 2]! * da * (1 - sa)) / oa);
    dst[i + 3] = Math.round(oa * 255);
  }
}

/**
 * Builds a realistic 3:4 (`288x384`) half-body anime portrait + matching 10-layer Pass-1 body PNGs
 * and 10-layer Pass-2 zoomed (`256x256`) facial PNGs (including transparent alpha<=5 noise on empty slots,
 * protruding bald cranium dome on `face_base`, V-notch chin cutout on `neck`, real `ears`, `nose`,
 * `upper_lashes`, `lower_lashes`, and closed `mouth`) to test 0-pixel-offset `Interactions API` rigging.
 */
function buildSynthetic3x4NativeInteractionsFixture() {
  const W = 288;
  const H = 384;
  const mkBody = () => new Uint8ClampedArray(W * H * 4);
  const addTransparentNoise = (rgba: Uint8ClampedArray) => {
    const out = new Uint8ClampedArray(rgba);
    // Simulate official Gemini transparent PNG alpha noise (`1..4`) on empty background pixels that must be zeroed by `alpha < 16`!
    for (let i = 0; i < W * H; i += 17) {
      if (out[i * 4 + 3]! === 0) {
        out[i * 4] = 250;
        out[i * 4 + 3] = 3;
      }
    }
    return out;
  };

  // 0: opaque background
  const bg = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    bg[i * 4] = 248;
    bg[i * 4 + 1] = 249;
    bg[i * 4 + 2] = 252;
    bg[i * 4 + 3] = 255;
  }

  // Head sits at top-third of 3:4 half-body portrait: center (144, 108), rx=54, ry=60
  const backHair = mkBody();
  paintEllipse(backHair, W, H, 144, 128, 72, 86, [66, 52, 88]);

  const neck = mkBody();
  paintEllipse(neck, W, H, 144, 182, 20, 26, [252, 224, 206]);
  // Carve a V-notch chin cutout at top of `neck` (simulating model clipping neck right at jawline)
  for (let y = 154; y <= 170; y++) {
    for (let x = 128; x <= 160; x++) {
      if (y - 154 < 14 - Math.abs(x - 144) * 0.7) {
        neck[(y * W + x) * 4 + 3] = 0;
      }
    }
  }

  const arms = mkBody();
  paintEllipse(arms, W, H, 78, 286, 26, 86, [44, 62, 94]);
  paintEllipse(arms, W, H, 210, 286, 26, 86, [44, 62, 94]);

  const torso = mkBody();
  paintEllipse(torso, W, H, 144, 294, 58, 92, [52, 74, 112]);

  const outfitFront = mkBody();
  paintEllipse(outfitFront, W, H, 144, 290, 14, 84, [138, 92, 58]); // crossbody strap

  const collarRibbon = mkBody();
  paintEllipse(collarRibbon, W, H, 144, 198, 46, 22, [42, 172, 184]); // cyan scarf

  const headIntact = mkBody();
  paintEllipse(headIntact, W, H, 144, 112, 62, 50, [250, 218, 200]); // includes ears
  paintEllipse(headIntact, W, H, 144, 106, 52, 64, [255, 228, 212]); // purposely extends slightly high at crown!

  const frontHair = mkBody();
  // Hair crown starts at y = 46..104 + cheek side-locks
  paintEllipse(frontHair, W, H, 144, 72, 58, 28, [82, 66, 108]);
  paintEllipse(frontHair, W, H, 92, 118, 13, 44, [82, 66, 108]);
  paintEllipse(frontHair, W, H, 196, 118, 13, 44, [82, 66, 108]);

  const bodyAcc = mkBody(); // empty slot (`maxAlpha = 3` noise -> must be zeroed cleanly!)

  const bodyLayers = [
    bg,
    addTransparentNoise(backHair),
    addTransparentNoise(neck),
    addTransparentNoise(arms),
    addTransparentNoise(torso),
    addTransparentNoise(outfitFront),
    addTransparentNoise(collarRibbon),
    addTransparentNoise(headIntact),
    addTransparentNoise(frontHair),
    addTransparentNoise(bodyAcc),
  ];

  // Build composite reference image (body + facial features)
  const refRgba = new Uint8ClampedArray(bg);
  for (const bl of [backHair, neck, arms, torso, outfitFront, collarRibbon]) compositeOver(refRgba, bl);

  // Measure expected headBox (`headIntact` bbox is roughly x=[82..206], y=[42..170] -> side ~ 148)
  // Pass-2 zoomed face layers (`256x256`) will be generated directly from whatever `headBox` is cropped,
  // or using exact normalized coordinates inside the headBox!
  const makeFaceLayersForHeadBox = (hbLeft: number, hbTop: number, hbSide: number) => {
    const FW = 256;
    const FH = 256;
    const toFx = (bx: number) => ((bx - hbLeft) / hbSide) * FW;
    const toFy = (by: number) => ((by - hbTop) / hbSide) * FH;
    const toFs = (bs: number) => (bs / hbSide) * FW;
    const mkFace = () => {
      const b = new Uint8ClampedArray(FW * FH * 4);
      b[3] = 4; // tiny alpha noise < 16
      return b;
    };

    const fBg = new Uint8ClampedArray(FW * FH * 4);
    fBg.fill(255);

    const fSkin = mkFace();
    // Purposely draw bald cranium dome slightly above `frontHair` top (`y=40` vs `frontHair` `y=44`) to verify `trimFaceBaseCrownUnderHair25D`
    paintEllipse(fSkin, FW, FH, toFx(144), toFy(106), toFs(51), toFs(65), [255, 228, 212]);

    const fEars = mkFace();
    paintEllipse(fEars, FW, FH, toFx(90), toFy(114), toFs(10), toFs(16), [248, 214, 196]);
    paintEllipse(fEars, FW, FH, toFx(198), toFy(114), toFs(10), toFs(16), [248, 214, 196]);

    const fSclera = mkFace();
    paintEllipse(fSclera, FW, FH, toFx(122), toFy(112), toFs(13), toFs(9.5), [252, 253, 255]);
    paintEllipse(fSclera, FW, FH, toFx(166), toFy(112), toFs(13), toFs(9.5), [252, 253, 255]);

    const fIrises = mkFace();
    paintEllipse(fIrises, FW, FH, toFx(122), toFy(112), toFs(8.5), toFs(9.0), [88, 112, 214]);
    paintEllipse(fIrises, FW, FH, toFx(119), toFy(109), toFs(2.4), toFs(2.4), [255, 255, 255]); // real artist catchlight!
    paintEllipse(fIrises, FW, FH, toFx(166), toFy(112), toFs(8.5), toFs(9.0), [88, 112, 214]);
    paintEllipse(fIrises, FW, FH, toFx(163), toFy(109), toFs(2.4), toFs(2.4), [255, 255, 255]);

    const fLowerLash = mkFace();
    paintEllipse(fLowerLash, FW, FH, toFx(122), toFy(121.5), toFs(11), toFs(1.8), [64, 42, 52]);
    paintEllipse(fLowerLash, FW, FH, toFx(166), toFy(121.5), toFs(11), toFs(1.8), [64, 42, 52]);

    const fUpperLash = mkFace();
    paintEllipse(fUpperLash, FW, FH, toFx(122), toFy(102.5), toFs(14), toFs(2.8), [36, 24, 34]);
    paintEllipse(fUpperLash, FW, FH, toFx(166), toFy(102.5), toFs(14), toFs(2.8), [36, 24, 34]);

    const fBrows = mkFace();
    paintEllipse(fBrows, FW, FH, toFx(122), toFy(91), toFs(13), toFs(2.2), [68, 52, 82]);
    paintEllipse(fBrows, FW, FH, toFx(166), toFy(91), toFs(13), toFs(2.2), [68, 52, 82]);

    const fNose = mkFace();
    paintEllipse(fNose, FW, FH, toFx(144), toFy(126), toFs(2.2), toFs(4.2), [214, 168, 152]);

    const fMouth = mkFace();
    paintEllipse(fMouth, FW, FH, toFx(144), toFy(142), toFs(9.5), toFs(2.2), [172, 86, 94]);

    return [fBg, fSkin, fEars, fSclera, fIrises, fLowerLash, fUpperLash, fBrows, fNose, fMouth];
  };

  // Paint the exact same face features onto `refRgba` so Gate 13 tests true 0-pixel-offset rest alignment!
  paintEllipse(refRgba, W, H, 90, 114, 10, 16, [248, 214, 196]);
  paintEllipse(refRgba, W, H, 198, 114, 10, 16, [248, 214, 196]);
  paintEllipse(refRgba, W, H, 144, 108, 51, 61, [255, 228, 212]);
  paintEllipse(refRgba, W, H, 122, 112, 13, 9.5, [252, 253, 255]);
  paintEllipse(refRgba, W, H, 166, 112, 13, 9.5, [252, 253, 255]);
  paintEllipse(refRgba, W, H, 122, 112, 8.5, 9.0, [88, 112, 214]);
  paintEllipse(refRgba, W, H, 166, 112, 8.5, 9.0, [88, 112, 214]);
  paintEllipse(refRgba, W, H, 122, 102.5, 14, 2.8, [36, 24, 34]);
  paintEllipse(refRgba, W, H, 166, 102.5, 14, 2.8, [36, 24, 34]);
  paintEllipse(refRgba, W, H, 122, 91, 13, 2.2, [68, 52, 82]);
  paintEllipse(refRgba, W, H, 166, 91, 13, 2.2, [68, 52, 82]);
  paintEllipse(refRgba, W, H, 144, 126, 2.2, 4.2, [214, 168, 152]);
  paintEllipse(refRgba, W, H, 144, 142, 9.5, 2.2, [172, 86, 94]);
  compositeOver(refRgba, frontHair);

  return { W, H, refRgba, bodyLayers, makeFaceLayersForHeadBox };
}

test('v0.12.0 Interactions API aspect-ratio framing, alpha < 20 noise floor & zero-backdrop-word prompts', () => {
  assert.equal(CRAFT_CLI_VERSION, '0.12.2');
  assert.equal(GEMINI_INTERACTIONS_API_REVISION_25D, '2026-05-20');
  assert.equal(NATIVE_ALPHA_NOISE_FLOOR_25D, 20);
  assert.equal(PORTRAIT_EXTENDED_LAYERS_25D.length, 19);

  // 864x1152 is exact 3:4 -> `3:4` at `2K`, zero padding
  const f34 = chooseInteractionsFrame25D(864, 1152, '2K');
  assert.equal(f34.aspectRatio, '3:4');
  assert.equal(f34.imageSize, '2K');
  assert.deepEqual([f34.canvasW, f34.canvasH], [864, 1152]);

  // Non-standard 850x1150 pads onto white 3:4 page and crops back pixel-exact
  const fOdd = chooseInteractionsFrame25D(85, 115, '1K');
  assert.equal(fOdd.aspectRatio, '3:4');
  const srcOdd = { width: 85, height: 115, rgba: new Uint8ClampedArray(85 * 115 * 4).fill(180) };
  const paged = frameImageOnWhitePage25D(srcOdd, fOdd);
  assert.equal(paged.width, fOdd.canvasW);
  assert.equal(paged.height, fOdd.canvasH);
  const croppedBack = cropReturnedLayerFromPage25D(paged, fOdd);
  assert.equal(croppedBack.width, 85);
  assert.equal(croppedBack.height, 115);

  // Isotropic 3:4 square world frame (`[0.125, 0, 0.875, 1]`) prevents horizontal stretching!
  const sqNorm = computeReferenceSquareFrameNorm25D(864, 1152);
  assert.ok(Math.abs(sqNorm[0] - 0.125) < 1e-6);
  assert.ok(Math.abs(sqNorm[2] - 0.875) < 1e-6);

  // Alpha < 20 noise floor zeroes transparent background noise (`1..19`) without touching real strokes
  const noisy = new Uint8ClampedArray([200, 10, 10, 5, 120, 80, 60, 19, 90, 140, 220, 20]);
  const cleaned = zeroTransparentNoiseAlpha25D(noisy, 3, 1);
  assert.equal(cleaned[3], 0);
  assert.equal(cleaned[7], 0);
  assert.equal(cleaned[11], 20);

  // Prompts must NEVER mention forbidden backdrop color words ("checkerboard", "green screen", "magenta", "solid color")
  const prompts = buildInteractionsDecompositionPrompts25D({ characterHint: 'teal scarf scholar' });
  for (const p of [prompts.bodyPassPrompt, prompts.facePassPrompt]) {
    assert.equal(/checkerboard|green screen|magenta|#00ff00|#ff00ff/i.test(p), false);
  }
});

test('v0.12.0 default craft rig-25d calls POST /v1beta/interactions (Api-Revision: 2026-05-20) with 0px registration, ears/nose 3D parallax & drift-free --rekey', async () => {
  const fix = buildSynthetic3x4NativeInteractionsFixture();
  const inputJpg = encodeJpegRgba25D(fix.W, fix.H, fix.refRgba, { quality: 92 });

  // Compute expected headBox from `headIntact` (`bodyLayers[7]`)
  let hMinX = fix.W;
  let hMinY = fix.H;
  let hMaxX = -1;
  let hMaxY = -1;
  for (let y = 0; y < fix.H; y++) {
    for (let x = 0; x < fix.W; x++) {
      if (fix.bodyLayers[7]![(y * fix.W + x) * 4 + 3]! >= 16) {
        if (x < hMinX) hMinX = x;
        if (y < hMinY) hMinY = y;
        if (x > hMaxX) hMaxX = x;
        if (y > hMaxY) hMaxY = y;
      }
    }
  }
  const rawSide = Math.max(hMaxX - hMinX + 1, hMaxY - hMinY + 1);
  const side = Math.min(Math.min(fix.W, fix.H), Math.max(32, Math.round(rawSide * 1.16)));
  const cx = (hMinX + hMaxX + 1) * 0.5;
  const cy = (hMinY + hMaxY + 1) * 0.5;
  const hbLeft = Math.max(0, Math.min(fix.W - side, Math.round(cx - side * 0.5)));
  const hbTop = Math.max(0, Math.min(fix.H - side, Math.round(cy - side * 0.5)));

  const bodyPngsB64 = fix.bodyLayers.map((rgba) => toBase64(encodePngRgba(fix.W, fix.H, rgba)));
  const faceLayersRgba = fix.makeFaceLayersForHeadBox(hbLeft, hbTop, side);
  const facePngsB64 = faceLayersRgba.map((rgba) => toBase64(encodePngRgba(256, 256, rgba)));

  const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const urlStr = String(url);
    const headers = Object.fromEntries(
      Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), String(v)]),
    );
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ url: urlStr, headers, body });

    const inputArr = (body.input ?? []) as Array<{ type?: string }>;
    const imgInputs = inputArr.filter((x) => x.type === 'image');
    // Pass 1 sends 1 image (`sendRef`); Pass 2 sends 2 images (`headCrop` + `refCrop`)!
    const chosenB64 = imgInputs.length >= 2 ? facePngsB64 : bodyPngsB64;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          status: 'completed',
          steps: [
            {
              type: 'model_output',
              content: chosenB64.map((data) => ({
                type: 'image',
                mime_type: 'image/png',
                data,
              })),
            },
          ],
        };
      },
    } as unknown as Response;
  }) as typeof fetch;

  try {
    const mem = createInMemoryCraftCliIo(
      { '/in/scholar.jpg': inputJpg },
      { env: { MY_IMG_TOKEN: 'test-interactions-key' } },
    );

    // 1. Default CLI invocation (ZERO `--api-mode` flag!) must hit `POST /v1beta/interactions`
    const code1 = await runCraftCli(
      [
        'rig-25d',
        '--in', '/in/scholar.jpg',
        '--api-key-env', 'MY_IMG_TOKEN',
        '--out-dir', '/out/scholar25d',
        '--cell-size', '192',
        '--json',
      ],
      mem.io,
    );
    assert.equal(code1, 0, `${mem.stderrLines.join('')}\nSTDOUT: ${mem.stdoutLines.join('')}`);
    assert.equal(calls.length, 2);
    assert.ok(calls[0]!.url.endsWith('/v1beta/interactions'), `Expected /v1beta/interactions, got ${calls[0]!.url}`);
    assert.equal(calls[0]!.headers['api-revision'], '2026-05-20');
    assert.equal(calls[0]!.headers['x-goog-api-key'], 'test-interactions-key');

    const rf0 = calls[0]!.body.response_format as { aspect_ratio: string; image_size: string; mime_type: string };
    const rf1 = calls[1]!.body.response_format as { aspect_ratio: string; image_size: string; mime_type: string };
    assert.equal(rf0.aspect_ratio, '3:4');
    assert.equal(rf0.image_size, '2K');
    assert.equal(rf0.mime_type, 'image/png');
    assert.equal(rf1.aspect_ratio, '1:1');
    assert.equal(rf1.image_size, '1K');

    const summary1 = JSON.parse(mem.stdoutLines.join('')) as {
      ok: boolean;
      layerCount: number;
      qaPassed: boolean;
      qaGatesPassed: number;
      qaGatesTotal: number;
      failedGates: unknown[];
    };
    assert.equal(summary1.ok, true, `Failed gates: ${JSON.stringify(summary1.failedGates)}`);
    assert.equal(summary1.qaGatesPassed, 13);
    assert.equal(summary1.qaGatesTotal, 13);
    // 17 core layers + non-empty `ears` + non-empty `nose` = 19 layers!
    assert.equal(summary1.layerCount, 19);

    const bundleJson = JSON.parse(new TextDecoder().decode(mem.files.get('/out/scholar25d/portrait25d.json')!)) as SerializedPortraitBundleJson25D;
    const layerIds = bundleJson.layers.map((l) => l.id);
    assert.ok(layerIds.includes('ears'));
    assert.ok(layerIds.includes('nose'));
    assert.ok(layerIds.indexOf('ears') < layerIds.indexOf('face_base'), 'ears must render behind face_base');
    assert.ok(layerIds.indexOf('nose') > layerIds.indexOf('mouth'), 'nose must render in front of mouth');

    // Empty `shoulder_accessories` slot with alpha=3 noise must be zeroed cleanly (`8x8` empty sprite)
    const accPng = await decodeImageRgbaAsync25D(mem.files.get('/out/scholar25d/layers/shoulder_accessories.png')!);
    assert.equal(accPng.width, 8);
    assert.equal(accPng.height, 8);

    // Protruding bald dome on `face_base` must be clipped below `front_hair` crown!
    const layout1 = JSON.parse(new TextDecoder().decode(mem.files.get('/out/scholar25d/rig-layout.json')!)) as PortraitLayoutFile25D;
    assert.equal(layout1.apiMode, 'interactions');
    const faceBoxBefore = layout1.layers.face_base!.placementBoxNorm;
    const hairBoxBefore = layout1.layers.front_hair!.placementBoxNorm;
    assert.ok(faceBoxBefore[1] >= hairBoxBefore[1] - 0.015, `face_base top (${faceBoxBefore[1]}) should not protrude above front_hair (${hairBoxBefore[1]})`);

    // Verify 3D ear/nose parallax shift under head yaw +28deg
    const atlasDecoded = await decodeImageRgbaAsync25D(mem.files.get('/out/scholar25d/atlas.png')!);
    const runtimeBundle = {
      ...bundleJson,
      atlasRgba: atlasDecoded.rgba,
      layers: bundleJson.layers.map((l) => ({
        ...l,
        restPositions: new Float32Array(l.restPositions),
        uvs: new Float32Array(l.uvs),
        indices: new Uint16Array(l.indices),
        deformWeights: new Float32Array(l.deformWeights),
      })),
    };
    const yawPos = evaluatePortraitPoseDeform25D(runtimeBundle, { yawDeg: 28 });
    const noseIdx = layerIds.indexOf('nose');
    const earsIdx = layerIds.indexOf('ears');
    const noseDx = yawPos[noseIdx]![0]! - runtimeBundle.layers[noseIdx]!.restPositions[0]!;
    const earsDx = yawPos[earsIdx]![0]! - runtimeBundle.layers[earsIdx]!.restPositions[0]!;
    assert.ok(noseDx > earsDx + 0.01, `Expected 3D nose forward parallax (${noseDx}) > rear ear parallax (${earsDx})`);

    // 2. `--repack --rekey --despill 1.55 --alpha-trim 0.6` MUST make 0 API calls and have 0.0px face_base drift!
    mem.stdoutLines.length = 0;
    const codeRekey = await runCraftCli(
      [
        'rig-25d',
        '--out-dir', '/out/scholar25d',
        '--repack',
        '--rekey',
        '--despill', '1.55',
        '--alpha-trim', '0.6',
        '--no-contact-sheet',
        '--json',
      ],
      mem.io,
    );
    assert.equal(codeRekey, 0, mem.stderrLines.join(''));
    assert.equal(calls.length, 2); // 0 new network calls!
    const layoutRekeyed = JSON.parse(new TextDecoder().decode(mem.files.get('/out/scholar25d/rig-layout.json')!)) as PortraitLayoutFile25D;
    const faceBoxAfter = layoutRekeyed.layers.face_base!.placementBoxNorm;
    assert.ok(Math.abs(faceBoxAfter[1] - faceBoxBefore[1]) < 0.005, `Expected 0px face_base Y drift on --rekey, got ${faceBoxBefore[1]} -> ${faceBoxAfter[1]}`);

    // 3. `--repack --tweak "ears:dx=-0.01;nose:dy=0.006"` works idempotently across 19 extended layers
    mem.stdoutLines.length = 0;
    const codeTweak = await runCraftCli(
      [
        'rig-25d',
        '--out-dir', '/out/scholar25d',
        '--repack',
        '--tweak', 'ears:dx=-0.01;nose:dy=0.006',
        '--no-contact-sheet',
        '--json',
      ],
      mem.io,
    );
    assert.equal(codeTweak, 0, mem.stderrLines.join(''));
    assert.equal(calls.length, 2);
    const layoutTweaked = JSON.parse(new TextDecoder().decode(mem.files.get('/out/scholar25d/rig-layout.json')!)) as PortraitLayoutFile25D;
    assert.deepEqual(layoutTweaked.layers.ears!.offset, [-0.01, 0]);
    assert.deepEqual(layoutTweaked.layers.nose!.offset, [0, 0.006]);

    // 4. `--only-pass head` dispatches ONLY 1 Interactions API request while reusing the 10 cached body PNGs!
    mem.stdoutLines.length = 0;
    const codeOnlyHead = await runCraftCli(
      [
        'rig-25d',
        '--out-dir', '/out/scholar25d',
        '--only-pass', 'head',
        '--api-key-env', 'MY_IMG_TOKEN',
        '--no-contact-sheet',
        '--json',
      ],
      mem.io,
    );
    assert.equal(codeOnlyHead, 0, mem.stderrLines.join(''));
    assert.equal(calls.length, 3);
  } finally {
    globalThis.fetch = origFetch;
  }
});
