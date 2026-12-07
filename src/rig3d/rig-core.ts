// Core 3D math, constants, skeleton forward kinematics & 13° orthographic socket projection (`engine/rig-core.ts`).
// Zero DOM, zero Three.js, zero Phaser — pure zero-cycle foundation imported by `rig.ts` and `rig-assets.ts`.
import type { RigPropInstance } from './rig-assets.ts';
import {
  RIG_BODY_ATTACH_BONES,
  RIG_BODY_EYE_STYLES,
  RIG_BODY_KEYS,
  RIG_BODY_TAIL_STYLES,
  RIG_BODIES,
  rigBodyKeyFromIndex,
  type RigBodyAttachBone,
  type RigBodyAttachment,
  type RigBodyCustomColors,
  type RigBodyEyeStyle,
  type RigBodyKey,
  type RigBodySpec,
  type RigBodyTailStyle,
} from './rig-bodies.ts';

export {
  RIG_BODY_ATTACH_BONES,
  RIG_BODY_EYE_STYLES,
  RIG_BODY_KEYS,
  RIG_BODY_TAIL_STYLES,
  RIG_BODIES,
  rigBodyKeyFromIndex,
  type RigBodyAttachBone,
  type RigBodyAttachment,
  type RigBodyCustomColors,
  type RigBodyEyeStyle,
  type RigBodyKey,
  type RigBodySpec,
  type RigBodyTailStyle,
};

export type Vec3 = readonly [number, number, number];
export type MutVec3 = [number, number, number];
export type Quat = [number, number, number, number]; // [x, y, z, w]
export type Mat4 = Float64Array; // 16-element column-major 4x4 matrix

export const RIG_BONE_NAMES = [
  'root',
  'hips',
  'chest',
  'neck',
  'head',
  'armL',
  'armR',
  'legL',
  'legR',
  'tail0',
  'tail1',
  'tail2',
] as const;
export type RigBoneName = (typeof RIG_BONE_NAMES)[number];

export const RIG_SOCKET_NAMES = [
  'headTop',
  'face',
  'earL',
  'earR',
  'neck',
  'back',
  'waist',
  'handL',
  'handR',
] as const;
export type RigSocketName = (typeof RIG_SOCKET_NAMES)[number];

export const RIG_COSMETIC_SLOTS = ['hat', 'face', 'neck', 'back', 'hand', 'other'] as const;
export type RigCosmeticSlot = (typeof RIG_COSMETIC_SLOTS)[number];

export const RIG_EYE_MODES = ['open', 'happy', 'shut', 'squeeze'] as const;
export type RigEyeMode = (typeof RIG_EYE_MODES)[number];

export const RIG_EASE_MODES = ['linear', 'easeInOut', 'easeOut', 'step'] as const;
export type RigEaseMode = (typeof RIG_EASE_MODES)[number];

/** Shared projection constants for the 32x32 orthographic sprite cell (`elev = 13°`, `ground = 29`). */
export const RIG_MODEL_SCALE = 0.93;
export const RIG_CELL_SIZE = 32;
export const RIG_CAMERA_ELEV_DEG = 13;
export const RIG_CAMERA_GROUND_Y = 29;
export const RIG_DUO_VIEW = 2;

const ELEV_RAD = (RIG_CAMERA_ELEV_DEG * Math.PI) / 180;
export const RIG_COS_E = Math.cos(ELEV_RAD);
export const RIG_SIN_E = Math.sin(ELEV_RAD);
const CAM_TARGET_Y = (RIG_CAMERA_GROUND_Y - RIG_CELL_SIZE / 2) / RIG_COS_E;

export const RIG_LIMITS = {
  maxCosmeticPrimitives: 16,
  maxCosmeticPixelSize: 24,
  maxCustomBodyExtras: 12,
  maxCustomBodyPrimitives: 24,
  maxDecorPrimitives: 24,
  maxDecorPixelSize: 48,
  maxClipKeyframes: 16,
  maxClipProps: 4,
  maxClipDurationMs: 12000,
  minClipDurationMs: 120,
  maxClipFps: 12,
  minClipFps: 2,
  maxClipNameLen: 48,
} as const;

// ---- Lightweight Quaternion & 4x4 Matrix Math ----

export function quatIdentity(): Quat {
  return [0, 0, 0, 1];
}

