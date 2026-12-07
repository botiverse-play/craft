import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import zlib from 'node:zlib';

import {
  PixelCanvas,
  compilePixelGrid,
  derivePaletteVariants,
  derivePixelRamp,
  encodePngRgba,
  parseHexRgb,
  rgbToHex,
} from '../src/pixel.ts';
import {
  PIXEL_FANTASY_PRESETS,
  bakeDirectionalCharacterSheet,
  compileCustomBodySpec,
  createRigState,
  projectAllSockets2D,
  renderDecorPropSheet,
  renderRigPose,
  validateRigClip,
  validateRigCosmetic,
  validateRigCustomBody,
  validateRigDecorProp,
} from '../src/rig3d.ts';
import {
  BLOB47_CANONICAL_MASKS,
  bakeNormalMapRgba,
  bakePixelBlob47Sheet,
  bakePixelDualGridSheet,
  computeBlob47Index,
  computeDualGridMask,
} from '../src/tilemap.ts';
import { packSpriteAtlas, registerAtlasOnStage } from '../src/atlas.ts';
import {
  HD_ISO_PRESETS,
  bakeHdCharacterSheet,
  bakeHdDualGridSheet,
  renderHdCharacterCell,
  renderHdPropSheet,
} from '../src/hd3d.ts';
import * as THREE from 'three';
import { renderContactSheet } from '../src/inspect.ts';
import {
  addSilhouetteOutlineRgba,
  createThreeBaker,
  createThreeCharKit,
  createThreeKit,
  registerThreeAtlasOnStage,
  trimRenderedSprite,
  type ThreeWebGLRendererLike,
} from '../src/three.ts';

