import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildStylized3DPrompt,
  createAi3dMcpTools,
  createCozyChibiVillagerGlb,
  createStylizedQuadrupedGlb,
  createTripo3DClient,
  designChibiCharacterWithOar,
  inspectGlbBytes3D,
  normalizeGlbBytes3D,
  prepareReferenceImageFor3D,
  runStylizedCharacterPipeline3D,
  type Ai3dFetchLike,
  type Ai3dHttpResponseLike,
  type CraftOarSessionLike,
} from '../src/ai3d.ts';

function mockJsonRes(obj: unknown, status = 200): Ai3dHttpResponseLike {
  const txt = JSON.stringify(obj);
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return txt;
    },
    async arrayBuffer() {
      return new ArrayBuffer(0);
    },
  };
}

function mockBinRes(bytes: Uint8Array, status = 200): Ai3dHttpResponseLike {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return '';
    },
    async arrayBuffer() {
      return bytes.slice().buffer;
    },
  };
}

test('v0.8.0 @holtjs/craft/ai3d: prepareReferenceImageFor3D crops/pads 1:1 studio PNG & extracts regional photo palette', () => {
  const w = 120;
  const h = 180;
  const rgba = new Uint8Array(w * h * 4);
  // Fill opaque light-gray background `(242, 242, 242, 255)`
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 242;
    rgba[i + 1] = 242;
    rgba[i + 2] = 242;
    rgba[i + 3] = 255;
  }

  // Paint off-center portrait subject (`x = 24..78`, `y = 20..150`):
  // - Top (`y = 20..48`): chestnut hair/hat `#6e473b` (`110, 71, 59`)
  // - Face (`y = 49..78`): warm peach skin `(248, 210, 182)`
  // - Mid (`y = 79..122`): mint tunic `(72, 184, 160)` + saturated coral scarf `(242, 92, 84)`
  // - Lower (`y = 123..150`): navy shoes `(54, 69, 98)`
  const fillRect = (x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const o = (y * w + x) * 4;
        rgba[o] = r;
        rgba[o + 1] = g;
        rgba[o + 2] = b;
        rgba[o + 3] = 255;
      }
    }
  };
  fillRect(28, 20, 74, 48, 110, 71, 59);
  fillRect(32, 49, 70, 78, 248, 210, 182);
  fillRect(24, 79, 78, 122, 72, 184, 160);
  fillRect(36, 80, 66, 88, 242, 92, 84);
  fillRect(30, 123, 72, 150, 54, 69, 98);

  const prep = prepareReferenceImageFor3D(rgba, w, h, { targetSize: 256, marginRatio: 0.12 });
  assert.equal(prep.width, 256);
  assert.equal(prep.height, 256);
  // PNG magic header `89 50 4E 47`
  assert.equal(prep.pngBytes[0], 0x89);
  assert.equal(prep.pngBytes[1], 0x50);
  assert.equal(prep.subjectBounds.minX, 24);
  assert.equal(prep.subjectBounds.maxX, 78);
  assert.equal(prep.subjectBounds.minY, 20);
  assert.equal(prep.subjectBounds.maxY, 150);

  assert.equal(prep.palette.accentHex, '#f25c54');
  assert.ok(prep.palette.skinHex.startsWith('#f'), `expected warm peach skin hex, got ${prep.palette.skinHex}`);

  const built = buildStylized3DPrompt('smiling island botanist', {
    preset: 'cozy-island-chibi',
    paletteHint: prep.palette,
  });
  assert.ok(built.prompt.includes('2.1:1'));
  assert.ok(built.prompt.includes('35-degree A-pose'));
  assert.ok(built.prompt.includes('#f25c54'));
});