export function quatMul(a: Quat, b: Quat): Quat {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3];
  const bx = b[0], by = b[1], bz = b[2], bw = b[3];
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export function quatFromEuler(rx: number, ry: number, rz: number, order: 'XYZ' | 'YXZ' = 'XYZ'): Quat {
  const c1 = Math.cos(rx * 0.5), s1 = Math.sin(rx * 0.5);
  const c2 = Math.cos(ry * 0.5), s2 = Math.sin(ry * 0.5);
  const c3 = Math.cos(rz * 0.5), s3 = Math.sin(rz * 0.5);
  if (order === 'YXZ') {
    return [
      s1 * c2 * c3 + c1 * s2 * s3,
      c1 * s2 * c3 - s1 * c2 * s3,
      c1 * c2 * s3 - s1 * s2 * c3,
      c1 * c2 * c3 + s1 * s2 * s3,
    ];
  }
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}

export function quatFromAxisAngle(axis: Vec3, angle: number): Quat {
  const len = Math.hypot(axis[0], axis[1], axis[2]) || 1;
  const s = Math.sin(angle * 0.5) / len;
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle * 0.5)];
}

export function quatFromUnitVectors(from: Vec3, to: Vec3): Quat {
  let r = from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + 1;
  let x: number, y: number, z: number, w: number;
  if (r < 1e-6) {
    r = 0;
    if (Math.abs(from[0]) > Math.abs(from[2])) {
      x = -from[1]; y = from[0]; z = 0; w = r;
    } else {
      x = 0; y = -from[2]; z = from[1]; w = r;
    }
  } else {
    x = from[1] * to[2] - from[2] * to[1];
    y = from[2] * to[0] - from[0] * to[2];
    z = from[0] * to[1] - from[1] * to[0];
    w = r;
  }
  const len = Math.hypot(x, y, z, w) || 1;
  return [x / len, y / len, z / len, w / len];
}

export function mat4Compose(pos: Vec3, q: Quat, scale: Vec3, out?: Mat4): Mat4 {
  const m = out ?? new Float64Array(16);
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const sx = scale[0], sy = scale[1], sz = scale[2];
  m[0] = (1 - (yy + zz)) * sx;
  m[1] = (xy + wz) * sx;
  m[2] = (xz - wy) * sx;
  m[3] = 0;
  m[4] = (xy - wz) * sy;
  m[5] = (1 - (xx + zz)) * sy;
  m[6] = (yz + wx) * sy;
  m[7] = 0;
  m[8] = (xz + wy) * sz;
  m[9] = (yz - wx) * sz;
  m[10] = (1 - (xx + yy)) * sz;
  m[11] = 0;
  m[12] = pos[0];
  m[13] = pos[1];
  m[14] = pos[2];
  m[15] = 1;
  return m;
}

export function mat4Mul(a: Mat4, b: Mat4, out?: Mat4): Mat4 {
  const m = out ?? new Float64Array(16);
  const a00 = a[0], a01 = a[4], a02 = a[8], a03 = a[12];
  const a10 = a[1], a11 = a[5], a12 = a[9], a13 = a[13];
  const a20 = a[2], a21 = a[6], a22 = a[10], a23 = a[14];
  const a30 = a[3], a31 = a[7], a32 = a[11], a33 = a[15];
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    m[c * 4] = a00 * b0 + a01 * b1 + a02 * b2 + a03 * b3;
    m[c * 4 + 1] = a10 * b0 + a11 * b1 + a12 * b2 + a13 * b3;
    m[c * 4 + 2] = a20 * b0 + a21 * b1 + a22 * b2 + a23 * b3;
    m[c * 4 + 3] = a30 * b0 + a31 * b1 + a32 * b2 + a33 * b3;
  }
  return m;
}