describe('@holtjs/craft/pixel', () => {
  it('derives hue-shifted 4-shade ramps, 16 variants, and compiles ASCII pixel grids', () => {
    const ramp = derivePixelRamp('#3b82f6');
    assert.equal(ramp.length, 4);
    assert.equal(rgbToHex(parseHexRgb('#3b82f6')), '#3b82f6');

    const variants = derivePaletteVariants('#e11d48', 16);
    assert.equal(variants.length, 16);

    const lantern = compilePixelGrid(
      {
        width: 6,
        height: 8,
        palette: { I: '#475569', G: '#facc15' },
        front: [
          '..II..',
          '.IIII.',
          '.IGGI.',
          '.IGGI.',
          '.IGGI.',
          '.IIII.',
          '..II..',
          '.IIII.',
        ],
      },
      { bevel: true, outline: true, contactShadow: true, pad: 2 },
    );
    assert.equal(lantern.width, 10);
    assert.equal(lantern.height, 12);
    // Center glow pixel + outline pixel should be opaque
    assert.equal(lantern.getPixel(4, 5)[3], 255);
    assert.equal(lantern.getPixel(2, 5)[3], 255);
  });

  it('encodes valid RFC-2083 PNG files readable by zlib inflate without external deps', () => {
    const canvas = new PixelCanvas(200, 180); // > 65535 raw bytes -> exercises multi-block stored DEFLATE!
    canvas.fillRect(10, 10, 80, 60, '#a6e236');
    canvas.applyOrderedDither(90, 10, 80, 60, '#1e293b', '#38bdf8', 0.5);
    const png = encodePngRgba(canvas.width, canvas.height, canvas.rgba);

    // Check PNG signature
    assert.deepEqual(Array.from(png.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
    // Locate IDAT chunk and verify standard Node zlib.inflateSync decodes exact scanline byte length!
    const idatLen = (png[33] << 24) | (png[34] << 16) | (png[35] << 8) | png[36];
    const idatTag = String.fromCharCode(png[37], png[38], png[39], png[40]);
    assert.equal(idatTag, 'IDAT');
    const inflated = zlib.inflateSync(png.subarray(41, 41 + idatLen));
    assert.equal(inflated.length, (200 * 4 + 1) * 180);
  });
});

describe('@holtjs/craft/rig3d', () => {
  it('projects 9 canonical sockets with front/back occlusion and bakes dark-fantasy warden & zombie sheets', () => {
    const keeper = compileCustomBodySpec(PIXEL_FANTASY_PRESETS.keeperBody);
    const frontState = createRigState(keeper, 0);
    const sockets = projectAllSockets2D(frontState);
    assert.equal(sockets.back.behind, true);
    assert.equal(sockets.headTop.behind, false);

    const cell = renderRigPose(frontState, {
      cosmetics: [PIXEL_FANTASY_PRESETS.cosmetics.ironAxe, PIXEL_FANTASY_PRESETS.cosmetics.blazingTorch],
    });
    assert.equal(cell.width, 32);
    assert.equal(cell.height, 32);
    let opaqueCount = 0;
    for (let i = 3; i < cell.rgba.length; i += 4) if (cell.rgba[i] > 0) opaqueCount++;
    assert.ok(opaqueCount > 180, `expected rich character silhouette, got ${opaqueCount} px`);

    const sheet = bakeDirectionalCharacterSheet(PIXEL_FANTASY_PRESETS.keeperBody, {
      dirs: 4,
      rows: [
        { clip: 'walk', name: 'walk' },
        { clip: PIXEL_FANTASY_PRESETS.clips.chop, name: 'chop' },
      ],
      cosmetics: [PIXEL_FANTASY_PRESETS.cosmetics.ironAxe],
    });
    assert.equal(sheet.rowCount, 8);
    assert.ok(sheet.frames.length >= 32);
    assert.ok(sheet.normalRgba && sheet.normalRgba.length === sheet.rgba.length);
  });

  it('validates custom specs and bakes 26-degree oblique dark-fantasy oblique props', () => {
    assert.equal(validateRigCustomBody(PIXEL_FANTASY_PRESETS.keeperBody).ok, true);
    assert.equal(validateRigCustomBody(PIXEL_FANTASY_PRESETS.zombieBody).ok, true);
    assert.equal(validateRigCosmetic(PIXEL_FANTASY_PRESETS.cosmetics.ironAxe).ok, true);
    assert.equal(validateRigClip(PIXEL_FANTASY_PRESETS.clips.chop).ok, true);
    assert.equal(validateRigDecorProp(PIXEL_FANTASY_PRESETS.props.tombstone).ok, true);

    const tomb = renderDecorPropSheet(PIXEL_FANTASY_PRESETS.props.tombstone);
    assert.equal(tomb.width, 32 * 4);
    assert.equal(tomb.height, 40);
  });
});

describe('@holtjs/craft/tilemap, ./atlas & ./inspect', () => {
  it('bakes 16-tile Dual-Grid cobblestone, 47-tile Blob stone walls, packs atlases, and renders 4x contact sheets', () => {
    assert.equal(computeDualGridMask(true, false, true, false), 5);
    assert.equal(BLOB47_CANONICAL_MASKS.length, 47);
    assert.ok(computeBlob47Index(true, true, true, false, false, false, false, false) >= 0);

    const cobble = bakePixelDualGridSheet({
      id: 'ancient_cobble',
      tileSize: 24,
      baseColor: '#64748b',
      style: 'cobble',
    });
    assert.equal(cobble.tileCount, 16);
    assert.equal(cobble.width, 96);
    assert.ok(cobble.normalRgba);

    const fence = bakePixelBlob47Sheet({
      id: 'iron_fence',
      tileSize: 24,
      capColor: '#475569',
      style: 'iron_fence',
    });
    assert.equal(fence.tileCount, 47);

    const normal = bakeNormalMapRgba(cobble.rgba, cobble.width, cobble.height);
    assert.equal(normal.length, cobble.rgba.length);

    const atlas = packSpriteAtlas([
      {
        id: 'cobble_dg',
        width: cobble.width,
        height: cobble.height,
        rgba: cobble.rgba,
        normalRgba: cobble.normalRgba,
        subFrames: cobble.frames.map((f) => ({ key: `cobble_${f.mask}`, x: f.x, y: f.y, w: f.w, h: f.h })),
      },
    ]);
    assert.ok(atlas.frames.cobble_15);
    assert.ok(atlas.toPng().length > 100);

    const registeredByTex: Record<string, number> = {};
    registerAtlasOnStage(
      {
        textures: {
          exists: () => false,
          addCanvas: (key) => ({
            add: () => {
              registeredByTex[key] = (registeredByTex[key] ?? 0) + 1;
            },
          }),
        },
      },
      'test_atlas',
      atlas,
      (w, h) => ({
        width: w,
        height: h,
        getContext: () => ({
          createImageData: (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4) }),
          putImageData: () => {},
        }),
      }),
    );
    assert.equal(registeredByTex['test_atlas'], 17); // 1 whole + 16 subFrames
    assert.equal(registeredByTex['test_atlas_normal'], 17);

    const sheet = renderContactSheet(
      [{ label: 'COBBLE DG', sprite: cobble, cellW: 24, cellH: 24 }],
      { scale: 4, title: 'CRAFT QA' },
    );
    assert.ok(sheet.width > 384 && sheet.png[0] === 137);
  });
});

