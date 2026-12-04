// 3D primitive scene builder & 2D screen-AABB culling (`engine/rig-render-geom.ts`).
// Pure zero-DOM module re-exporting material/raycasting math from `./rig-render-math.ts`.
import {
  RIG_CAMERA_GROUND_Y,
  RIG_COS_E,
  RIG_SIN_E,
  getBodySockets,
  mat4Compose,
  mat4Invert,
  mat4Mul,
  mat4TransformPoint,
  quatFromEuler,
  quatFromUnitVectors,
  type Mat4,
  type Quat,
  type RigBoneName,
  type RigPoseState,
  type Vec3,
} from './rig-core.ts';
import type { RigCosmeticSpec, RigPrimitiveSpec } from './rig-assets.ts';
import {
  BODY_EYES,
  GRP,
  MAT_BLUSH,
  MAT_CREAM,
  MAT_EARIN,
  MAT_EYE,
  MAT_FEET,
  MAT_FOAM,
  MAT_FUR,
  MAT_NOSE,
  MAT_PAD,
  MAT_SCARF,
  derivePixelRamp,
  parseHexRgb,
  type MaterialDef,
  type RenderPrim,
  type RigLookColors,
} from './rig-render-math.ts';

export {
  BODY_EYES,
  GRP,
  MAT_BLUSH,
  MAT_CATEAR,
  MAT_CATEYE,
  MAT_CATNOSE,
  MAT_CREAM,
  MAT_EARIN,
  MAT_EYE,
  MAT_EYEHI,
  MAT_FEET,
  MAT_FOAM,
  MAT_FUR,
  MAT_MFUR,
  MAT_MOUTH,
  MAT_MWHITE,
  MAT_NOSE,
  MAT_PAD,
  MAT_SCARF,
  MAT_SHINE,
  MAT_YFUR,
  derivePixelRamp,
  evalSurfaceMark,
  intersectPrimLocal,
  mixRgb,
  parseHexRgb,
  type EyeStampDef,
  type MaterialDef,
  type Ramp4,
  type RenderPrim,
  type Rgb,
  type RigLookColors,
} from './rig-render-math.ts';

// ---- Primitive Builder & 2D Screen-AABB Culling ----

export interface RenderProjection {
  readonly width: number;
  readonly height: number;
  readonly groundY: number;
  readonly cosE: number;
  readonly sinE: number;
}

const UP_Y: Vec3 = [0, 1, 0];

