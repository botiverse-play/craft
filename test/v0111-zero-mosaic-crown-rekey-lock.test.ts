import assert from 'node:assert/strict';
import test from 'node:test';
import { CRAFT_CLI_VERSION, createInMemoryCraftCliIo, runCraftCli } from '../src/cli.ts';
import {
  PORTRAIT_LAYERS_25D,
  applyOpticalAnchorStack25D,
  createProceduralPortraitLayers25D,
  decodeImageRgbaAsync25D,
  decomposeCompositeSheetsToLayers25D,
  encodeJpegRgba25D,
  fillBackHairInteriorHollow25D,
  normalizeReferencePortrait25D,
  packPortraitBundle25D,
  renderPortraitPoseRgba25D,
  trimFaceBaseCrownUnderHair25D,
  verifyPortraitBundle25D,
  type PortraitLayoutFile25D,
  type RawPortraitLayerRgba25D,
} from '../src/portrait25d.ts';
import { encodePngRgba } from '../src/pixel.ts';

test('v0.11.1 applyOpticalAnchorStack25D keeps face_base & torso 100% smooth without 12x12 spatial mosaic blocks', () => {
  assert.equal(CRAFT_CLI_VERSION, '0.11.1');
  const layers = createProceduralPortraitLayers25D({ resolutionPx: 256 });
  const bundle0 = packPortraitBundle25D(layers, { name: 'SmoothCheck', preset: 'scholar-mage' });
  const refPose = renderPortraitPoseRgba25D(bundle0, {}, { width: 512, height: 512 });

  const refRgba = new Uint8ClampedArray(refPose.rgba);
  for (let y = 140; y < 195; y++) {
    for (let x = 180; x < 330; x++) {
      const i4 = (y * 512 + x) * 4;
      refRgba[i4] = 252;
      refRgba[i4 + 1] = 254;
      refRgba[i4 + 2] = 255;
      refRgba[i4 + 3] = 255;
    }
  }

  const uniformFaceRgba = new Uint8ClampedArray(256 * 256 * 4);
  for (let y = 32; y < 224; y++) {
    for (let x = 48; x < 208; x++) {
      const i4 = (y * 256 + x) * 4;
      uniformFaceRgba[i4] = 244;
      uniformFaceRgba[i4 + 1] = 216;
      uniformFaceRgba[i4 + 2] = 196;
      uniformFaceRgba[i4 + 3] = 255;
    }
  }
  const testLayers: RawPortraitLayerRgba25D[] = layers.map((l) =>
    l.id === 'face_base'
      ? { id: 'face_base', width: 256, height: 256, rgba: uniformFaceRgba, placementBoxNorm: [0.34, 0.12, 0.66, 0.46] }
      : { ...l, placementBoxNorm: [0.25, 0.10, 0.75, 0.85] },
  );
  const anchored = applyOpticalAnchorStack25D(testLayers, { width: 512, height: 512, rgba: refRgba });
  const outFace = anchored.find((l) => l.id === 'face_base')!;

  let maxAdjacentStep = 0;
  const midY = Math.floor(outFace.height * 0.48);
  for (let x = Math.floor(outFace.width * 0.28); x + 1 < Math.floor(outFace.width * 0.72); x++) {
    const i0 = (midY * outFace.width + x) * 4;
    const i1 = i0 + 4;
    if (outFace.rgba[i0 + 3]! === 255 && outFace.rgba[i1 + 3]! === 255) {
      const step = Math.max(
        Math.abs(outFace.rgba[i0]! - outFace.rgba[i1]!),
        Math.abs(outFace.rgba[i0 + 1]! - outFace.rgba[i1 + 1]!),
        Math.abs(outFace.rgba[i0 + 2]! - outFace.rgba[i1 + 2]!),
      );
      if (step > maxAdjacentStep) maxAdjacentStep = step;
    }
  }
  assert.equal(maxAdjacentStep, 0);
});