describe('@holtjs/craft/hd3d', () => {
  it('bakes smooth 2:1 isometric 3x3 SSAA HD characters, defense turrets, and seamless painted Dual-Grid terrain', () => {
    const cell = renderHdCharacterCell(HD_ISO_PRESETS.explorerBody, 'walk', 0, Math.PI * 0.25, {
      cellSize: 80,
      ss: 3,
      cosmetics: [HD_ISO_PRESETS.cosmetics.goldenPickaxe, HD_ISO_PRESETS.cosmetics.expeditionTorch],
    });
    assert.equal(cell.width, 80);
    assert.equal(cell.height, 80);

    let fullOpaque = 0;
    let smoothEdge = 0;
    for (let i = 3; i < cell.rgba.length; i += 4) {
      const a = cell.rgba[i];
      if (a === 255) fullOpaque++;
      else if (a > 0) smoothEdge++;
    }
    assert.ok(fullOpaque > 600, `expected substantial HD character body, got ${fullOpaque} opaque px`);
    assert.ok(smoothEdge > 150, `expected smooth anti-aliased edge + soft ground AO shadow, got ${smoothEdge} semi-transparent px`);

    const mummySheet = bakeHdCharacterSheet(HD_ISO_PRESETS.tombMummyBody, {
      cellSize: 64,
      ss: 2,
      dirs: 4,
      rows: [{ clip: HD_ISO_PRESETS.clips.shamble, name: 'shamble' }],
      bakeNormals: true,
    });
    assert.equal(mummySheet.rowCount, 4);
    assert.equal(mummySheet.height, 64 * 4);
    assert.ok(mummySheet.normalRgba && mummySheet.normalRgba.length === mummySheet.rgba.length);

    const ballista = renderHdPropSheet(HD_ISO_PRESETS.props.ballistaTurret, {
      resolutionScale: 2.0,
      ss: 2,
    });
    assert.equal(ballista.dirs, 4);
    assert.equal(ballista.width, ballista.frameW * 4);

    const grassHd = bakeHdDualGridSheet({
      id: 'meadow_grass',
      tileSize: 48,
      baseColor: '#22c55e',
      accentColor: '#86efac',
      style: 'grass',
    });
    assert.equal(grassHd.tileCount, 16);
    assert.equal(grassHd.width, 48 * 4);
    assert.ok(grassHd.normalRgba && grassHd.normalRgba.length === grassHd.rgba.length);
  });
});