function pushPrim(
  out: RenderPrim[],
  parentWorld: Mat4,
  opts: {
    shape: RenderPrim['shape'];
    pos: Vec3;
    scale: Vec3;
    rot?: Vec3;
    quat?: Quat;
    sq?: number;
    capLen?: number;
    torusR?: number;
    headMark?: 'K' | 'M' | 'G';
    torsoMark?: 'K';
    mat: number;
    grp: number;
    flat?: boolean;
    dry?: boolean;
  },
  cellSize: number,
  ss: number,
  proj?: RenderProjection,
): void {
  const q = opts.quat ?? (opts.rot ? quatFromEuler(opts.rot[0], opts.rot[1], opts.rot[2], 'XYZ') : [0, 0, 0, 1]);
  const local = mat4Compose(opts.pos, q, opts.scale);
  const world = mat4Mul(parentWorld, local);
  const invWorld = mat4Invert(world);
  if (!invWorld) return;

  const frameW = proj?.width ?? cellSize;
  const frameH = proj?.height ?? cellSize;
  const groundY = proj?.groundY ?? (cellSize > 64 ? cellSize * 0.78 : RIG_CAMERA_GROUND_Y);
  const cosE = proj?.cosE ?? RIG_COS_E;
  const sinE = proj?.sinE ?? RIG_SIN_E;

  // Conservative local bounding box corners -> project to supersampled 2D pixel AABB
  const bx = opts.shape === 'torus' ? (opts.torusR ?? 2) + 1.15 : 1.05;
  const by = opts.shape === 'capsule' ? (opts.capLen ?? 1) + 1.1 : opts.shape === 'torus' ? 1.15 : 1.05;
  const bz = opts.shape === 'torus' ? (opts.torusR ?? 2) + 1.15 : 1.05;
  const yMinL = opts.shape === 'capsule' ? -((opts.capLen ?? 1) * 2 + 1.1) : -by;
  const yMaxL = opts.shape === 'capsule' ? 1.1 : by;

  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (let ix = 0; ix < 2; ix++) {
    const lx = ix ? bx : -bx;
    for (let iy = 0; iy < 2; iy++) {
      const ly = iy ? yMaxL : yMinL;
      for (let iz = 0; iz < 2; iz++) {
        const lz = iz ? bz : -bz;
        const wp = mat4TransformPoint(world, [lx, ly, lz]);
        const sx = (frameW * 0.5 + wp[0]) * ss;
        const sy = (groundY - (wp[1] * cosE - wp[2] * sinE)) * ss;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }
    }
  }

  const W = frameW * ss;
  const H = frameH * ss;
  const x0 = Math.max(0, Math.floor(minX) - 1);
  const x1 = Math.min(W - 1, Math.ceil(maxX) + 1);
  const y0 = Math.max(0, Math.floor(minY) - 1);
  const y1 = Math.min(H - 1, Math.ceil(maxY) + 1);
  if (x0 > x1 || y0 > y1) return;

  out.push({
    shape: opts.shape,
    sq: opts.sq,
    capLen: opts.capLen,
    torusR: opts.torusR,
    headMark: opts.headMark,
    torsoMark: opts.torsoMark,
    mat: opts.mat,
    grp: opts.grp,
    flat: !!opts.flat,
    dry: !!opts.dry,
    invWorld,
    minX: x0,
    maxX: x1,
    minY: y0,
    maxY: y1,
  });
}

export function addDeclarativePrimitives(
  out: RenderPrim[],
  parentWorld: Mat4,
  primitives: readonly RigPrimitiveSpec[],
  palette: MaterialDef[],
  nextMatRef: { id: number },
  colorMatCache: Map<string, number>,
  defaultGroup: number,
  cellSize: number,
  ss: number,
  proj?: RenderProjection,
): void {
  for (let i = 0; i < primitives.length; i++) {
    const p = primitives[i];
    const key = `${p.color}|${p.shade ?? 'ramp'}|${p.outline !== false ? 1 : 0}`;
    let matId = colorMatCache.get(key);
    if (matId === undefined) {
      matId = nextMatRef.id++;
      if (matId >= 254) matId = 253;
      const isFlat = p.shade === 'flat';
      palette[matId] = isFlat
        ? { fixed: parseHexRgb(p.color), w: 2.5, ol: p.outline !== false }
        : { ramp: derivePixelRamp(p.color), w: 2.0, ol: p.outline !== false };
      colorMatCache.set(key, matId);
    }

    const grp = p.group ?? defaultGroup;
    if (p.shape === 'capsule') {
      const r = Math.max(0.25, p.size[0]);
      const len = Math.max(0.1, p.size[1]);
      pushPrim(out, parentWorld, {
        shape: 'capsule',
        pos: p.pos,
        scale: [r, r, r],
        rot: p.rot,
        capLen: (len * 0.5) / r,
        mat: matId,
        grp,
        flat: p.shade === 'flat',
      }, cellSize, ss, proj);
    } else if (p.shape === 'torus') {
      const major = Math.max(0.4, p.size[0]);
      const tube = Math.max(0.2, p.size[1]);
      pushPrim(out, parentWorld, {
        shape: 'torus',
        pos: p.pos,
        scale: [tube, tube, tube],
        rot: p.rot,
        torusR: major / tube,
        mat: matId,
        grp,
        flat: p.shade === 'flat',
      }, cellSize, ss, proj);
    } else if (p.shape === 'cone') {
      pushPrim(out, parentWorld, {
        shape: 'cone',
        pos: p.pos,
        scale: [p.size[0], p.size[1] * 0.5, p.size[2]],
        rot: p.rot,
        mat: matId,
        grp,
        flat: p.shade === 'flat',
      }, cellSize, ss, proj);
    } else if (p.shape === 'cylinder') {
      pushPrim(out, parentWorld, {
        shape: 'cylinder',
        pos: p.pos,
        scale: [p.size[0], p.size[1] * 0.5, p.size[2]],
        rot: p.rot,
        mat: matId,
        grp,
        flat: p.shade === 'flat',
      }, cellSize, ss, proj);
    } else {
      pushPrim(out, parentWorld, {
        shape: p.shape === 'box' ? 'box' : 'ellipsoid',
        pos: p.pos,
        scale: p.size,
        rot: p.rot,
        mat: matId,
        grp,
        flat: p.shade === 'flat',
      }, cellSize, ss, proj);
    }
  }
}

