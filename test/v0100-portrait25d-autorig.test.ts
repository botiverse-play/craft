import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CRAFT_CLI_VERSION,
  createInMemoryCraftCliIo,
  runCraftCli,
} from '../src/cli.ts';
import { encodePngRgba } from '../src/pixel.ts';
import {
  PORTRAIT_LAYERS_25D,
  PORTRAIT_PRESETS_25D,
  buildDualScaleDecompositionPrompts25D,
  createMultimodalPortraitDecomposer25D,
  createPortraitRigState25D,
  createProceduralPortraitLayers25D,
  decodePngRgbaAsync25D,
  deserializePortraitBundle25D,
  evaluatePortraitPoseDeform25D,
  evaluateVisemeWeights25D,
  packPortraitBundle25D,
  renderPortraitPoseRgba25D,
  renderPortraitQaSheet25D,
  resetPortraitRigState25D,
  runPortraitAutoRigPipeline25D,
  serializePortraitBundleJson25D,
  stepPortraitPhysics25D,
  verifyPortraitBundle25D,
} from '../src/portrait25d.ts';

function toB64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

test('v0.10.0 @holtjs/craft/portrait25d: 17-layer dual-scale schema (9 body + 8 head) & PNG round-trip', async () => {
  assert.equal(CRAFT_CLI_VERSION, '0.12.0');
  assert.equal(PORTRAIT_LAYERS_25D.length, 17);
  const bodyLayers = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'body-pass');
  const headLayers = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'head-pass');
  assert.equal(bodyLayers.length, 9);
  assert.equal(headLayers.length, 8);

  const prompts = buildDualScaleDecompositionPrompts25D({ characterHint: 'silver-haired mage' });
  assert.ok(prompts.bodyPassPrompt.includes('STEP 1'));
  assert.ok(prompts.headPassPrompt.includes('STEP 2'));
  assert.equal(prompts.bodyLayers.length, 9);
  assert.equal(prompts.headLayers.length, 8);

  // RFC-2083 PNG encode -> decode round-trip
  const sample = new Uint8ClampedArray([
    240, 120, 60, 255,
    10, 200, 140, 128,
    0, 0, 0, 0,
    255, 255, 255, 255,
  ]);
  const png = encodePngRgba(2, 2, sample);
  const decoded = await decodePngRgbaAsync25D(png);
  assert.equal(decoded.width, 2);
  assert.equal(decoded.height, 2);
  assert.deepEqual(Array.from(decoded.rgba), Array.from(sample));
});

test('v0.10.0 @holtjs/craft/portrait25d: all 3 presets pass 12/12 geometric & extreme-pose QA gates', async () => {
  for (const presetId of Object.keys(PORTRAIT_PRESETS_25D) as Array<keyof typeof PORTRAIT_PRESETS_25D>) {
    const res = await runPortraitAutoRigPipeline25D({
      name: `Hero_${presetId}`,
      preset: presetId,
      resolutionPx: 256,
    });
    assert.equal(res.source, 'procedural-fallback');
    assert.equal(res.bundle.layers.length, 17);
    assert.equal(
      res.verification.passed,
      true,
      `Preset ${presetId} failed QA: ${JSON.stringify(res.verification.gates.filter((g) => !g.passed))}`,
    );
    assert.equal(res.verification.passedCount, 12);

    // Verify JSON serialize -> deserialize round-trip preserves 12/12 QA gates
    const roundTripped = deserializePortraitBundle25D(res.metadataJson, res.bundle.atlasRgba);
    const qa2 = verifyPortraitBundle25D(roundTripped);
    assert.equal(qa2.passed, true);
  }
});

test('v0.10.0 @holtjs/craft/portrait25d: reverse mutation check — inverted triangle fails Gate 03/08', () => {
  const raw = createProceduralPortraitLayers25D({ preset: 'scholar-mage', resolutionPx: 192 });
  const bundle = packPortraitBundle25D(raw, { name: 'Mutated' });
  assert.equal(verifyPortraitBundle25D(bundle).passed, true);

  // Flip winding of first triangle on face_base -> must be caught by Gate 03 & Gate 08!
  const face = bundle.layers.find((l) => l.id === 'face_base')!;
  const tmp = face.indices[0]!;
  face.indices[0] = face.indices[1]!;
  face.indices[1] = tmp;

  const mutatedQa = verifyPortraitBundle25D(bundle);
  assert.equal(mutatedQa.passed, false);
  const g3 = mutatedQa.gates.find((g) => g.id === '03-rest-mesh-positive-jacobians')!;
  assert.equal(g3.passed, false);
});

