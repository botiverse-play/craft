import assert from 'node:assert/strict';
import test from 'node:test';
import { CRAFT_CLI_VERSION, createInMemoryCraftCliIo, runCraftCli } from '../src/cli.ts';
import {
  PORTRAIT_LAYERS_25D,
  createProceduralPortraitLayers25D,
  decodeImageRgbaAsync25D,
  decomposeCompositeSheetsToLayers25D,
  deserializePortraitBundle25D,
  encodeJpegRgba25D,
  evaluatePortraitPoseDeform25D,
  extractChromaKeyAlpha25D,
  normalizeReferencePortrait25D,
  packPortraitBundle25D,
  renderPortraitPoseRgba25D,
  selectOptimalChromaKey25D,
  serializePortraitBundleJson25D,
  verifyPortraitBundle25D,
} from '../src/portrait25d.ts';
import { encodePngRgba } from '../src/pixel.ts';

test('v0.11.0 chroma-key & despill: avoids magenta backdrop and preserves warm skin/lip hue at --despill 1.55 on legacy #FF00FF sheets', async () => {
  assert.equal(CRAFT_CLI_VERSION, '0.11.1');

  // Warm peach-skin & brown-hair portrait -> optimal backdrop selects pure green (#00FF00) or royal blue (#0048FF), never #FF00FF
  const W = 128;
  const H = 128;
  const refRgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    refRgba[i * 4] = 246;
    refRgba[i * 4 + 1] = 206;
    refRgba[i * 4 + 2] = 188;
    refRgba[i * 4 + 3] = 255;
  }
  const key = selectOptimalChromaKey25D({ width: W, height: H, rgba: refRgba });
  assert.notEqual(key.hex.toUpperCase(), '#FF00FF');
  assert.ok(['#00FF00', '#0048FF', '#00FFFF'].includes(key.hex.toUpperCase()));

  // Build a legacy #FF00FF sheet containing a warm face oval (246, 206, 188) and thin coral-red lip line (222, 110, 124),
  // round-trip through 4:2:0 JPEG chroma subsampling, and extract at extreme despillStrength = 1.55
  const sheet = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i4 = (y * W + x) * 4;
      const d = Math.hypot((x - 64) / 36, (y - 64) / 42);
      if (d <= 1.0) {
        const isLip = Math.abs(y - 82) <= 1 && Math.abs(x - 64) <= 14;
        sheet[i4] = isLip ? 222 : 246;
        sheet[i4 + 1] = isLip ? 110 : 206;
        sheet[i4 + 2] = isLip ? 124 : 188;
        sheet[i4 + 3] = 255;
      } else {
        sheet[i4] = 255;
        sheet[i4 + 1] = 0;
        sheet[i4 + 2] = 255;
        sheet[i4 + 3] = 255;
      }
    }
  }
  const jpegSheet = await decodeImageRgbaAsync25D(encodeJpegRgba25D(W, H, sheet, { quality: 88, subsample420: true }));
  const keyed = extractChromaKeyAlpha25D(jpegSheet.rgba, W, H, {
    targetRgb: [255, 0, 255],
    despillStrength: 1.55,
    alphaTrimPx: 1.0,
  });

  // Verify zero warm skin or lip pixels turned yellow-green (`R` must remain strictly greater than `G` across interior & lip stroke!)
  let checkedSkinAndLips = 0;
  for (let y = 34; y <= 92; y++) {
    for (let x = 38; x <= 90; x++) {
      const i4 = (y * W + x) * 4;
      if (keyed.rgba[i4 + 3]! >= 200) {
        checkedSkinAndLips++;
        assert.ok(
          keyed.rgba[i4]! > keyed.rgba[i4 + 1]!,
          `Expected warm R > G at (${x},${y}), got RGB=(${keyed.rgba[i4]},${keyed.rgba[i4 + 1]},${keyed.rgba[i4 + 2]})`,
        );
      }
    }
  }
  assert.ok(checkedSkinAndLips > 1200);
});