/** Collect all analytical 3D primitives representing a posed Raft Deck body + optional scarf, extras & cosmetics. */
export function buildBodyPrimitives(
  state: RigPoseState,
  colors: RigLookColors,
  cosmetics: readonly RigCosmeticSpec[],
  palette: MaterialDef[],
  cellSize: number,
  ss: number,
): RenderPrim[] {
  const out: RenderPrim[] = [];
  const B = state.body;
  const k = state.bones;
  const MT = B.mats ?? {};
  const CC = B.customColors;
  const isCustom = Boolean(B.customId);
  const GB = B.oneGroup ? GRP.head : GRP.body;
  const nextMatRef = { id: 180 };
  const colorCache = new Map<string, number>();

  const allocColorMat = (hex: string | undefined, fallback: number, opts?: { flat?: boolean; w?: number }): number => {
    if (!hex) return fallback;
    const isFlat = opts?.flat === true;
    const w = opts?.w ?? (isFlat ? 2.5 : 1.0);
    const key = `c:${hex}|${isFlat ? 'f' : 'r'}|${w}`;
    let id = colorCache.get(key);
    if (id === undefined) {
      id = nextMatRef.id++;
      if (id >= 254) id = 253;
      palette[id] = isFlat
        ? { fixed: parseHexRgb(hex), w, ol: true }
        : { ramp: derivePixelRamp(hex), w, ol: true };
      colorCache.set(key, id);
    }
    return id;
  };

  const torsoMat = allocColorMat(CC?.torso, MT.torso ?? MAT_FUR);
  const bellyMat = allocColorMat(CC?.belly, MT.belly ?? MAT_CREAM);
  const armMat = allocColorMat(CC?.arm, MT.arm ?? MAT_FUR);
  const legMat = allocColorMat(CC?.torso, MT.leg ?? MAT_FUR);
  const footMat = allocColorMat(CC?.feet, MT.foot ?? MAT_FEET);
  const headMat = allocColorMat(CC?.head, MT.head ?? MAT_FUR);
  const muzzleMat = allocColorMat(CC?.muzzle, MT.muzzle ?? MAT_CREAM);
  const maskMat = allocColorMat(CC?.mask, MAT_CREAM);
  const noseMat = allocColorMat(CC?.nose, MT.nose ?? MAT_NOSE, { flat: true, w: 5.5 });
  const blushMat = allocColorMat(CC?.blush, MAT_BLUSH, { flat: true, w: 2.2 });
  const earOverrideMat = CC?.ear ? allocColorMat(CC.ear, MAT_FUR) : null;
  const earInMat = allocColorMat(CC?.earIn, MT.earIn ?? MAT_EARIN, { flat: true, w: 2.0 });
  const tailOverrideMat = CC?.tail ? allocColorMat(CC.tail, MAT_FUR) : null;
  const tailTipMat = CC?.tailTip ? allocColorMat(CC.tailTip, MAT_CREAM) : null;

  // Torso & belly (on hips)
  pushPrim(out, k.hips.world, {
    shape: B.torso.sq ? 'super' : 'ellipsoid',
    sq: B.torso.sq,
    torsoMark: !isCustom && B.key === 'K' ? 'K' : undefined,
    pos: B.torso.c,
    scale: [B.torso.r[0] * state.torsoScale[0], B.torso.r[1] * state.torsoScale[1], B.torso.r[2] * state.torsoScale[2]],
    mat: torsoMat,
    grp: GB,
  }, cellSize, ss);
  pushPrim(out, k.hips.world, {
    shape: 'ellipsoid',
    pos: B.belly.c,
    scale: [B.belly.r[0] * state.bellyScale[0], B.belly.r[1] * state.bellyScale[1], B.belly.r[2] * state.bellyScale[2]],
    mat: bellyMat,
    grp: GB,
  }, cellSize, ss);

  // Legs & feet
  for (const s of [1, -1] as const) {
    const legName: RigBoneName = s > 0 ? 'legL' : 'legR';
    const legGrp = s > 0 ? GRP.legL : GRP.legR;
    const footGrp = s > 0 ? GRP.footL : GRP.footR;
    pushPrim(out, k[legName].world, {
      shape: 'capsule',
      pos: [0, 0, 0],
      scale: [B.legR, B.legR, B.legR],
      capLen: (B.leg * 0.5) / B.legR,
      mat: legMat,
      grp: legGrp,
    }, cellSize, ss);
    pushPrim(out, k[legName].world, {
      shape: 'ellipsoid',
      pos: [0, -B.leg - 0.3, 1.1],
      scale: [2.3, 1.3, 2.9],
      mat: footMat,
      grp: footGrp,
    }, cellSize, ss);
  }

  // Tail chain (3 bones)
  const tailBones: readonly RigBoneName[] = ['tail0', 'tail1', 'tail2'];
  if (!B.tail.hidden) {
    if (B.tail.tube) {
      const cnt = Math.min(B.tail.tube.length, 3);
      for (let i = 0; i < cnt; i++) {
        const [r, len, mat] = B.tail.tube[i];
        const segMat = i === cnt - 1 && tailTipMat != null ? tailTipMat : (tailOverrideMat ?? mat);
        pushPrim(out, k[tailBones[i]].world, {
          shape: 'capsule',
          pos: [0, 0, 0],
          scale: [r, r, r],
          rot: [Math.PI * 0.5, 0, 0],
          capLen: (len * 0.5) / r,
          mat: segMat,
          grp: i === 0 ? GB : GRP.tail,
        }, cellSize, ss);
      }
    } else if (B.tail.segs) {
      const cnt = Math.min(B.tail.segs.length, 3);
      for (let i = 0; i < cnt; i++) {
        const [rx, ry, rz, mat] = B.tail.segs[i];
        const segMat = i === cnt - 1 && tailTipMat != null ? tailTipMat : (tailOverrideMat ?? mat);
        pushPrim(out, k[tailBones[i]].world, {
          shape: 'ellipsoid',
          pos: [0, 0, -rz * 0.75],
          scale: [rx, ry, rz],
          mat: segMat,
          grp: GRP.tail,
        }, cellSize, ss);
      }
    }
  }

  // Arms & paws
  for (const s of [1, -1] as const) {
    const armName: RigBoneName = s > 0 ? 'armL' : 'armR';
    const armGrp = s > 0 ? GRP.armL : GRP.armR;
    pushPrim(out, k[armName].world, {
      shape: 'capsule',
      pos: [0, 0, 0],
      scale: [B.arm.r, B.arm.r, B.arm.r],
      capLen: (B.arm.len * 0.5) / B.arm.r,
      mat: armMat,
      grp: armGrp,
    }, cellSize, ss);
    pushPrim(out, k[armName].world, {
      shape: 'ellipsoid',
      pos: [0, -B.arm.len - B.arm.r * 0.1, 0.2],
      scale: [B.arm.r * 1.25, B.arm.r * 1.1, B.arm.r * 1.15],
      mat: armMat,
      grp: armGrp,
    }, cellSize, ss);
    pushPrim(out, k[armName].world, {
      shape: 'ellipsoid',
      pos: [0, -B.arm.len - B.arm.r * 0.3, B.arm.r * 1.0],
      scale: [B.arm.r * 0.7, B.arm.r * 0.6, B.arm.r * 0.4],
      mat: MAT_PAD,
      grp: armGrp,
      flat: true,
    }, cellSize, ss);
  }

  // Optional scarf on chest
  if (colors.scarf) {
    const sy = 0.5 + B.head.c[1] - B.head.r[1] + (B.scarfDy ?? 0.6);
    const rx = B.neckR[0] + 0.5;
    const rz = B.neckR[1] + 0.5;
    pushPrim(out, k.chest.world, {
      shape: 'torus',
      pos: [0, sy, 0.4],
      scale: [1.3, 1.3, 1.3 * (rz / rx)],
      torusR: rx / 1.3,
      mat: MAT_SCARF,
      grp: GRP.scarf,
    }, cellSize, ss);
    pushPrim(out, k.chest.world, {
      shape: 'ellipsoid',
      pos: [rx * 0.42, sy - 0.3, rz + 0.8],
      scale: [1.6, 1.4, 1.1],
      mat: MAT_SCARF,
      grp: GRP.scarf,
    }, cellSize, ss);
    pushPrim(out, k.chest.world, {
      shape: 'capsule',
      pos: [rx * 0.48, sy - 0.8, rz + 0.9],
      scale: [1.05, 1.05, 1.05],
      rot: [0.08, 0, 0.2],
      capLen: 1.8,
      mat: MAT_SCARF,
      grp: GRP.scarf,
    }, cellSize, ss);
  }

  // Head, mask, muzzle, cheeks, ears, eyes, blush, nose
  const H = B.head;
  pushPrim(out, k.head.world, {
    shape: H.sq ? 'super' : 'ellipsoid',
    sq: H.sq,
    headMark: !isCustom && (B.key === 'K' || B.key === 'M' || B.key === 'G') ? B.key : undefined,
    pos: [0, 0, 0],
    scale: H.r,
    mat: headMat,
    grp: GRP.head,
  }, cellSize, ss);

  if (B.mask) {
    pushPrim(out, k.head.world, {
      shape: 'ellipsoid',
      pos: B.mask.c,
      scale: B.mask.r,
      mat: maskMat,
      grp: GRP.head,
    }, cellSize, ss);
  }
  pushPrim(out, k.head.world, {
    shape: 'ellipsoid',
    pos: B.muzzle.c,
    scale: B.muzzle.r,
    mat: muzzleMat,
    grp: GRP.head,
  }, cellSize, ss);

  if (B.cheeks) {
    for (const s of [1, -1] as const) {
      pushPrim(out, k.head.world, {
        shape: 'ellipsoid',
        pos: [s * B.cheeks.x, B.cheeks.y, B.cheeks.z],
        scale: B.cheeks.r,
        mat: bellyMat,
        grp: GRP.head,
      }, cellSize, ss);
    }
  }
  if (B.cowlick) {
    pushPrim(out, k.head.world, {
      shape: 'ellipsoid',
      pos: [0.4, H.r[1] + 0.6, 1.0],
      scale: [1.2, 2.4, 1.1],
      rot: [0, 0, -0.45],
      mat: headMat,
      grp: GRP.head,
    }, cellSize, ss);
    pushPrim(out, k.head.world, {
      shape: 'ellipsoid',
      pos: [2.0, H.r[1] + 1.2, 0.6],
      scale: [0.9, 1.9, 0.9],
      rot: [0, 0, -1.05],
      mat: headMat,
      grp: GRP.head,
    }, cellSize, ss);
  }
  if (B.tufts) {
    for (const s of [1, -1] as const) {
      pushPrim(out, k.head.world, {
        shape: 'ellipsoid',
        pos: [s * B.tufts.x, B.tufts.y, B.tufts.z],
        scale: B.tufts.r,
        rot: [0, 0, s * B.tufts.rot],
        mat: headMat,
        grp: GRP.head,
      }, cellSize, ss);
    }
  }
  if (B.locks) {
    for (const s of [1, -1] as const) {
      for (const [x, y, z, d, len, r] of B.locks) {
        const dl = Math.hypot(s * d[0], d[1], d[2]) || 1;
        const dir: Vec3 = [(s * d[0]) / dl, d[1] / dl, d[2] / dl];
        pushPrim(out, k.head.world, {
          shape: 'cone',
          pos: [s * x + dir[0] * len * 0.3, y + dir[1] * len * 0.3, z + dir[2] * len * 0.3],
          scale: [r, len * 0.5, r],
          quat: quatFromUnitVectors(UP_Y, dir),
          mat: MT.ears?.[0] ?? headMat,
          grp: GRP.head,
        }, cellSize, ss);
      }
    }
  }

  if (!B.noNose) {
    pushPrim(out, k.head.world, {
      shape: 'ellipsoid',
      pos: B.nose,
      scale: [1.4, 0.65, 0.75],
      mat: noseMat,
      grp: GRP.head,
    }, cellSize, ss);
  }

  // Eyes, blush & ears
  for (const s of [1, -1] as const) {
    const ex = s * B.eye.x;
    const ey = B.eye.y;
    const zz = Math.max(0, 1 - (ex / H.r[0]) ** 2 - (ey / H.r[1]) ** 2);
    const ez = H.r[2] * Math.sqrt(zz) + 0.25;
    pushPrim(out, k.head.world, {
      shape: 'ellipsoid',
      pos: [ex, ey, ez],
      scale: B.eye.r,
      mat: B.customEyeStyle === 'blue' ? BODY_EYES.G.stampEye! : (!isCustom ? (BODY_EYES[B.key].stampEye ?? MAT_EYE) : MAT_EYE),
      grp: GRP.head,
      flat: true,
    }, cellSize, ss);

    if (!B.noBlush) {
      const bx = s * B.blush.x;
      const by = B.blush.y;
      const bzz = Math.max(0, 1 - (bx / H.r[0]) ** 2 - (by / H.r[1]) ** 2);
      const bz = H.r[2] * Math.sqrt(bzz) - 0.1;
      pushPrim(out, k.head.world, {
        shape: 'ellipsoid',
        pos: [bx, by, bz],
        scale: [1.6, 0.9, 0.6],
        mat: blushMat,
        grp: GRP.head,
        flat: true,
      }, cellSize, ss);
    }

    if (!B.ear.hidden) {
      const er = B.ear.r;
      const tilt = (B.ear.tilt ?? 0) * -s;
      const earMat = earOverrideMat ?? (MT.ears ? MT.ears[s > 0 ? 0 : 1] : headMat);
      if (B.ear.cone) {
        pushPrim(out, k.head.world, {
          shape: 'cone',
          pos: [s * B.ear.p[0], B.ear.p[1], B.ear.p[2]],
          scale: [er[0], er[1] * 0.5, er[2]],
          rot: [0.12, 0, tilt],
          mat: earMat,
          grp: GRP.head,
        }, cellSize, ss);
        pushPrim(out, k.head.world, {
          shape: 'cone',
          pos: [s * B.ear.p[0], B.ear.p[1] - er[1] * 0.12, B.ear.p[2] + er[2] * 0.42],
          scale: [er[0] * 0.55, er[1] * 0.31, 0.45],
          rot: [0.12, 0, tilt],
          mat: earInMat,
          grp: GRP.head,
          flat: true,
        }, cellSize, ss);
      } else {
        pushPrim(out, k.head.world, {
          shape: 'ellipsoid',
          pos: [s * B.ear.p[0], B.ear.p[1], B.ear.p[2]],
          scale: er,
          rot: [0, 0, tilt],
          mat: earMat,
          grp: GRP.head,
        }, cellSize, ss);
        pushPrim(out, k.head.world, {
          shape: 'ellipsoid',
          pos: [s * (B.ear.p[0] + 0.1), B.ear.p[1] - 0.1, B.ear.p[2] + er[2] * 0.7],
          scale: [er[0] * 0.5, er[1] * 0.5, 0.5],
          rot: [0, 0, tilt],
          mat: earInMat,
          grp: GRP.head,
          flat: true,
        }, cellSize, ss);
      }
    }
  }

  // Mod/pack extra articulated bone primitives (beaks, flippers, horns, cheek fluff, ear tips, antennae, etc.)
  if (B.customExtras?.length) {
    for (let i = 0; i < B.customExtras.length; i++) {
      const att = B.customExtras[i];
      const boneGrp = att.bone === 'head'
        ? GRP.head
        : att.bone === 'tail0'
          ? GRP.tail
          : att.bone === 'armL'
            ? GRP.armL
            : att.bone === 'armR'
              ? GRP.armR
              : GB;
      addDeclarativePrimitives(out, k[att.bone].world, att.primitives, palette, nextMatRef, colorCache, boneGrp, cellSize, ss);
    }
  }

  // Water foam ring when partially submerged
  if (state.water > -1e3) {
    pushPrim(out, k.root.world, {
      shape: 'torus',
      pos: [0, state.water + 0.05, 1.0],
      scale: [0.65, 0.65, 0.75],
      torusR: 12.5,
      mat: MAT_FOAM,
      grp: GRP.fx,
      flat: true,
      dry: true,
    }, cellSize, ss);
  }

  // Socket-attached clip props + declarative 3D cosmetics!
  const sockets = getBodySockets(B);
  for (let i = 0; i < state.props.length; i++) {
    const pr = state.props[i];
    const sDef = sockets[pr.socket];
    const off = pr.offset ?? [0, 0, 0];
    const q: Quat = pr.rot ? quatFromEuler(pr.rot[0], pr.rot[1], pr.rot[2], 'XYZ') : [0, 0, 0, 1];
    const sc = pr.scale ?? 1;
    const sockLocal = mat4Compose(
      [sDef.localPos[0] + off[0], sDef.localPos[1] + off[1], sDef.localPos[2] + off[2]],
      q,
      [sc, sc, sc],
    );
    const sockWorld = mat4Mul(k[sDef.bone].world, sockLocal);
    addDeclarativePrimitives(out, sockWorld, pr.primitives, palette, nextMatRef, colorCache, GRP.prop, cellSize, ss);
  }

  for (let i = 0; i < cosmetics.length; i++) {
    const cos = cosmetics[i];
    if (!cos.primitives?.length) continue;
    const sDef = sockets[cos.socket];
    const off = cos.offset ?? [0, 0, 0];
    const q: Quat = cos.rot ? quatFromEuler(cos.rot[0], cos.rot[1], cos.rot[2], 'XYZ') : [0, 0, 0, 1];
    const sc = cos.scale ?? 1;
    const sockLocal = mat4Compose(
      [sDef.localPos[0] + off[0], sDef.localPos[1] + off[1], sDef.localPos[2] + off[2]],
      q,
      [sc, sc, sc],
    );
    const sockWorld = mat4Mul(k[sDef.bone].world, sockLocal);
    addDeclarativePrimitives(out, sockWorld, cos.primitives, palette, nextMatRef, colorCache, GRP.cosmetic + i, cellSize, ss);
  }

  return out;
}
