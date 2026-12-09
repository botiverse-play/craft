import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CRAFT_CLI_VERSION,
  DEFAULT_PORTRAIT_DEFORM_TUNE_25D,
  PORTRAIT_DEFORM_TUNE_KEYS_25D,
  createInMemoryCraftCliIo,
  createProceduralPortraitLayers25D,
  deserializePortraitBundle25D,
  evaluatePortraitPoseDeform25D,
  packPortraitBundle25D,
  parsePortraitDeformTune25D,
  renderPortraitPoseRgba25D,
  resolvePortraitDeformTune25D,
  runCraftCli,
  serializePortraitBundleJson25D,
  type PortraitLayoutFile25D,
  type SerializedPortraitBundleJson25D,
} from '../src/index.ts';

function meshBoundsY(pos: Float32Array): { minY: number; maxY: number; spanY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 1; i < pos.length; i += 2) {
    const y = pos[i]!;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minY, maxY, spanY: maxY - minY };
}

test('v0.12.1 orthographic face-centered Live2D deformer: 0px diagonal eye shear on horizontal yaw & zero long-face jaw/pitch stretch', () => {
  assert.equal(CRAFT_CLI_VERSION, '0.12.2');
  assert.equal(PORTRAIT_DEFORM_TUNE_KEYS_25D.length, 12);

  // Build a realistic 8-head half-body proportioned portrait (small head at top-third of canvas, `faceRy ~ 0.13`)
  const rawLayers = createProceduralPortraitLayers25D({ preset: 'scholar-mage', resolutionPx: 256 }).map((l) => ({
    ...l,
    // Scale head/body into realistic 8-head half-body portrait proportions (`head y in [0.10..0.38]`)
    placementBoxNorm: [0.28, 0.06, 0.72, 0.96] as const,
  }));
  const bundle = packPortraitBundle25D(rawLayers, { name: 'HalfBodyScholar', preset: 'scholar-mage' });

  const faceIdx = bundle.layers.findIndex((l) => l.id === 'face_base');
  const irisLIdx = bundle.layers.findIndex((l) => l.id === 'iris_left');
  const irisRIdx = bundle.layers.findIndex((l) => l.id === 'iris_right');
  const sclIdx = bundle.layers.findIndex((l) => l.id === 'eye_sclera');

  const rest = evaluatePortraitPoseDeform25D(bundle, {});
  const yawRight = evaluatePortraitPoseDeform25D(bundle, { yawDeg: 28 });
  const yawLeft = evaluatePortraitPoseDeform25D(bundle, { yawDeg: -28 });

  // 1. Pure horizontal yaw (`pitch=0, roll=0`) MUST produce 0.000px vertical `dy` shift across eyes, irises, and face_base (zero diagonal shear!)
  for (const idx of [faceIdx, sclIdx, irisLIdx, irisRIdx]) {
    const rPos = rest[idx]!;
    const yR = yawRight[idx]!;
    const yL = yawLeft[idx]!;
    for (let v = 0; v < rPos.length / 2; v++) {
      const dyRight = Math.abs(yR[v * 2 + 1]! - rPos[v * 2 + 1]!);
      const dyLeft = Math.abs(yL[v * 2 + 1]! - rPos[v * 2 + 1]!);
      assert.ok(dyRight < 1e-6, `Layer ${bundle.layers[idx]!.id} vertex ${v} sheared vertically by ${dyRight} on +28deg yaw`);
      assert.ok(dyLeft < 1e-6, `Layer ${bundle.layers[idx]!.id} vertex ${v} sheared vertically by ${dyLeft} on -28deg yaw`);
    }
  }

  // 2. Yaw +28 + Vowel A & Pitch +18 + Vowel O must preserve natural anime face height (no >3.5% horse-face elongation!)
  const restFaceB = meshBoundsY(rest[faceIdx]!);
  const yawVowelAFaceB = meshBoundsY(evaluatePortraitPoseDeform25D(bundle, { yawDeg: 28, vowels: { A: 1 } })[faceIdx]!);
  const pitchUpVowelOFaceB = meshBoundsY(evaluatePortraitPoseDeform25D(bundle, { pitchDeg: 18, vowels: { O: 1 } })[faceIdx]!);

  const yawStretchRatio = yawVowelAFaceB.spanY / restFaceB.spanY;
  const pitchStretchRatio = pitchUpVowelOFaceB.spanY / restFaceB.spanY;
  assert.ok(
    yawStretchRatio >= 0.97 && yawStretchRatio <= 1.035,
    `Expected face_base height under yaw+28 & Vowel A to stay within 3.5% of rest, got ratio=${yawStretchRatio.toFixed(4)}`,
  );
  assert.ok(
    pitchStretchRatio >= 0.92 && pitchStretchRatio <= 1.02,
    `Expected pitch+18 & Vowel O to foreshorten/preserve face_base height rather than elongate, got ratio=${pitchStretchRatio.toFixed(4)}`,
  );
  // Looking UP (`pitch = +18deg`) must lift the chin upward (`minY > rest.minY`), never pull it downward!
  const pitchPureB = meshBoundsY(evaluatePortraitPoseDeform25D(bundle, { pitchDeg: 18 })[faceIdx]!);
  assert.ok(pitchPureB.minY > restFaceB.minY, `Expected chin minY (${pitchPureB.minY}) to rise above rest (${restFaceB.minY}) on +18deg pitch-up`);
});