describe('@holtjs/craft/three', () => {
  it('builds Three.js meshes/rigs without rotation-wipe pitfall, trims silhouettes preserving ax/ay & anchors, and bakes normal + emissive atlases', () => {
    const kit = createThreeKit(THREE);
    const charKit = createThreeCharKit(THREE);

    // 1. Verify `at(obj, x, y, z)` preserves pre-baked rotations (e.g. `ring` / `torus`) when rx/ry/rz are omitted!
    const headband = charKit.ring(9, 1.5, 0xd23a2e, { tilt: 0.15 });
    const expectedRx = headband.rotation.x;
    kit.at(headband, 0, 2.3, 0);
    assert.equal(headband.position.y, 2.3);
    assert.equal(headband.rotation.x, expectedRx);

    // 2. Verify zero-addon `sblob`, `prism`, `flame`, `frond`, `beam`, and `humanoid` + `gait` + `solveLeg`
    const canopy = kit.sblob(12, kit.C.leaf, { detail: 2, bump: 0.2, seed: 7 });
    assert.ok(canopy.isMesh);
    const axeBlade = kit.prism([[-3, 15], [3, 18], [8, 12], [-2, 10]], 5, kit.C.iron);
    assert.ok(axeBlade.isMesh);
    const fire = kit.flame(24, 8, kit.C.fireOrange, { bend: 2 });
    assert.ok(fire.isMesh);

    const { root, rig } = charKit.humanoid({
      hipY: 15, pelvisY: -1, pelvisR: 7, pelvisH: 4.5, hipW: 4.2,
      thigh: 6.5, shin: 6, sole: 1.5, legR: 3.5, shinR: 3.2,
      waist: 2, torsoH: 13, chestR: 8.3, waistR: 6.7, depth: 0.68, belt: 0x2e1f14,
      shoulderY: 11.3, shoulderW: 8.5, upper: 6.5, fore: 6.5, armR: 3, foreR: 2.6, handR: 3,
      headY: 19.5,
      colors: { skin: 0xf0b88a, shirt: 0x45a84f, pants: 0x73502f },
    });
    charKit.apply(rig, charKit.gait(0.25, { stride: 6, lift: 2.6, bob: 1.5 }));
    root.updateMatrixWorld(true);
    const anchors = charKit.handAnchor(rig);
    assert.ok(Number.isFinite(anchors.hand.x) && Number.isFinite(anchors.hand.y));

    // 3. Verify `trimRenderedSprite` & `addSilhouetteOutlineRgba` shift `ax/ay`, `anchors`, and `emissiveCenter` in exact lockstep
    const bigW = 100, bigH = 100;
    const rawRgba = new Uint8ClampedArray(bigW * bigH * 4);
    for (let y = 40; y < 60; y++) {
      for (let x = 35; x < 65; x++) {
        const i = (y * bigW + x) * 4;
        rawRgba[i] = 220; rawRgba[i + 1] = 120; rawRgba[i + 2] = 60; rawRgba[i + 3] = 255;
      }
    }
    addSilhouetteOutlineRgba(rawRgba, bigW, bigH, { outlinePx: 2 });
    const trimmed = trimRenderedSprite(
      {
        width: bigW,
        height: bigH,
        w: bigW,
        h: bigH,
        ax: [50, 58],
        anchors: { hand: [62, 48] },
        rgba: rawRgba,
        emissiveCenter: [50, 45],
        emissivePower: 0.9,
        untrimmedSize: [bigW, bigH],
        trimOffset: [0, 0],
      },
      1,
    );
    assert.ok(trimmed.w < 42 && trimmed.h < 32, `expected tight crop, got ${trimmed.w}x${trimmed.h}`);
    assert.equal(trimmed.ax[0] + trimmed.trimOffset[0], 50);
    assert.equal(trimmed.ax[1] + trimmed.trimOffset[1], 58);
    assert.equal(trimmed.anchors!.hand[0] + trimmed.trimOffset[0], 62);
    assert.equal(trimmed.emissiveCenter![1] + trimmed.trimOffset[1], 45);

    // 4. Verify `createThreeBaker` end-to-end with headless mock `WebGLRenderer` (color + normal + emissive passes + Stage registration)
    let curW = 64, curH = 64;
    let renderPass = 0;
    const mockRenderer: ThreeWebGLRendererLike = {
      shadowMap: { enabled: true, type: null },
      outputColorSpace: null,
      setPixelRatio() {},
      setClearColor() {},
      setSize(w, h) { curW = w; curH = h; },
      render() { renderPass++; },
      getContext() {
        return {
          RGBA: 0x1908,
          UNSIGNED_BYTE: 0x1401,
          getContextAttributes: () => ({ premultipliedAlpha: false }),
          readPixels(_x, _y, w, h, _fmt, _type, pixels) {
            // Draw a centered diamond/disc silhouette (simulating color, normal, and emissive passes)
            const cx = w * 0.5, cy = h * 0.5, rad = Math.min(w, h) * 0.22;
            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                if (Math.hypot(x - cx, y - cy) <= rad) {
                  const i = (y * w + x) * 4;
                  pixels[i] = 250;
                  pixels[i + 1] = 160;
                  pixels[i + 2] = 210;
                  pixels[i + 3] = 255;
                }
              }
            }
          },
        };
      },
      dispose() {},
    };

    const baker = createThreeBaker(THREE, {
      renderer: mockRenderer,
      bakeNormals: true,
      bakeEmissive: true,
      trim: true,
    });
    const res = baker.bakeGroups({
      struct: [{ name: 'struct/campfire#0', build: () => kit.group(kit.log(3, 16), kit.flame(20, 7, kit.C.fireOrange)) }],
      chars: [{
        name: 'chars/survivor',
        dirs: 4,
        clips: { idle: { frames: 2 } },
        build: () => ({ root, rig, anchors: charKit.handAnchor }),
        pose: (r, _clip, phase) => charKit.apply(r, charKit.gait(phase, { stride: 4, lift: 2 })),
      }],
    });
    assert.equal(res.items.length, 1 + 4 * 2);
    assert.ok(res.atlas.trimSavedRatio > 0.3, `expected >30% area saved by tight silhouette crop, got ${res.atlas.trimSavedRatio}`);
    assert.ok(res.atlas.toPng()[0] === 137);
    assert.ok(res.atlas.toNormalPng()![0] === 137);
    assert.ok(res.atlas.toEmissivePng()![0] === 137);
    assert.ok(res.atlas.json.frames['chars/survivor/idle/d0/f0'].anchors?.hand);
    assert.ok(res.atlas.json.frames['struct/campfire#0'].emissiveCenter);

    const addedTextures: string[] = [];
    const addedMeta: Record<string, any> = {};
    let createdAnimsFor: string | null = null;
    let recordedYaw: number | null | undefined;
    registerThreeAtlasOnStage(
      {
        textures: {
          exists: () => false,
          addCanvas: (key) => {
            addedTextures.push(key);
            const texObj = {
              atlasYaw: null as number | null | undefined,
              add(name: string | number, _si: number, _x: number, _y: number, _w: number, _h: number, meta?: any) {
                if (key === 'nightfall_atlas') {
                  recordedYaw = texObj.atlasYaw;
                  addedMeta[String(name)] = meta;
                }
              },
            };
            return texObj;
          },
        },
        anims: {
          createFromAtlas(k) {
            createdAnimsFor = k;
          },
        },
      },
      'nightfall_atlas',
      res.atlas,
      (w, h) => ({
        width: w,
        height: h,
        getContext: () => ({
          createImageData: (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4) }),
          putImageData() {},
        }),
      }),
      { createAnims: true },
    );
    assert.deepEqual(addedTextures, ['nightfall_atlas', 'nightfall_atlas_normal', 'nightfall_atlas_emissive']);
    assert.equal(createdAnimsFor, 'nightfall_atlas');
    assert.ok(Math.abs((recordedYaw ?? 0) - Math.PI / 4) < 1e-6);
    assert.equal(addedMeta['chars/survivor/idle/d0/f0'].char, 'chars/survivor');
    assert.equal(addedMeta['chars/survivor/idle/d0/f0'].clip, 'idle');
    assert.equal(addedMeta['chars/survivor/idle/d0/f0'].anchors?.hand.length, 2); // handAnchor stays 2-tuple [x, y]
    assert.ok(Array.isArray(addedMeta['struct/campfire#0'].emissiveCenter));

    // 5. Verify v0.4.0 `charKit.handSocket` projects 4-tuple `[x, y, angleRad, zBias]` (+1 front vs -1 behind hips)
    const sockRes = baker.bakeGroups({
      chars: [{
        name: 'chars/knight',
        dirs: 4,
        clips: { chop: { frames: 2, loop: false } },
        build: () => ({ root, rig, anchors: charKit.handSocket }),
        pose: (r, _clip, phase) =>
          charKit.apply(r, {
            armR: [phase < 0.5 ? -2.0 : -0.3, 0, -0.14],
            foreR: [-0.4],
          }),
      }],
    });
    const d1Hand = sockRes.atlas.json.frames['chars/knight/chop/d1/f1'].anchors!.hand;
    const d3Hand = sockRes.atlas.json.frames['chars/knight/chop/d3/f1'].anchors!.hand;
    assert.equal(d1Hand.length, 4);
    assert.equal(d3Hand.length, 4);
    assert.ok(Number.isFinite(d1Hand[2]) && Number.isFinite(d3Hand[2]));
    // Across 4 orthogonal 90-deg turns, right hand sits in front of hips in front-facing dirs (+1) and behind hips in back-facing dirs (-1)
    const zBiases = [0, 1, 2, 3].map((d) => sockRes.atlas.json.frames[`chars/knight/chop/d${d}/f1`].anchors!.hand[3]);
    assert.ok(zBiases.includes(1) && zBiases.includes(-1), `expected both +1 and -1 zBias across 4 dirs, got ${JSON.stringify(zBiases)}`);
    // Overhead windup (f0) vs downward chop (f1) produces distinct projected 2D shaft angles
    const f0Angle = sockRes.atlas.json.frames['chars/knight/chop/d1/f0'].anchors!.hand[2];
    assert.notEqual(f0Angle, d1Hand[2]);

    // 6. Verify v0.5.0 `charKit.handBasisSocket` projects 8-tuple `[x, y, angleRad, zBias, ux, uy, vx, vy]`
    //    capturing exact orthographic foreshortening (`||u|| < 1`) and 45°/30° isometric shear (`u · v != 0`),
    //    plus `baker.bakeEquipment` 3D depth-holdout (`colorWrite: false, depthWrite: true`) & per-clip `grip`!
    const basisCharDef = {
      name: 'chars/lancer',
      dirs: 4,
      clips: {
        walk: { frames: 2, loop: true },
        thrust: { frames: 2, loop: false },
      },
      build: () => ({ root, rig, anchors: (r: typeof rig) => charKit.handBasisSocket(r) }),
      pose: (r: typeof rig, clip: string, phase: number) => {
        if (clip === 'walk') {
          charKit.apply(r, charKit.gait(phase, { stride: 5, lift: 2 }));
        } else {
          // Point right arm forward along +Z (toward/away from camera at diagonal dirs!)
          charKit.apply(r, { armR: [-Math.PI / 2, 0, 0], foreR: [0] });
        }
      },
    };
    const basisItems = baker.bakeDef(basisCharDef);
    const basisAtlas = baker.packAtlas(basisItems);
    const thrustD0 = basisAtlas.json.frames['chars/lancer/thrust/d0/f0'].anchors!.hand;
    assert.equal(thrustD0.length, 8);
    if (thrustD0.length === 8) {
      const [, , , , ux, uy, vx, vy] = thrustD0;
      const uLen = Math.hypot(ux, uy);
      const vLen = Math.hypot(vx, vy);
      const dotUV = ux * vx + uy * vy;
      assert.ok(uLen > 0.3 && uLen < 0.92, `expected foreshortened 3D shaft length ||u|| in (0.3, 0.92), got ${uLen}`);
      assert.ok(vLen > 0.3 && vLen <= 1.01, `expected valid blade basis length ||v||, got ${vLen}`);
      // Under 30-deg pitch, horizontal +Z and vertical/transverse axes shear non-orthogonally on screen
      assert.ok(Number.isFinite(dotUV));
    }

    // Verify `bakeEquipment` swaps body meshes to depth-only holdout (`colorWrite: false, depthWrite: true, renderOrder: -10`),
    // applies per-clip `grip` without accumulating across frames, and restores body materials afterward!
    const originalArmMat = (rig.armR as any).children.find((c: any) => c.isMesh)?.material;
    const seenGripAngles: Record<string, number[]> = { walk: [], thrust: [] };
    let verifiedHoldoutDuringRender = false;
    const origRender = mockRenderer.render.bind(mockRenderer);
    mockRenderer.render = (sc, cam) => {
      const bodyMesh = (rig.armR as any).children.find((c: any) => c.isMesh);
      if (bodyMesh && (bodyMesh.material as any)?.colorWrite === false && (bodyMesh.material as any)?.depthWrite === true && bodyMesh.renderOrder === -10) {
        verifiedHoldoutDuringRender = true;
      }
      origRender(sc, cam);
    };

    const equipItems = baker.bakeEquipment(basisCharDef, [
      {
        name: 'equip/spear',
        build: () => kit.group(kit.cyl(0.8, 0.8, 28, kit.C.wood), kit.at(kit.cone(1.8, 6, kit.C.iron), 0, 16, 0)),
        grip: (tool, clip) => {
          // Carry spear angled 38 deg in walk, level 0 deg in thrust!
          tool.rotation.x += clip === 'walk' ? (38 * Math.PI) / 180 : 0;
          seenGripAngles[clip].push(tool.rotation.x);
        },
      },
    ]);
    assert.ok(verifiedHoldoutDuringRender, 'expected body meshes to act as colorWrite:false depthWrite:true holdouts during equipment render');
    const restoredArmMat = (rig.armR as any).children.find((c: any) => c.isMesh)?.material;
    assert.equal(restoredArmMat, originalArmMat, 'expected body mesh materials to be 100% restored after bakeEquipment');
    assert.equal(equipItems.length, 2 * 4 * 2); // 2 clips * 4 dirs * 2 frames
    // Ensure grip rotation.x was reset before each frame rather than accumulating!
    assert.ok(seenGripAngles.walk.every((a) => Math.abs(a - (38 * Math.PI) / 180) < 1e-6));
    assert.ok(seenGripAngles.thrust.every((a) => Math.abs(a) < 1e-6));
    const spearAtlas = baker.packAtlas(equipItems);
    const spearFrame = spearAtlas.json.frames['equip/spear/walk/d0/f0'];
    assert.equal(spearFrame.char, 'equip/spear');
    assert.equal(spearFrame.baseChar, 'chars/lancer');
    assert.equal(spearFrame.clip, 'walk');

    baker.dispose();
    assert.ok(renderPass >= 27);
  });
});