export function mat4Invert(m: Mat4, out?: Mat4): Mat4 | null {
  const inv = out ?? new Float64Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-12) return null;
  det = 1 / det;

  inv[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  inv[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  inv[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  inv[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  inv[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  inv[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  inv[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  inv[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  inv[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  inv[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  inv[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  inv[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  inv[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  inv[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  inv[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  inv[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return inv;
}

export function mat4TransformPoint(m: Mat4, p: Vec3): MutVec3 {
  const x = p[0], y = p[1], z = p[2];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

export function mat4TransformDir(m: Mat4, v: Vec3): MutVec3 {
  const x = v[0], y = v[1], z = v[2];
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z,
  ];
}

// ---- Skeleton State & Forward Kinematics ----

export interface RigBoneTransform {
  pos: MutVec3;
  quat: Quat;
  scale: MutVec3;
  world: Mat4;
}

export interface RigPoseState {
  readonly body: RigBodySpec;
  readonly bones: Record<RigBoneName, RigBoneTransform>;
  torsoScale: MutVec3;
  bellyScale: MutVec3;
  eyeMode: RigEyeMode;
  water: number; // world y water clipping threshold (-1e4 when dry)
  shadow: boolean;
  yaw: number;
  props: readonly RigPropInstance[];
}

export interface SocketDefinition {
  readonly name: RigSocketName;
  readonly bone: RigBoneName;
  readonly localPos: Vec3;
  readonly refBone: RigBoneName;
  readonly refLocalPos: Vec3;
}

export interface ProjectedPoint2D {
  readonly x: number; // 0..32 px in sprite cell
  readonly y: number; // 0..32 px in sprite cell (top-down)
  readonly depth: number; // smaller = closer to camera
  readonly frontness: number; // larger = closer to camera
  readonly worldY: number;
}

export interface ProjectedSocket2D {
  readonly socket: RigSocketName;
  readonly x: number; // 0..32 px inside 32x32 cell
  readonly y: number; // 0..32 px inside 32x32 cell
  readonly depth: number;
  readonly behind: boolean; // true when behind the character body (draw beneath base sprite!)
  readonly angle: number; // 2D screen-space roll in radians
  readonly facing: 'front' | 'sideL' | 'sideR' | 'back';
  readonly visible: boolean;
}

const BONE_PARENT: Readonly<Record<RigBoneName, RigBoneName | null>> = {
  root: null,
  hips: 'root',
  chest: 'hips',
  neck: 'chest',
  head: 'neck',
  armL: 'chest',
  armR: 'chest',
  legL: 'hips',
  legR: 'hips',
  tail0: 'hips',
  tail1: 'tail0',
  tail2: 'tail1',
};

const BONE_ORDER: readonly RigBoneName[] = [
  'root', 'hips', 'chest', 'neck', 'head', 'armL', 'armR', 'legL', 'legR', 'tail0', 'tail1', 'tail2',
];

const DOWN: Vec3 = [0, -1, 0];

function aimLimbQuat(origin: Vec3, target: Vec3): Quat {
  const dx = target[0] - origin[0];
  const dy = target[1] - origin[1];
  const dz = target[2] - origin[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  return quatFromUnitVectors(DOWN, [dx / len, dy / len, dz / len]);
}

function tailSegmentOffset(B: RigBodySpec, segIndex: number): MutVec3 {
  if (B.tail.tube) {
    const prev = B.tail.tube[segIndex - 1];
    return [0, 0, -(prev ? prev[1] : 2.5)];
  }
  const prev = B.tail.segs?.[segIndex - 1];
  return [0, 0, -(prev ? prev[2] * 1.35 : 3.5)];
}

function tailSegmentBend(B: RigBodySpec, segIndex: number): Quat {
  if (B.tail.tube) {
    const cur = B.tail.tube[segIndex];
    return quatFromEuler(cur?.[3] ?? 0, cur?.[4] ?? 0, 0, 'XYZ');
  }
  const cur = B.tail.segs?.[segIndex];
  return quatFromEuler(cur?.[4] ?? 0, 0, 0, 'XYZ');
}

function resolveBodySpec(bodyOrKey: RigBodyKey | RigBodySpec): RigBodySpec {
  return typeof bodyOrKey === 'string' ? (RIG_BODIES[bodyOrKey] ?? RIG_BODIES.B) : bodyOrKey;
}

/** Build a fresh rest-pose skeleton state for any built-in or mod-contributed character body. */
export function createRigState(bodyOrKey: RigBodyKey | RigBodySpec, yaw = 0): RigPoseState {
  const B = resolveBodySpec(bodyOrKey);
  const mk = (pos: Vec3, quat: Quat = quatIdentity(), scale: Vec3 = [1, 1, 1]): RigBoneTransform => ({
    pos: [pos[0], pos[1], pos[2]],
    quat: [quat[0], quat[1], quat[2], quat[3]],
    scale: [scale[0], scale[1], scale[2]],
    world: new Float64Array(16),
  });

  const armLS = [B.arm.s[0], B.arm.s[1], B.arm.s[2]] as const;
  const armRS = [-B.arm.s[0], B.arm.s[1], B.arm.s[2]] as const;
  const armLPaw = [B.arm.paw[0], B.arm.paw[1], B.arm.paw[2]] as const;
  const armRPaw = [-B.arm.paw[0], B.arm.paw[1], B.arm.paw[2]] as const;

  const bones: Record<RigBoneName, RigBoneTransform> = {
    root: mk([0, 0, 0], quatFromEuler(0, yaw, 0, 'XYZ'), [RIG_MODEL_SCALE, RIG_MODEL_SCALE, RIG_MODEL_SCALE]),
    hips: mk([0, 0, 0]),
    chest: mk([0, B.chestY, 0]),
    neck: mk([0, 0.5, 0]),
    head: mk(B.head.c),
    armL: mk(armLS, aimLimbQuat(armLS, armLPaw)),
    armR: mk(armRS, aimLimbQuat(armRS, armRPaw)),
    legL: mk([B.hip[0], B.hip[1], B.hip[2]]),
    legR: mk([-B.hip[0], B.hip[1], B.hip[2]]),
    tail0: mk(B.tail.base, quatFromEuler(B.tail.pitch, B.tail.yaw, 0, 'YXZ')),
    tail1: mk(tailSegmentOffset(B, 1), tailSegmentBend(B, 1)),
    tail2: mk(tailSegmentOffset(B, 2), tailSegmentBend(B, 2)),
  };

  const state: RigPoseState = {
    body: B,
    bones,
    torsoScale: [1, 1, 1],
    bellyScale: [1, 1, 1],
    eyeMode: 'open',
    water: -1e4,
    shadow: true,
    yaw,
    props: [],
  };
  updateRigMatrices(state);
  return state;
}

/** Recompute all 12 bone world matrices in parent-before-child topological order. */
export function updateRigMatrices(state: RigPoseState): void {
  const local = new Float64Array(16);
  for (let i = 0; i < BONE_ORDER.length; i++) {
    const name = BONE_ORDER[i];
    const bone = state.bones[name];
    mat4Compose(bone.pos, bone.quat, bone.scale, local);
    const parentName = BONE_PARENT[name];
    if (!parentName) {
      bone.world.set(local);
    } else {
      mat4Mul(state.bones[parentName].world, local, bone.world);
    }
  }
}

/** Aim an arm bone (`armL` or `armR`) toward a chest-space target point, via 2-bone analytical arm reach. */
export function reachArm(state: RigPoseState, side: 'armL' | 'armR', target: Vec3, stretch = true): void {
  const bone = state.bones[side];
  bone.quat = aimLimbQuat(bone.pos, target);
  if (stretch) {
    const d = Math.hypot(target[0] - bone.pos[0], target[1] - bone.pos[1], target[2] - bone.pos[2]);
    bone.scale[1] = Math.min(2.6, Math.max(0.7, d / (state.body.arm.len + state.body.arm.r)));
  } else {
    bone.scale[1] = 1;
  }
}

/** Compute the canonical socket definitions for a given body type (auto-fitted to head/torso/arm proportions). */
export function getBodySockets(bodyOrKey: RigBodyKey | RigBodySpec): Readonly<Record<RigSocketName, SocketDefinition>> {
  const B = resolveBodySpec(bodyOrKey);
  const headBottom = 0.5 + B.head.c[1] - B.head.r[1];
  const topExtra = B.cowlick ? 0.6 : B.locks ? 0.2 : -0.35;
  const pawY = -(B.arm.len + B.arm.r * 0.55);
  const pawZ = B.arm.r * 0.5;
  return {
    headTop: {
      name: 'headTop',
      bone: 'head',
      localPos: [0, B.head.r[1] + topExtra, -0.35],
      refBone: 'head',
      refLocalPos: [0, 0, 0],
    },
    face: {
      name: 'face',
      bone: 'head',
      localPos: [0, B.eye.y, B.head.r[2] + 0.6],
      refBone: 'head',
      refLocalPos: [0, 0, 0],
    },
    earL: {
      name: 'earL',
      bone: 'head',
      localPos: [B.ear.p[0] - 1.2, B.ear.p[1] - 0.3, B.ear.p[2] + 2.0],
      refBone: 'head',
      refLocalPos: [0, 0, 0],
    },
    earR: {
      name: 'earR',
      bone: 'head',
      localPos: [-(B.ear.p[0] - 1.2), B.ear.p[1] - 0.3, B.ear.p[2] + 2.0],
      refBone: 'head',
      refLocalPos: [0, 0, 0],
    },
    neck: {
      name: 'neck',
      bone: 'chest',
      localPos: [0, headBottom + (B.scarfDy ?? 0.6), B.neckR[1] + 1.4],
      refBone: 'chest',
      refLocalPos: [0, 0, 0],
    },
    back: {
      name: 'back',
      bone: 'chest',
      localPos: [0, B.torso.c[1] - B.chestY + 0.8, -(B.torso.r[2] + 1.5)],
      refBone: 'hips',
      refLocalPos: B.torso.c,
    },
    waist: {
      name: 'waist',
      bone: 'hips',
      localPos: [0, B.torso.c[1] - B.torso.r[1] * 0.35, B.torso.c[2]],
      refBone: 'hips',
      refLocalPos: B.torso.c,
    },
    handL: {
      name: 'handL',
      bone: 'armL',
      localPos: [0, pawY, pawZ],
      refBone: 'hips',
      refLocalPos: B.torso.c,
    },
    handR: {
      name: 'handR',
      bone: 'armR',
      localPos: [0, pawY, pawZ],
      refBone: 'hips',
      refLocalPos: B.torso.c,
    },
  };
}

/** Project a 3D world-space point into a 32x32 orthographic sprite cell (`elev = 13°`, `ground = 29`). */
export function projectWorldPoint2D(worldPt: Vec3): ProjectedPoint2D {
  const wx = worldPt[0];
  const wy = worldPt[1];
  const wz = worldPt[2];
  const x = RIG_CELL_SIZE * 0.5 + wx;
  const y = RIG_CAMERA_GROUND_Y - (wy * RIG_COS_E - wz * RIG_SIN_E);
  const frontness = wz * RIG_COS_E + wy * RIG_SIN_E;
  const depth = 100 - (wy - CAM_TARGET_Y) * RIG_SIN_E - wz * RIG_COS_E;
  return { x, y, depth, frontness, worldY: wy };
}

/** Project any canonical socket of a posed `RigPoseState` to 2D sprite coordinates, depth, tilt & facing. */
export function projectSocket2D(state: RigPoseState, socketName: RigSocketName): ProjectedSocket2D {
  const def = getBodySockets(state.body)[socketName];
  const boneM = state.bones[def.bone].world;
  const refM = state.bones[def.refBone].world;

  const wPos = mat4TransformPoint(boneM, def.localPos);
  const rPos = mat4TransformPoint(refM, def.refLocalPos);
  const pt = projectWorldPoint2D(wPos);
  const refPt = projectWorldPoint2D(rPos);

  // Measure bone local +Y axis projected to 2D to recover screen-space roll angle (0 = upright).
  const upDir = mat4TransformDir(boneM, [0, 1, 0]);
  const screenUpX = upDir[0];
  const screenUpY = upDir[1] * RIG_COS_E - upDir[2] * RIG_SIN_E;
  const angle = Math.atan2(screenUpX, screenUpY);

  // Measure bone local +Z axis in camera space to classify 4-way facing for multi-view 2D sprites.
  const fwd = mat4TransformDir(boneM, [0, 0, 1]);
  const fx = fwd[0];
  const fz = fwd[2] * RIG_COS_E + fwd[1] * RIG_SIN_E;
  let facing: 'front' | 'sideL' | 'sideR' | 'back';
  if (Math.abs(fz) >= Math.abs(fx) * 0.72) {
    facing = fz >= 0 ? 'front' : 'back';
  } else {
    facing = fx >= 0 ? 'sideR' : 'sideL';
  }

  // `headTop` and `waist` stay on top; `back`, `hand*`, `ear*`, `face`, `neck` auto-occlude behind body!
  const behind = socketName === 'headTop' || socketName === 'waist'
    ? false
    : pt.frontness < refPt.frontness - 1.0;

  return {
    socket: socketName,
    x: +pt.x.toFixed(2),
    y: +pt.y.toFixed(2),
    depth: +pt.depth.toFixed(2),
    behind,
    angle: +angle.toFixed(3),
    facing,
    visible: wPos[1] >= state.water,
  };
}

/** Project all 9 sockets at once for a given posed rig state. */
export function projectAllSockets2D(state: RigPoseState): Record<RigSocketName, ProjectedSocket2D> {
  const out = {} as Record<RigSocketName, ProjectedSocket2D>;
  for (const s of RIG_SOCKET_NAMES) out[s] = projectSocket2D(state, s);
  return out;
}