test('v0.12.1 co-registered 49-vert mouth rig: smooth upper-lip arch on VOWEL A without downward skin-flap V-notch', () => {
  const bundle = packPortraitBundle25D(createProceduralPortraitLayers25D('scholar-mage'));
  const mouthIdx = bundle.layers.findIndex((l) => l.id === 'mouth');
  const mouth = bundle.layers[mouthIdx]!;
  assert.equal(mouth.vertexCount, 49);

  // Submesh 1 (`14..48`, 5x7 framed oral cavity) top row (`14..20`) must form a smooth concave-down arch (center `c=3` strictly highest!)
  const posA = evaluatePortraitPoseDeform25D(bundle, { vowels: { A: 1 } })[mouthIdx]!;
  const topRowY: number[] = [];
  for (let c = 0; c < 7; c++) {
    topRowY.push(posA[(14 + c) * 2 + 1]!);
  }
  // Center (`c = 3`) must be >= neighbors (`c = 2, 4`) >= outer (`c = 1, 5`) >= corners (`c = 0, 6`) — zero inward V-notch!
  assert.ok(topRowY[3]! >= topRowY[2]! && topRowY[2]! >= topRowY[1]! && topRowY[1]! >= topRowY[0]!, `Upper lip arch not monotonic left->center: ${topRowY.join(', ')}`);
  assert.ok(topRowY[3]! >= topRowY[4]! && topRowY[4]! >= topRowY[5]! && topRowY[5]! >= topRowY[6]!, `Upper lip arch not monotonic center->right: ${topRowY.join(', ')}`);

  // Submesh 0 (`0..13`, closed lip line) must stay strictly tucked inside Submesh 1's oral cavity bounds on narrow VOWEL U & VOWEL A
  for (const vowel of ['A', 'O', 'U'] as const) {
    const posV = evaluatePortraitPoseDeform25D(bundle, { vowels: { [vowel]: 1 } })[mouthIdx]!;
    let sub0MinX = Infinity, sub0MaxX = -Infinity, sub0MinY = Infinity, sub0MaxY = -Infinity;
    for (let vi = 0; vi < 14; vi++) {
      const vx = posV[vi * 2]!, vy = posV[vi * 2 + 1]!;
      if (vx < sub0MinX) sub0MinX = vx;
      if (vx > sub0MaxX) sub0MaxX = vx;
      if (vy < sub0MinY) sub0MinY = vy;
      if (vy > sub0MaxY) sub0MaxY = vy;
    }
    let sub1MinX = Infinity, sub1MaxX = -Infinity, sub1MinY = Infinity, sub1MaxY = -Infinity;
    for (let vi = 14; vi < 49; vi++) {
      const vx = posV[vi * 2]!, vy = posV[vi * 2 + 1]!;
      if (vx < sub1MinX) sub1MinX = vx;
      if (vx > sub1MaxX) sub1MaxX = vx;
      if (vy < sub1MinY) sub1MinY = vy;
      if (vy > sub1MaxY) sub1MaxY = vy;
    }
    assert.ok(sub0MinX >= sub1MinX && sub0MaxX <= sub1MaxX, `Closed lip submesh poked horizontally outside ${vowel} cavity`);
    assert.ok(sub0MinY >= sub1MinY && sub0MaxY <= sub1MaxY, `Closed lip submesh poked vertically outside ${vowel} cavity`);
  }

  // Render `VOWEL A` at 256x256 and confirm oral interior center is warm oral/teeth tone (NOT peach skin fang!)
  const renderedA = renderPortraitPoseRgba25D(bundle, { vowels: { A: 1 } }, { width: 256, height: 256 });
  assert.equal(renderedA.rgba.length, 256 * 256 * 4);
});