test('v0.8.0 @holtjs/craft/ai3d: createCozyChibiVillagerGlb & createStylizedQuadrupedGlb produce grounded skinned .glb files with keyframe clips', () => {
  const villagerGlb = createCozyChibiVillagerGlb({
    name: 'Maple',
    headwear: 'straw-hat',
    outfitHex: '#5bb5a2',
    accentHex: '#f4a261',
    targetHeightMeters: 1.35,
  });
  const vRep = inspectGlbBytes3D(villagerGlb);
  assert.equal(vRep.skinCount, 1);
  assert.equal(vRep.isRiggedHumanoid, true);
  assert.equal(vRep.isRiggedQuadruped, false);
  assert.equal(vRep.jointNames.length, 19);
  assert.deepEqual(vRep.animationNames, ['idle', 'walk', 'wave', 'talk']);
  assert.ok(Math.abs(vRep.boundsMin[1] - 0) < 1e-3, `villager shoes must touch y=0, got ${vRep.boundsMin[1]}`);
  assert.ok(Math.abs(vRep.size[1] - 1.35) < 1e-2, `villager height must normalize to 1.35m, got ${vRep.size[1]}`);
  assert.ok(vRep.triangleCount > 400, `expected smooth rounded chibi mesh > 400 tris, got ${vRep.triangleCount}`);
  // Verify embedded PNG palette `baseColorTexture` is present in JSON chunk
  const jsonLen = new DataView(villagerGlb.buffer, villagerGlb.byteOffset, villagerGlb.byteLength).getUint32(12, true);
  const vJson = JSON.parse(Buffer.from(villagerGlb.subarray(20, 20 + jsonLen)).toString('utf8'));
  assert.equal(vJson.images?.[0]?.mimeType, 'image/png');
  assert.equal(vJson.materials?.[0]?.pbrMetallicRoughness?.baseColorTexture?.index, 0);

  // Verify 100% outward-facing CCW triangle winding (`cross(p1 - p0, p2 - p0) . avgNormal > 0`)!
  const binOff = 20 + jsonLen + 8;
  const binSlice = villagerGlb.subarray(binOff);
  const posBv = vJson.bufferViews[vJson.accessors[vJson.meshes[0].primitives[0].attributes.POSITION].bufferView];
  const nrmBv = vJson.bufferViews[vJson.accessors[vJson.meshes[0].primitives[0].attributes.NORMAL].bufferView];
  const idxBv = vJson.bufferViews[vJson.accessors[vJson.meshes[0].primitives[0].indices].bufferView];
  const posF = new Float32Array(binSlice.buffer, binSlice.byteOffset + posBv.byteOffset, posBv.byteLength / 4);
  const nrmF = new Float32Array(binSlice.buffer, binSlice.byteOffset + nrmBv.byteOffset, nrmBv.byteLength / 4);
  const idxU = new Uint32Array(binSlice.buffer, binSlice.byteOffset + idxBv.byteOffset, idxBv.byteLength / 4);
  let nonDegenerate = 0;
  let outward = 0;
  for (let t = 0; t + 2 < idxU.length; t += 3) {
    const i0 = idxU[t]!, i1 = idxU[t + 1]!, i2 = idxU[t + 2]!;
    const e1x = posF[i1 * 3]! - posF[i0 * 3]!, e1y = posF[i1 * 3 + 1]! - posF[i0 * 3 + 1]!, e1z = posF[i1 * 3 + 2]! - posF[i0 * 3 + 2]!;
    const e2x = posF[i2 * 3]! - posF[i0 * 3]!, e2y = posF[i2 * 3 + 1]! - posF[i0 * 3 + 1]!, e2z = posF[i2 * 3 + 2]! - posF[i0 * 3 + 2]!;
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const area2 = Math.hypot(cx, cy, cz);
    if (area2 < 1e-7) continue;
    nonDegenerate++;
    const nx = nrmF[i0 * 3]! + nrmF[i1 * 3]! + nrmF[i2 * 3]!;
    const ny = nrmF[i0 * 3 + 1]! + nrmF[i1 * 3 + 1]! + nrmF[i2 * 3 + 1]!;
    const nz = nrmF[i0 * 3 + 2]! + nrmF[i1 * 3 + 2]! + nrmF[i2 * 3 + 2]!;
    if (cx * nx + cy * ny + cz * nz > 0) outward++;
  }
  assert.equal(outward, nonDegenerate, `all ${nonDegenerate} non-degenerate triangles must have outward CCW winding`);

  const wolfGlb = createStylizedQuadrupedGlb({
    name: 'TimberWolf',
    coatHex: '#6b7280',
    targetHeightMeters: 0.78,
  });
  const wRep = inspectGlbBytes3D(wolfGlb);
  assert.equal(wRep.skinCount, 1);
  assert.equal(wRep.isRiggedQuadruped, true);
  assert.equal(wRep.jointNames.length, 16);
  assert.deepEqual(wRep.animationNames, ['idle', 'walk']);
  assert.ok(Math.abs(wRep.boundsMin[1] - 0) < 1e-3, `wolf paws must touch y=0, got ${wRep.boundsMin[1]}`);
  assert.ok(Math.abs(wRep.size[1] - 0.78) < 1e-2, `wolf height must normalize to 0.78m, got ${wRep.size[1]}`);
});