test('v0.11.0 studio Dual-Zone 49-vert mouth + 80-vert Painter-Aperture wink/smile rig + JSON round-trip & 13/13 QA', () => {
  const bundle = packPortraitBundle25D(createProceduralPortraitLayers25D('scholar-mage'));
  const mouth = bundle.layers.find((l) => l.id === 'mouth')!;
  const eyeAp = bundle.layers.find((l) => l.id === 'eye_catchlight')!;

  assert.equal(mouth.vertexCount, 49);
  assert.ok(mouth.vowelMorphs);
  assert.ok(mouth.smileMorph);
  assert.equal(mouth.smileMorph.length, 49 * 2);

  assert.equal(eyeAp.vertexCount, 80);
  assert.ok(eyeAp.eyeMorphs);
  assert.equal(eyeAp.eyeMorphs.blinkLeft.length, 80 * 2);
  assert.equal(eyeAp.eyeMorphs.blinkRight.length, 80 * 2);
  assert.ok(eyeAp.eyeMorphs.smile);

  // Independent left vs right eye wink must move ONLY the targeted eye's vertices at yaw=0
  const eyeIdx = bundle.layers.findIndex((l) => l.id === 'eye_catchlight');
  const restPos = evaluatePortraitPoseDeform25D(bundle, { blink: 0 })[eyeIdx]!;
  const leftWinkPos = evaluatePortraitPoseDeform25D(bundle, { blinkLeft: 1, blinkRight: 0, smile: 0.6 })[eyeIdx]!;
  const rightWinkPos = evaluatePortraitPoseDeform25D(bundle, { blinkLeft: 0, blinkRight: 1 })[eyeIdx]!;

  let leftMoved = 0;
  let rightUnmovedDuringLeftWink = 0;
  const midX = (bundle.leftEyeCenter[0] + bundle.rightEyeCenter[0]) * 0.5;
  for (let v = 8; v < eyeAp.vertexCount; v++) {
    const rx = restPos[v * 2]!;
    const ry = restPos[v * 2 + 1]!;
    const dyLeftWink = Math.abs(leftWinkPos[v * 2 + 1]! - ry);
    const dyRightWink = Math.abs(rightWinkPos[v * 2 + 1]! - ry);
    if (rx < midX) {
      if (dyLeftWink > 0.005) leftMoved++;
      assert.ok(dyRightWink < 1e-6, 'Right wink must not move viewer-left eyelid curtain');
    } else {
      if (dyLeftWink < 1e-3) rightUnmovedDuringLeftWink++;
    }
  }
  assert.ok(leftMoved >= 8);
  assert.ok(rightUnmovedDuringLeftWink >= 14);

  // JSON round-trip preserves smileMorph & eyeMorphs losslessly
  const json = serializePortraitBundleJson25D(bundle);
  const restored = deserializePortraitBundle25D(json, bundle.atlasRgba);
  const restoredEye = restored.layers.find((l) => l.id === 'eye_catchlight')!;
  const restoredMouth = restored.layers.find((l) => l.id === 'mouth')!;
  assert.ok(restoredEye.eyeMorphs);
  assert.ok(restoredMouth.smileMorph);

  const refPose = renderPortraitPoseRgba25D(bundle, {}, { width: 256, height: 256 });
  const qa = verifyPortraitBundle25D(restored, { referenceImage: refPose });
  assert.equal(qa.passed, true);
  assert.equal(qa.passedCount, 13);
});