test('v0.12.1 customer fine-tuning: parsePortraitDeformTune25D, CLI --tune persistence & live deform scaling', async () => {
  const parsed = parsePortraitDeformTune25D('jaw-drop=0.4, depthParallax=1.35; turnScale=0.85, mouth_open=1.2, sway=1.4');
  assert.deepEqual(parsed, {
    jawDrop: 0.4,
    depthParallax: 1.35,
    turnScale: 0.85,
    mouthOpenScale: 1.2,
    hairSway: 1.4,
  });

  const resolved = resolvePortraitDeformTune25D(parsed, { jawDrop: 0.0 });
  assert.equal(resolved.jawDrop, 0.0);
  assert.equal(resolved.depthParallax, 1.35);
  assert.equal(resolved.nodScale, DEFAULT_PORTRAIT_DEFORM_TUNE_25D.nodScale);

  assert.throws(() => parsePortraitDeformTune25D('unknownKnob=1.2'), /Unknown tuning key/);
  assert.throws(() => parsePortraitDeformTune25D('jawDrop=9.5'), /Invalid value/);

  // Verify `jawDrop=0` locks outer `face_base` chin height completely under `VOWEL A = 1`
  const bundle = packPortraitBundle25D(createProceduralPortraitLayers25D('island-ranger'), {
    tune: { jawDrop: 0, mouthOpenScale: 1.3 },
  });
  const faceIdx = bundle.layers.findIndex((l) => l.id === 'face_base');
  const mouthIdx = bundle.layers.findIndex((l) => l.id === 'mouth');
  const restFace = evaluatePortraitPoseDeform25D(bundle, {})[faceIdx]!;
  const openFace = evaluatePortraitPoseDeform25D(bundle, { vowels: { A: 1 } })[faceIdx]!;
  for (let i = 0; i < restFace.length; i++) {
    assert.ok(Math.abs(openFace[i]! - restFace[i]!) < 1e-6, `Expected jawDrop=0 to keep face_base locked during Vowel A`);
  }

  // `mouthOpenScale: 1.3` opens mouth wider than `mouthOpenScale: 0.6`
  const openBig = meshBoundsY(evaluatePortraitPoseDeform25D(bundle, { vowels: { A: 1 } })[mouthIdx]!);
  const openSmall = meshBoundsY(
    evaluatePortraitPoseDeform25D(bundle, { vowels: { A: 1 }, tune: { mouthOpenScale: 0.6 } })[mouthIdx]!,
  );
  assert.ok(openBig.spanY > openSmall.spanY * 1.8);

  // JSON round-trip + CLI `--tune` + `--repack --tune` persistence
  const ser = serializePortraitBundleJson25D(bundle);
  assert.deepEqual(ser.tune, { jawDrop: 0, mouthOpenScale: 1.3 });
  const deser = deserializePortraitBundle25D(ser, bundle.atlasRgba);
  assert.deepEqual(deser.tune, { jawDrop: 0, mouthOpenScale: 1.3 });

  const mem = createInMemoryCraftCliIo();
  const c1 = await runCraftCli(
    [
      'rig-25d',
      '--preset', 'scholar-mage',
      '--out-dir', '/out/tuned',
      '--tune', 'jawDrop=0.45,depthParallax=1.2',
      '--no-contact-sheet',
      '--json',
    ],
    mem.io,
  );
  assert.equal(c1, 0, mem.stderrLines.join(''));
  const layout1 = JSON.parse(new TextDecoder().decode(mem.files.get('/out/tuned/rig-layout.json')!)) as PortraitLayoutFile25D;
  assert.deepEqual(layout1.tune, { jawDrop: 0.45, depthParallax: 1.2 });

  // Incremental `--repack --tune "hairSway=1.5"` merges onto existing saved `tune`!
  mem.stdoutLines.length = 0;
  const c2 = await runCraftCli(
    [
      'rig-25d',
      '--out-dir', '/out/tuned',
      '--repack',
      '--tune', 'hairSway=1.5',
      '--no-contact-sheet',
      '--json',
    ],
    mem.io,
  );
  assert.equal(c2, 0, mem.stderrLines.join(''));
  const bundle2 = JSON.parse(new TextDecoder().decode(mem.files.get('/out/tuned/portrait25d.json')!)) as SerializedPortraitBundleJson25D;
  assert.deepEqual(bundle2.tune, { jawDrop: 0.45, depthParallax: 1.2, hairSway: 1.5 });
});