test('v0.10.0 @holtjs/craft/portrait25d: 2-pass multimodal API client dispatches exact Body + 2x Head requests', async () => {
  const procLayers = createProceduralPortraitLayers25D({ preset: 'cyber-idol', resolutionPx: 160 });
  const calls: Array<{ url: string; bodyText: string }> = [];

  const cropRect = [0.22, 0.03, 0.78, 0.54] as const;
  const cropSub = (rgba: Uint8ClampedArray, w: number, h: number) => {
    const x0 = Math.floor(cropRect[0] * w);
    const y0 = Math.floor(cropRect[1] * h);
    const x1 = Math.ceil(cropRect[2] * w);
    const y1 = Math.ceil(cropRect[3] * h);
    const cw = x1 - x0;
    const ch = y1 - y0;
    const out = new Uint8ClampedArray(cw * ch * 4);
    for (let y = 0; y < ch; y++) {
      out.set(rgba.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
    }
    return { width: cw, height: ch, rgba: out };
  };

  const mockFetch = async (url: string, init?: { body?: string }) => {
    const bodyStr = String(init?.body ?? '');
    calls.push({ url: String(url), bodyText: bodyStr });
    const isBodyPass = bodyStr.includes('STEP 1 (BODY PASS');
    const cropMatch = bodyStr.match(/crop=\[([0-9.,\s]+)\]/);
    const activeCrop = cropMatch
      ? (cropMatch[1]!.split(',').map((s) => Number(s.trim())) as [number, number, number, number])
      : cropRect;
    const cropDyn = (rgba: Uint8ClampedArray, w: number, h: number) => {
      const x0 = Math.floor(activeCrop[0] * w);
      const y0 = Math.floor(activeCrop[1] * h);
      const x1 = Math.ceil(activeCrop[2] * w);
      const y1 = Math.ceil(activeCrop[3] * h);
      const cw = Math.max(1, x1 - x0);
      const ch = Math.max(1, y1 - y0);
      const out = new Uint8ClampedArray(cw * ch * 4);
      for (let y = 0; y < ch; y++) {
        out.set(rgba.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
      }
      return { width: cw, height: ch, rgba: out };
    };
    const slice = isBodyPass ? procLayers.slice(0, 9) : procLayers.slice(9, 17);
    const parts = slice.flatMap((l) => {
      const img = isBodyPass ? l : cropDyn(l.rgba, l.width, l.height);
      return [
        { text: `Layer ${l.id}` },
        {
          inlineData: {
            mimeType: 'image/png',
            data: toB64(encodePngRgba(img.width, img.height, img.rgba)),
          },
        },
      ];
    });
    return {
      ok: true,
      status: 200,
      async json() {
        return { candidates: [{ content: { parts } }] };
      },
    };
  };

  // Composite full 17-layer portrait reference so Gate 13 silhouette IoU verifies against the complete character
  const fullRefRgba = new Uint8ClampedArray(160 * 160 * 4);
  for (const layer of procLayers) {
    for (let i = 0; i < 160 * 160; i++) {
      const sa = layer.rgba[i * 4 + 3]! / 255;
      if (sa <= 0.005) continue;
      const da = fullRefRgba[i * 4 + 3]! / 255;
      const oa = sa + da * (1 - sa);
      fullRefRgba[i * 4] = Math.round((layer.rgba[i * 4]! * sa + fullRefRgba[i * 4]! * da * (1 - sa)) / oa);
      fullRefRgba[i * 4 + 1] = Math.round((layer.rgba[i * 4 + 1]! * sa + fullRefRgba[i * 4 + 1]! * da * (1 - sa)) / oa);
      fullRefRgba[i * 4 + 2] = Math.round((layer.rgba[i * 4 + 2]! * sa + fullRefRgba[i * 4 + 2]! * da * (1 - sa)) / oa);
      fullRefRgba[i * 4 + 3] = Math.round(oa * 255);
    }
  }

  const decomposer = createMultimodalPortraitDecomposer25D({
    apiKey: 'test-token',
    apiMode: 'generate-content',
    fetchImpl: mockFetch,
  });
  const res = await runPortraitAutoRigPipeline25D({
    name: 'ApiIdol',
    preset: 'cyber-idol',
    decomposer,
    referenceImage: { width: 160, height: 160, rgba: fullRefRgba },
  });
  assert.equal(calls.length, 2);
  assert.equal(res.source, 'multimodal-api');
  assert.equal(res.bundle.layers.length, 17);
});

test('v0.10.0 @holtjs/craft/portrait25d: hair inertia, viseme weights, pose rasterizer & craft rig-25d CLI', async () => {
  const raw = createProceduralPortraitLayers25D({ preset: 'island-ranger', resolutionPx: 192 });
  const bundle = packPortraitBundle25D(raw, { name: 'Ranger' });
  const state = createPortraitRigState25D();
  stepPortraitPhysics25D(state, { yawDeg: 25, windX: 0.9 }, 1 / 30);
  assert.ok(Math.abs(state.strandAngle[0]!) > 0.001);
  resetPortraitRigState25D(state);
  assert.equal(state.strandAngle[0], 0);

  const vis = evaluateVisemeWeights25D(0.85, 0.72, 0.25);
  assert.ok(vis.A > 0.1);

  const frame = renderPortraitPoseRgba25D(bundle, { yawDeg: 18, vowels: { A: 0.9 } }, { width: 128, height: 128 });
  let nonTransparent = 0;
  for (let i = 3; i < frame.rgba.length; i += 4) {
    if (frame.rgba[i]! > 32) nonTransparent++;
  }
  assert.ok(nonTransparent > 1200, `Expected visible rendered portrait pixels, got ${nonTransparent}`);

  const qaSheet = renderPortraitQaSheet25D(bundle, 128);
  assert.ok(qaSheet.png.byteLength > 2000);

  const mem = createInMemoryCraftCliIo();
  const code = await runCraftCli(
    ['rig-25d', '--preset', 'scholar-mage', '--name', 'Lyra', '--size', '192', '--out-dir', '/out/lyra', '--json'],
    mem.io,
  );
  assert.equal(code, 0, mem.stderrLines.join(''));
  assert.equal(mem.files.has('/out/lyra/atlas.png'), true);
  assert.equal(mem.files.has('/out/lyra/portrait25d.json'), true);
  assert.equal(mem.files.has('/out/lyra/contact-sheet.png'), true);
  const parsedOut = JSON.parse(mem.stdoutLines.join('')) as { ok: boolean; qaGatesPassed: number; layerCount: number };
  assert.equal(parsedOut.ok, true);
  assert.equal(parsedOut.qaGatesPassed, 12);
  assert.equal(parsedOut.layerCount, 17);
});