test('v0.11.0 isotropic aspect lock under --alpha-trim 0.6 & idempotent --tweak preserving placementBoxNorm', async () => {
  // 1. Verify isotropic aspect lock prevents face_base vertical stretching across varying alphaTrimPx
  const presetBundle = packPortraitBundle25D(createProceduralPortraitLayers25D('island-ranger'));
  const refPose = renderPortraitPoseRgba25D(presetBundle, {}, { width: 384, height: 384, backgroundRgba: [245, 244, 240, 255] });
  const normRef = normalizeReferencePortrait25D(refPose, 512);

  const makeSyntheticSheet = (ids: readonly string[], cols: number, rows: number, cell: number) => {
    const sw = cols * cell;
    const sh = rows * cell;
    const rgba = new Uint8ClampedArray(sw * sh * 4);
    for (let i = 0; i < sw * sh; i++) {
      rgba[i * 4] = 0;
      rgba[i * 4 + 1] = 72;
      rgba[i * 4 + 2] = 255;
      rgba[i * 4 + 3] = 255;
    }
    ids.forEach((id, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = col * cell + (cell >> 1);
      const cy = row * cell + (cell >> 1);
      const rx = id === 'face_base' ? 46 : 34;
      const ry = id === 'face_base' ? 52 : 38;
      for (let y = cy - ry; y <= cy + ry; y++) {
        for (let x = cx - rx; x <= cx + rx; x++) {
          if (Math.hypot((x - cx) / rx, (y - cy) / ry) <= 1.0) {
            const di = (y * sw + x) * 4;
            rgba[di] = 242;
            rgba[di + 1] = 202;
            rgba[di + 2] = 182;
          }
        }
      }
    });
    return { width: sw, height: sh, rgba };
  };

  const bodyIds = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'body-pass').map((l) => l.id);
  const headIds = PORTRAIT_LAYERS_25D.filter((l) => l.pass === 'head-pass').map((l) => l.id);
  const bodySheet = makeSyntheticSheet(bodyIds, 3, 3, 180);
  const headSheet = makeSyntheticSheet(headIds, 4, 2, 160);

  const layersDefault = decomposeCompositeSheetsToLayers25D({ bodySheet, headSheet, normRef, chromaKeyRgb: [0, 72, 255] });
  const layersLowTrim = decomposeCompositeSheetsToLayers25D({
    bodySheet,
    headSheet,
    normRef,
    chromaKeyRgb: [0, 72, 255],
    despillStrength: 0.45,
    alphaTrimPx: 0.6,
  });
  const fb1 = layersDefault.find((l) => l.id === 'face_base')!.placementBoxNorm!;
  const fb2 = layersLowTrim.find((l) => l.id === 'face_base')!.placementBoxNorm!;
  const asp1 = (fb1[2] - fb1[0]) / (fb1[3] - fb1[1]);
  const asp2 = (fb2[2] - fb2[0]) / (fb2[3] - fb2[1]);
  assert.ok(Math.abs(asp1 - asp2) / asp1 <= 0.06, `Expected stable face_base aspect ratio, got ${asp1} vs ${asp2}`);

  // 2. Verify CLI --repack --tweak idempotency & immutable placementBoxNorm
  const mem = createInMemoryCraftCliIo();
  for (const l of layersDefault) {
    mem.files.set(`/out/hero/layers/${l.id}.png`, encodePngRgba(l.width, l.height, l.rgba));
  }
  const baseBox: [number, number, number, number] = [0.14, 0.42, 0.34, 0.90];
  mem.files.set(
    '/out/hero/rig-layout.json',
    new TextEncoder().encode(
      JSON.stringify(
        {
          schema: 'holt.portrait25d.layout.v1',
          layers: Object.fromEntries(
            layersDefault.map((l) => [
              l.id,
              {
                placementBoxNorm: l.id === 'arm_left' ? baseBox : (l.placementBoxNorm ?? null),
                offset: [0, 0],
                scale: [1, 1],
                visible: true,
              },
            ]),
          ),
        },
        null,
        2,
      ),
    ),
  );

  const runTweak = async () => {
    mem.stdoutLines.length = 0;
    const code = await runCraftCli(
      ['rig-25d', '--out-dir', '/out/hero', '--repack', '--tweak', 'arm_left:dy=-0.015', '--no-contact-sheet', '--json'],
      mem.io,
    );
    assert.equal(code, 0, mem.stderrLines.join(''));
  };

  await runTweak();
  const afterFirst = JSON.parse(new TextDecoder().decode(mem.files.get('/out/hero/rig-layout.json')!));
  assert.deepEqual(afterFirst.layers.arm_left.placementBoxNorm, baseBox);
  assert.deepEqual(afterFirst.layers.arm_left.offset, [0, -0.015]);

  // Run exact same --tweak a second time -> idempotent (-0.015, NOT -0.030!) and placementBoxNorm stays untouched!
  await runTweak();
  const afterSecond = JSON.parse(new TextDecoder().decode(mem.files.get('/out/hero/rig-layout.json')!));
  assert.deepEqual(afterSecond.layers.arm_left.placementBoxNorm, baseBox);
  assert.deepEqual(afterSecond.layers.arm_left.offset, [0, -0.015]);
});