test('v0.11.1 clips protruding bald cranium dome above front_hair and inpaints hollow face cutouts inside back_hair', () => {
  const fw = 96;
  const fh = 128;
  const faceRgba = new Uint8ClampedArray(fw * fh * 4);
  for (let i = 0; i < fw * fh; i++) {
    faceRgba[i * 4] = 245;
    faceRgba[i * 4 + 1] = 216;
    faceRgba[i * 4 + 2] = 196;
    faceRgba[i * 4 + 3] = 255;
  }
  const hairRgba = new Uint8ClampedArray(96 * 96 * 4);
  for (let i = 0; i < 96 * 96; i++) {
    hairRgba[i * 4] = 132;
    hairRgba[i * 4 + 1] = 88;
    hairRgba[i * 4 + 2] = 66;
    hairRgba[i * 4 + 3] = 255;
  }
  const faceRaw: RawPortraitLayerRgba25D = {
    id: 'face_base',
    width: fw,
    height: fh,
    rgba: faceRgba,
    placementBoxNorm: [0.34, 0.06, 0.66, 0.46],
  };
  const frontHairRaw: RawPortraitLayerRgba25D = {
    id: 'front_hair',
    width: 96,
    height: 96,
    rgba: hairRgba,
    placementBoxNorm: [0.32, 0.12, 0.68, 0.48],
  };
  const clippedFace = trimFaceBaseCrownUnderHair25D(faceRaw, frontHairRaw);
  assert.equal(clippedFace.rgba[(2 * fw + 48) * 4 + 3], 0);
  assert.equal(clippedFace.rgba[(56 * fw + 48) * 4 + 3], 255);

  const bw = 96;
  const bh = 96;
  const hollowHairRgba = new Uint8ClampedArray(bw * bh * 4);
  for (let y = 8; y < 88; y++) {
    for (let x = 8; x < 88; x++) {
      const inHole = x >= 26 && x <= 70 && y >= 24 && y <= 72;
      if (!inHole) {
        const i4 = (y * bw + x) * 4;
        hollowHairRgba[i4] = 136;
        hollowHairRgba[i4 + 1] = 92;
        hollowHairRgba[i4 + 2] = 70;
        hollowHairRgba[i4 + 3] = 255;
      }
    }
  }
  const filledBackHair = fillBackHairInteriorHollow25D(
    {
      id: 'back_hair',
      width: bw,
      height: bh,
      rgba: hollowHairRgba,
      placementBoxNorm: [0.30, 0.10, 0.70, 0.60],
    },
    [0.34, 0.12, 0.66, 0.46],
  );
  const centerIdx = (48 * bw + 48) * 4;
  assert.ok(filledBackHair.rgba[centerIdx + 3]! > 220);
  assert.ok(filledBackHair.rgba[centerIdx]! > 95);
});