test('v0.8.0 @holtjs/craft/ai3d: Tripo3D OpenAPI v3 Image -> Model -> Auto-Rig -> Retarget -> Normalized .glb pipeline', async () => {
  const unscaledRawGlb = normalizeGlbBytes3D(
    createCozyChibiVillagerGlb({ name: 'TripoRaw', headwear: 'beret', targetHeightMeters: 2.8 }),
    { targetHeightMeters: 2.8, groundY: -1.4, stylePreset: null },
  ).glb;

  const calls: Array<{ method: string; url: string; body?: any }> = [];
  const mockFetch: Ai3dFetchLike = async (url, init) => {
    const method = String(init?.method ?? 'GET');
    let parsedBody: any;
    if (typeof init?.body === 'string') parsedBody = JSON.parse(init.body);
    calls.push({ method, url, body: parsedBody });

    if (url.endsWith('/v3/upload')) {
      return mockJsonRes({ code: 0, data: { file_token: 'tok_ref_png_01' } });
    }
    if (url.endsWith('/v3/generation/image-to-model')) {
      return mockJsonRes({ code: 0, data: { task_id: 'task_gen_01' } });
    }
    if (url.endsWith('/v3/animations/rig')) {
      return mockJsonRes({ code: 0, data: { task_id: 'task_rig_01' } });
    }
    if (url.endsWith('/v3/animations/retarget')) {
      return mockJsonRes({ code: 0, data: { task_id: 'task_ret_01' } });
    }
    if (url.includes('/v3/task/')) {
      const tid = url.split('/').pop()!;
      return mockJsonRes({
        code: 0,
        data: {
          task_id: tid,
          status: 'SUCCESS',
          progress: 100,
          output: { pbr_model: `https://cdn.example.test/${tid}.glb` },
        },
      });
    }
    if (url.endsWith('.glb')) {
      return mockBinRes(unscaledRawGlb);
    }
    return mockJsonRes({ error: 'Not Found' }, 404);
  };

  const tripoClient = createTripo3DClient({
    apiKey: 'test_placeholder_token',
    apiVersion: 'v3',
    fetchImpl: mockFetch,
    pollIntervalMs: 5,
  });

  const tinyPhoto = new Uint8Array(32 * 32 * 4).fill(220);
  const stages: string[] = [];
  const res = await runStylizedCharacterPipeline3D({
    name: 'PhotoVillager',
    subject: 'cozy artist villager with red beret',
    stylePreset: 'cozy-island-chibi',
    referenceImage: { width: 32, height: 32, rgba: tinyPhoto },
    provider: 'tripo',
    tripoClient,
    skeletonSpec: 'tripo',
    retargetAnimations: ['preset:biped:idle', 'preset:biped:walk'],
    targetHeightMeters: 1.35,
    onStage: (s) => stages.push(s),
  });

  assert.equal(res.providerUsed, 'tripo');
  assert.deepEqual(res.taskIds, ['task_gen_01', 'task_rig_01', 'task_ret_01']);
  assert.ok(stages.includes('upload_image') && stages.includes('auto_rig') && stages.includes('retarget'));
  assert.ok(Math.abs(res.report.boundsMin[1] - 0) < 1e-3, 'downloaded 2.8m ungrounded GLB must ground to y=0');
  assert.ok(Math.abs(res.report.size[1] - 1.35) < 1e-2, 'downloaded 2.8m GLB must normalize to 1.35m chibi height');

  const rigCall = calls.find((c) => c.url.endsWith('/v3/animations/rig'))!;
  assert.equal(rigCall.body.rig_type, 'biped');
  assert.equal(rigCall.body.spec, 'tripo');
});

test('v0.8.0 @holtjs/craft/ai3d: @botiverse/oar multimodal vision designChibiCharacterWithOar & createAi3dMcpTools HostTool', async () => {
  let receivedImages: ReadonlyArray<{ readonly path: string }> | undefined;
  const observers = new Set<(ev: any) => void>();

  const mockOarSession: CraftOarSessionLike = {
    async prompt(_input, opts) {
      receivedImages = opts?.images;
      void Promise.resolve().then(() => {
        for (const fn of observers) {
          fn({
            kind: 'text_delta',
            agentPath: [],
            text: JSON.stringify({
              name: 'Clover',
              subjectPrompt: 'friendly botanist with leaf sprout and sage apron',
              headwear: 'leaf-sprout',
              skinHex: '#ffe0c8',
              hairHex: '#5c4033',
              outfitHex: '#6ab089',
              accentHex: '#f6bd60',
            }),
          });
          fn({
            kind: 'turn_ended',
            agentPath: [],
            outcome: { kind: 'completed' },
          });
        }
      });
      return { kind: 'accepted' };
    },
    events(fn) {
      observers.add(fn);
      return () => observers.delete(fn);
    },
  };

  const design = await designChibiCharacterWithOar(mockOarSession, {
    imagePath: '/tmp/reference-portrait.png',
    userInstruction: 'Make a cozy plant-loving island villager',
  });
  assert.equal(receivedImages?.[0]?.path, '/tmp/reference-portrait.png');
  assert.equal(design.name, 'Clover');
  assert.equal(design.headwear, 'leaf-sprout');
  assert.equal(design.outfitHex, '#6ab089');

  // Execute `generate_stylized_character_glb` OAR MCP HostTool
  let spawnedGlb: Uint8Array | null = null;
  const mcpTools = createAi3dMcpTools({
    onAssetGenerated({ glb }) {
      spawnedGlb = glb;
    },
  });
  assert.equal(mcpTools.length, 1);
  const outJson = await mcpTools[0]!.handler(
    {
      name: design.name,
      subject: design.subjectPrompt,
      headwear: design.headwear,
      skinHex: design.skinHex,
      hairHex: design.hairHex,
      outfitHex: design.outfitHex,
      accentHex: design.accentHex,
    },
    { signal: { aborted: false } },
  );
  const parsed = JSON.parse(outJson);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.jointCount, 19);
  assert.ok(spawnedGlb && spawnedGlb.byteLength > 2000);
});