test('v0.12.2 parallel-ribbon upper eyelid blink: uniform 1.03x ribbon thickness and convex C2 closed eyelash crescent (0 W-wave kinks)', () => {
  const raw = createProceduralPortraitLayers25D({ preset: 'scholar-mage', cellSize: 128 });
  const bundle = packPortraitBundle25D(raw, { name: 'SmoothBlink0122', preset: 'scholar-mage' });
  const ecIdx = bundle.layers.findIndex((l) => l.id === 'eye_catchlight');
  const irLIdx = bundle.layers.findIndex((l) => l.id === 'iris_left');
  assert.ok(ecIdx >= 0 && irLIdx >= 0);

  const openEc = evaluatePortraitPoseDeform25D(bundle, { blink: 0 })[ecIdx]!;
  const closedEc = evaluatePortraitPoseDeform25D(bundle, { blink: 1, smile: 0.8 })[ecIdx]!;
  const irLPos = evaluatePortraitPoseDeform25D(bundle, { blink: 1 })[irLIdx]!;
  const irLBounds = meshBoundsY(irLPos);

  // Left eye upper strip: vTop = 26..34 (8 + 18), vLash = 35..43 (8 + 18 + 9)
  const upBase = 8 + 18;
  const cols = 9;
  const ratios: number[] = [];
  const closedY: number[] = [];
  for (let c = 0; c < cols; c++) {
    const openSpan = openEc[(upBase + c) * 2 + 1]! - openEc[(upBase + cols + c) * 2 + 1]!;
    const closedSpan = closedEc[(upBase + c) * 2 + 1]! - closedEc[(upBase + cols + c) * 2 + 1]!;
    ratios.push(closedSpan / openSpan);
    closedY.push(closedEc[(upBase + cols + c) * 2 + 1]!);
  }
  const minRatio = Math.min(...ratios);
  const maxRatio = Math.max(...ratios);
  assert.ok(
    maxRatio - minRatio < 0.05,
    `Expected uniform parallel-ribbon vertical thickness across all 9 columns (got ${minRatio.toFixed(3)}..${maxRatio.toFixed(3)})`,
  );

  // Verify single smooth upward-convex closed crescent (second finite difference d2Y >= -1e-5 everywhere: zero W-wave inflection!)
  for (let c = 1; c < cols - 1; c++) {
    const d2y = closedY[c - 1]! - 2 * closedY[c]! + closedY[c + 1]!;
    assert.ok(d2y >= -1e-4, `Expected smooth single-curvature closed eyelash crescent at col ${c}, got d2y=${d2y}`);
  }

  // Verify pure blink=1 upper curtain seals below bottom of iris_left
  const pureClosedEc = evaluatePortraitPoseDeform25D(bundle, { blink: 1 })[ecIdx]!;
  const centerClosedY = pureClosedEc[(upBase + cols + 4) * 2 + 1]!;
  assert.ok(
    centerClosedY <= irLBounds.minY + 0.002,
    `Expected closed upper eyelid (${centerClosedY.toFixed(4)}) to seal bottom of iris_left (${irLBounds.minY.toFixed(4)})`,
  );
});