test('v0.11.1 CLI --repack --rekey preserves placementBoxNorm and Gate 13 catches dropped faces', async () => {
  const baseLayers = createProceduralPortraitLayers25D({ resolutionPx: 192 });
  const baseBundle = packPortraitBundle25D(baseLayers, { name: 'RekeyLockHero', preset: 'scholar-mage' });
  const refPose = renderPortraitPoseRgba25D(baseBundle, {}, { width: 384, height: 384 });
  const normRef = normalizeReferencePortrait25D(refPose, 384);

  const buildSheet = (ids: readonly string[], cols: number, rows: number, cell: number) => {
    const sw = cols * cell;
    const sh = rows * cell;
    const rgba = new Uint8ClampedArray(sw * sh * 4);
    for (let i = 0; i < sw * sh; i++) {
      rgba[i * 4] = 0;
      rgba[i * 4 + 1] = 255;
      rgba[i * 4 + 2] = 0;
      rgba[i * 4 + 3] = 255;
    }
    ids.forEach((id, idx) => {
      const sp = baseLayers.find((l) => l.id === id)!;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ox = col * cell + ((cell - sp.width) >> 1);
      const oy = row * cell + ((cell - sp.height) >> 1);
      for (let y = 0; y < sp.height; y++) {
        if (oy + y < 0 || oy + y >= sh) continue;
        for (let x = 0; x < sp.width; x++) {
          if (ox + x < 0 || ox + x >= sw) continue;
          const si = (y * sp.width + x) * 4;
          const a = sp.rgba[si + 3]! / 255;
          if (a < 0.05) continue;
          const di = ((oy + y) * sw + (ox + x)) * 4;
          rgba[di] = Math.round(sp.rgba[si]! * a);
          rgba[di + 1] = Math.round(sp.rgba[si + 1]! * a + 255 * (1 - a));
          rgba[di + 2] = Math.round(sp.rgba[si + 2]! * a);
        }
      }
    });
    return { width: sw, height: sh, rgba };
  };

  const bodyIds = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'body-pass').map((l) => l.id);
  const headIds = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'head-pass').map((l) => l.id);
  const bodyJpg = encodeJpegRgba25D(720, 720, buildSheet(bodyIds, 3, 3, 240).rgba, { quality: 92 });
  const headJpg = encodeJpegRgba25D(960, 480, buildSheet(headIds, 4, 2, 240).rgba, { quality: 92 });
  const bodySheet = await decodeImageRgbaAsync25D(bodyJpg);
  const headSheet = await decodeImageRgbaAsync25D(headJpg);

  const chroma0 = { chromaTolerance: 1.0, despillStrength: 1.15, alphaTrimPx: 0.85 };
  const initialLayers = decomposeCompositeSheetsToLayers25D({
    bodySheet,
    headSheet,
    normRef,
    chromaOptions: chroma0,
  });

  const layout0: PortraitLayoutFile25D = {
    format: 'holt.portrait25d.layout.v1',
    name: 'RekeyLockHero',
    preset: 'custom',
    chromaOptions: chroma0,
    layers: Object.fromEntries(
      initialLayers.map((l) => [
        l.id,
        {
          file: `layers/${l.id}.png`,
          placementBoxNorm: l.placementBoxNorm ?? [0, 0, 1, 1],
          inFrameBoxNorm: l.inFrameBoxNorm,
          offset: [0, 0] as const,
          scale: [1, 1] as const,
          visible: true,
        },
      ]),
    ) as PortraitLayoutFile25D['layers'],
  };
  const initFiles: Record<string, Uint8Array> = {
    '/work/raw/reference.jpg': encodeJpegRgba25D(normRef.width, normRef.height, normRef.rgba, { quality: 92 }),
    '/work/raw/body-sheet.jpg': bodyJpg,
    '/work/raw/head-sheet.jpg': headJpg,
    '/work/rig-layout.json': new TextEncoder().encode(JSON.stringify(layout0, null, 2)),
  };
  for (const l of initialLayers) {
    initFiles[`/work/layers/${l.id}.png`] = encodePngRgba(l.width, l.height, l.rgba);
  }
  const mem = createInMemoryCraftCliIo(initFiles);

  const code = await runCraftCli(
    ['rig-25d', '--out-dir', '/work', '--repack', '--rekey', '--despill', '1.55', '--alpha-trim', '0.6', '--no-contact-sheet', '--json'],
    mem.io,
  );
  assert.equal(code, 0, mem.stderrLines.join(''));
  const updatedLayout = JSON.parse(new TextDecoder().decode(mem.files.get('/work/rig-layout.json')!)) as PortraitLayoutFile25D;
  const faceBefore = layout0.layers.face_base.placementBoxNorm;
  const faceAfter = updatedLayout.layers.face_base.placementBoxNorm;
  assert.ok(Math.abs(faceAfter[1] - faceBefore[1]) < 0.015);
  assert.ok(Math.abs(faceAfter[3] - faceBefore[3]) < 0.015);

  // Reverse verification: dropping `face_base` down into `torso` MUST fail Gate 13!
  const droppedLayers = initialLayers.map((l) =>
    l.id === 'face_base' ? { ...l, placementBoxNorm: [0.35, 0.54, 0.65, 0.84] as const } : l,
  );
  const droppedBundle = packPortraitBundle25D(droppedLayers, { name: 'DroppedFace', preset: 'custom' });
  const droppedQa = verifyPortraitBundle25D(droppedBundle, { referenceImage: normRef });
  const gate13 = droppedQa.gates.find((g) => g.id === '13-reference-rest-pose-alignment')!;
  assert.equal(gate13.passed, false);
  assert.equal(droppedQa.passed, false);
});
