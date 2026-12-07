// Pure-TypeScript 3D Character Skeleton, Socket Anchor & Declarative Keyframe Clip Engine (`engine/rig.ts`).
// Zero DOM, zero Three.js, zero Phaser — runs identically in browser, mobile, desktop, and Node 24.
//
// Core math, skeleton kinematics & 13° orthographic projection live in `./rig-core.ts`;
// body specs live in `./rig-bodies.ts`; plugin cosmetics/clips/validators live in `./rig-assets.ts`.
// This module provides built-in procedural animation pose evaluation and re-exports the full public Rig API
// with zero circular imports (`rig-bodies -> rig-core -> rig-assets -> rig`).
import {
  RIG_DUO_VIEW,
  createRigState,
  quatFromAxisAngle,
  quatFromEuler,
  quatMul,
  reachArm,
  updateRigMatrices,
  type MutVec3,
  type RigBodyKey,
  type RigBodySpec,
  type RigBoneName,
  type RigPoseState,
  type Vec3,
} from './rig-core.ts';

export {
  RIG_BODY_KEYS,
  RIG_BODY_EYE_STYLES,
  RIG_BODY_TAIL_STYLES,
  RIG_BODY_ATTACH_BONES,
  RIG_BODIES,
  rigBodyKeyFromIndex,
  RIG_BONE_NAMES,
  RIG_SOCKET_NAMES,
  RIG_COSMETIC_SLOTS,
  RIG_EYE_MODES,
  RIG_EASE_MODES,
  RIG_MODEL_SCALE,
  RIG_CELL_SIZE,
  RIG_CAMERA_ELEV_DEG,
  RIG_CAMERA_GROUND_Y,
  RIG_DUO_VIEW,
  RIG_COS_E,
  RIG_SIN_E,
  RIG_LIMITS,
  quatIdentity,
  quatMul,
  quatFromEuler,
  quatFromAxisAngle,
  quatFromUnitVectors,
  mat4Compose,
  mat4Mul,
  mat4Invert,
  mat4TransformPoint,
  mat4TransformDir,
  createRigState,
  updateRigMatrices,
  reachArm,
  getBodySockets,
  projectWorldPoint2D,
  projectSocket2D,
  projectAllSockets2D,
  type Vec3,
  type MutVec3,
  type Quat,
  type Mat4,
  type RigBodyKey,
  type RigBodySpec,
  type RigBodyEyeStyle,
  type RigBodyTailStyle,
  type RigBodyAttachBone,
  type RigBodyAttachment,
  type RigBodyCustomColors,
  type RigBoneName,
  type RigSocketName,
  type RigCosmeticSlot,
  type RigEyeMode,
  type RigEaseMode,
  type RigBoneTransform,
  type RigPoseState,
  type SocketDefinition,
  type ProjectedPoint2D,
  type ProjectedSocket2D,
} from './rig-core.ts';

// ---- Built-in Animation Pose Evaluator (16-direction procedural pose evaluator) ----

export const BUILTIN_ANIM_FRAMES: Readonly<Record<string, { readonly frames: number; readonly dirs: number }>> = {
  idle: { frames: 6, dirs: 16 },
  walk: { frames: 4, dirs: 16 },
  run: { frames: 4, dirs: 16 },
  swim: { frames: 4, dirs: 16 },
  dive: { frames: 3, dirs: 16 },
  float: { frames: 2, dirs: 1 },
  climb: { frames: 3, dirs: 16 },
  sit: { frames: 2, dirs: 16 },
  type: { frames: 4, dirs: 16 },
  sleep: { frames: 4, dirs: 1 },
  emWave: { frames: 3, dirs: 1 },
  emFacepalm: { frames: 3, dirs: 1 },
  emBroke: { frames: 4, dirs: 1 },
  emHug: { frames: 3, dirs: 1 },
  emRaise: { frames: 2, dirs: 1 },
  emClap: { frames: 2, dirs: 1 },
  emHeart: { frames: 2, dirs: 1 },
  emGiggle: { frames: 4, dirs: 1 },
  catType: { frames: 4, dirs: 16 },
  catPhone: { frames: 3, dirs: 16 },
  catStretch: { frames: 3, dirs: 16 },
  catRub: { frames: 4, dirs: 16 },
  catSpin: { frames: 4, dirs: 16 },
  catAngry: { frames: 2, dirs: 16 },
  catHeart: { frames: 3, dirs: 16 },
  duoHug: { frames: 4, dirs: 2 },
  duoFive: { frames: 4, dirs: 2 },
  duoBoop: { frames: 3, dirs: 2 },
  duoSpin: { frames: 2, dirs: 16 },
  duoFloat: { frames: 2, dirs: 2 },
};

/** Evaluate any built-in procedural animation at `(bodyOrKey, anim, frame, dir16)` to get exact 3D bone transforms & sockets. */
export function evaluateBuiltinPose(
  bodyOrKey: RigBodyKey | RigBodySpec,
  anim: string,
  frame = 0,
  dir16 = 0,
): RigPoseState {
  const meta = BUILTIN_ANIM_FRAMES[anim] ?? BUILTIN_ANIM_FRAMES.idle;
  const F = ((Math.floor(frame) % meta.frames) + meta.frames) % meta.frames;
  const t = F / meta.frames;
  const Ph = Math.PI * 2 * t;
  const yaw = meta.dirs === 1
    ? 0
    : meta.dirs === 2
      ? (((dir16 & 15) < 8 ? 1 : -1) * RIG_DUO_VIEW * Math.PI) / 8
      : ((dir16 & 15) / 16) * Math.PI * 2;

  const state = createRigState(bodyOrKey, yaw);
  const k = state.bones;
  const B = state.body;
  const H = B.head;

  const setEuler = (bone: RigBoneName, rx: number, ry: number, rz: number, order: 'XYZ' | 'YXZ' = 'XYZ') => {
    k[bone].quat = quatFromEuler(rx, ry, rz, order);
  };
  const armOff = (side: 'armL' | 'armR', off: Vec3) => {
    const s = side === 'armL' ? 1 : -1;
    reachArm(state, side, [s * B.arm.paw[0] + off[0], B.arm.paw[1] + off[1], B.arm.paw[2] + off[2]], false);
  };

  if (anim === 'idle') {
    const br = Math.sin(Ph * 2);
    state.torsoScale = [1 + 0.025 * br, 1 + 0.035 * br, 1 + 0.025 * br];
    state.bellyScale = [1 + 0.03 * br, 1 + 0.04 * br, 1 + 0.04 * br];
    k.chest.pos[1] += 0.3 * br;
    setEuler('neck', 0, 0.5 * Math.sin(Ph), -0.06 * Math.sin(Ph));
    k.tail1.quat = quatMul(k.tail1.quat, quatFromEuler(0, 0.15 * Math.sin(Ph), 0));
  } else if (anim === 'walk' || anim === 'run') {
    const run = anim === 'run';
    const sw = run ? 0.95 : 0.55;
    const c = Math.cos(Ph), s = Math.sin(Ph);
    setEuler('legL', -sw * c, 0, 0);
    setEuler('legR', sw * c, 0, 0);
    const lift = run ? 1.5 : 0.9;
    k.legL.pos[1] += lift * Math.max(0, s);
    k.legR.pos[1] += lift * Math.max(0, -s);
    k.hips.pos[1] = (run ? 1.8 : 0.6) * Math.abs(s);
    const hipsX = run ? (B.runLean ?? 0.14) : 0;
    setEuler('hips', hipsX, 0, (run ? 0.04 : 0.05) * c);
    if (run) setEuler('neck', -0.08, 0, 0);
    const a = run ? 2.4 : 1.2;
    armOff('armL', [0, run ? 1.2 : 0, a * c]);
    armOff('armR', [0, run ? 1.2 : 0, -a * c]);
    setEuler('tail0', B.tail.pitch, B.tail.yaw + (run ? 0.18 : 0.12) * s, 0, 'YXZ');
  } else if (anim === 'swim') {
    const s = Math.sin(Ph), c = Math.cos(Ph);
    setEuler('hips', 1.45, 0, 0);
    k.hips.pos = [0, -1.6 + 0.3 * Math.sin(Ph * 2), -5.5];
    state.torsoScale[2] *= 0.7;
    state.bellyScale[2] *= 0.7;
    setEuler('neck', -1.32, 0, 0);
    setEuler('tail0', B.tail.pitch - 1.4 + 0.25 * s, B.tail.yaw, 0, 'YXZ');
    reachArm(state, 'armL', [B.arm.s[0] + 1, 3 + 3 * c, 4 + 1.5 * s], false);
    reachArm(state, 'armR', [-B.arm.s[0] - 1, 3 - 3 * c, 4 - 1.5 * s], false);
    setEuler('legL', 0.5 * s, 0, 0);
    setEuler('legR', -0.5 * s, 0, 0);
    state.water = 3.4;
    state.shadow = false;
  } else if (anim === 'float') {
    setEuler('hips', -1.3, 0, 0);
    k.hips.pos = [0, 1.2 - 0.5 * F, 6.5];
    setEuler('neck', 0.95, 0, 0);
    reachArm(state, 'armL', [2.4, -3.5, 7], false);
    reachArm(state, 'armR', [-2.4, -3.5, 7], false);
    setEuler('legL', -1.5, 0, 0);
    setEuler('legR', -1.4, 0, 0);
    setEuler('tail0', B.tail.pitch + 0.6, B.tail.yaw, 0, 'YXZ');
    if (F === 1) state.eyeMode = 'shut';
    state.water = 4.2;
    state.shadow = false;
  } else if (anim === 'dive') {
    if (F === 0) {
      setEuler('hips', 0.55, 0, 0);
      k.hips.pos = [0, 1.0, -1.5];
      setEuler('legL', -0.55, 0, 0);
      setEuler('legR', -0.55, 0, 0);
      setEuler('neck', -0.35, 0, 0);
      reachArm(state, 'armL', [3, -4, 6], false);
      reachArm(state, 'armR', [-3, -4, 6], false);
    } else if (F === 1) {
      setEuler('hips', 1.1, 0, 0);
      k.hips.pos = [0, 7.0, -6.5];
      setEuler('neck', -0.25, 0, 0);
      setEuler('legL', 0.7, 0, 0);
      setEuler('legR', 0.7, 0, 0);
      reachArm(state, 'armL', [2.2, 7, 2.5]);
      reachArm(state, 'armR', [-2.2, 7, 2.5]);
      setEuler('tail0', B.tail.pitch - 1.0, B.tail.yaw, 0, 'YXZ');
    } else {
      setEuler('hips', 2.75, 0, 0);
      k.hips.pos = [0, 9.0, -1.5];
      setEuler('legL', 0.3, 0, 0);
      setEuler('legR', -0.2, 0, 0);
      setEuler('tail0', B.tail.pitch - 1.5, B.tail.yaw, 0, 'YXZ');
      state.water = 4.2;
      state.shadow = false;
    }
  } else if (anim === 'climb') {
    if (F === 0) {
      k.hips.pos[1] = -2.5;
      reachArm(state, 'armL', [4.4, 6.5, 12]);
      reachArm(state, 'armR', [-4.4, 6.5, 12]);
      setEuler('neck', -0.15, 0, 0);
      state.water = 8.5;
      state.shadow = false;
    } else if (F === 1) {
      setEuler('hips', 0.75, 0, 0);
      k.hips.pos = [0, -1.6, 1.5];
      setEuler('neck', -0.55, 0, 0);
      reachArm(state, 'armL', [3.4, -3.2, 8.5]);
      reachArm(state, 'armR', [-3.4, -1.6, 9.5]);
      setEuler('legL', -1.25, 0, 0);
      k.legL.pos[1] += 1.2;
      setEuler('legR', 0.35, 0, 0);
      state.water = 2.4;
      state.shadow = false;
    } else {
      setEuler('neck', 0, 0, 0.28);
      setEuler('hips', 0, 0, -0.08);
      state.eyeMode = 'squeeze';
      armOff('armL', [1.5, 0, 0]);
      armOff('armR', [-1.5, 0, 0]);
    }
  } else if (anim === 'sit' || anim === 'type') {
    const br = Math.sin(Ph);
    k.hips.pos = [0, -1.7, -0.6];
    setEuler('legL', -1.35, 0, 0.4);
    setEuler('legR', -1.35, 0, -0.4);
    setEuler('tail0', B.tail.pitch + 0.25, B.tail.yaw, 0, 'YXZ');
    if (anim === 'sit') {
      state.torsoScale = [1 + 0.02 * br, 1 + 0.03 * br, 1 + 0.02 * br];
      k.chest.pos[1] += 0.25 * br;
      reachArm(state, 'armL', [3.0, -5.6, 6.6], false);
      reachArm(state, 'armR', [-3.0, -5.6, 6.6], false);
    } else {
      const up = [[1, 0], [0, 0], [0, 1], [0, 0]][F % 4];
      setEuler('neck', 0.16, 0, 0);
      reachArm(state, 'armL', [2.6, -3.6 + 1.1 * up[0], 10.5]);
      reachArm(state, 'armR', [-2.6, -3.6 + 1.1 * up[1], 10.5]);
    }
  } else if (anim === 'sleep') {
    const br = Math.sin(Ph);
    setEuler('hips', 1.38, -1.15, 0, 'YXZ');
    k.hips.pos = [9.5, 7.8, -1.5];
    setEuler('neck', -1.05 + 0.03 * br, 0, 0);
    k.neck.pos[1] -= 0.5;
    state.torsoScale = [1 + 0.04 * br, 1 + 0.02 * br, 1 + 0.05 * br];
    reachArm(state, 'armL', [3.2, 6, 5], false);
    reachArm(state, 'armR', [-3.2, 6, 5], false);
    setEuler('legL', 1.2, 0, 0);
    setEuler('legR', 1.2, 0, 0);
    setEuler('tail0', B.tail.pitch - 1.35, B.tail.yaw + 0.6, 0, 'YXZ');
    state.eyeMode = 'shut';
  } else if (anim === 'emWave') {
    const out = [0, 1, 0.35][F] ?? 0;
    const up: Vec3 = [-(H.r[0] + 2.2) - 1.6 * out, H.c[1] + 1.5 + 1.2 * out, 3];
    k.armR.pos = [-(B.neckR[0] + 1.5), 1.5, 2.5];
    reachArm(state, 'armR', up);
    setEuler('neck', 0, 0, 0.08 * (out - 0.5));
    if (F > 0) state.eyeMode = 'happy';
  } else if (anim === 'emFacepalm') {
    const e: MutVec3 = [-B.eye.x + 0.5, H.c[1] + 0.5 + B.eye.y - (F ? 1 : 0), H.r[2] + H.c[2] + 3.2];
    if (F === 2) e[1] -= 2.4;
    k.armR.pos = [-B.eye.x, H.c[1] - 3.5, H.c[2] + H.r[2] * 0.6];
    reachArm(state, 'armR', e);
    setEuler('neck', 0.12, 0, 0);
  } else if (anim === 'emBroke') {
    const dy = F < 2 ? 0 : F === 2 ? 1.2 : -0.6;
    reachArm(state, 'armL', [4.2, -3.4 + dy, 9.6]);
    reachArm(state, 'armR', [-4.2, -3.4 + dy, 9.6]);
    if (F < 2) setEuler('neck', 0.15, 0, 0);
  } else if (anim === 'emHug') {
    reachArm(state, 'armL', [-2.6, -3.4, 12.6]);
    reachArm(state, 'armR', [2.6, -2.6, 12.6]);
    const sw = [0, 0.13, -0.13][F] ?? 0;
    setEuler('hips', 0, 0, sw);
    setEuler('neck', 0, 0, sw * 0.6);
    if (F > 0) state.eyeMode = 'happy';
  } else if (anim === 'emRaise') {
    k.hips.pos[1] = 1;
    k.chest.pos[1] += 1;
    const up: Vec3 = [-(H.r[0] + 1.5), H.c[1] + H.r[1] + 1.5, 2.5];
    k.armR.pos = [-(B.neckR[0] + 1.5), 1.5, 2.5];
    reachArm(state, 'armR', up);
  } else if (anim === 'emClap') {
    if (F === 0) {
      reachArm(state, 'armL', [10, 1.5, 4]);
      reachArm(state, 'armR', [-10, 1.5, 4]);
    } else {
      reachArm(state, 'armL', [0.6, -3, 10]);
      reachArm(state, 'armR', [-0.6, -3, 10]);
      state.eyeMode = 'happy';
    }
  } else if (anim === 'emHeart') {
    reachArm(state, 'armL', [3.8, -3.6, 9.4]);
    reachArm(state, 'armR', [-3.8, -3.6, 9.4]);
    if (F > 0) state.eyeMode = 'happy';
  } else if (anim === 'emGiggle') {
    const mz = B.muzzle;
    const my = H.c[1] + mz.c[1] - 0.2;
    const mzz = H.c[2] + Math.max(H.r[2], mz.c[2]) + 2.4;
    const up = F % 2;
    const tip = [0, 1, 0, -1][F] ?? 0;
    k.hips.pos[1] = up ? 0.9 : 0;
    setEuler('neck', 0.1, 0, 0.14 * tip);
    reachArm(state, 'armL', [2.0, my + (up ? 0.6 : 0), mzz]);
    reachArm(state, 'armR', [-2.2, my - 0.7 + (up ? 0.6 : 0), mzz - 0.3]);
    state.eyeMode = 'happy';
  } else if (anim === 'catType') {
    k.hips.pos = [0, -1.7, -1.2];
    setEuler('hips', 0.2, 0, 0);
    setEuler('legL', -1.35, 0, 0.4);
    setEuler('legR', -1.35, 0, -0.4);
    setEuler('neck', 0.05, 0, 0);
    const up = [[1, 0], [0, 0], [0, 1], [0, 0]][F % 4];
    reachArm(state, 'armL', [2.3, -4.5 + 1.2 * up[0], 8.6]);
    reachArm(state, 'armR', [-2.3, -4.5 + 1.2 * up[1], 8.6]);
  } else if (anim === 'catPhone') {
    setEuler('neck', 0.34, 0, 0);
    reachArm(state, 'armL', [2.4, -3.4 + (F === 2 ? 0.8 : 0), 7.6]);
    reachArm(state, 'armR', [-2.4, -3.2 + (F === 1 ? 0.8 : 0), 7.6]);
    if (F === 2) state.eyeMode = 'happy';
  } else if (anim === 'catStretch') {
    const tf = F === 0 ? 0 : 1;
    const lean = F === 2 ? 1 : 0;
    k.hips.pos[1] = 0.4 + 0.6 * tf;
    k.chest.pos[1] += 0.5 + 0.7 * tf;
    state.torsoScale[1] *= 1.05 + 0.06 * tf;
    setEuler('hips', 0, 0, -0.14 * lean);
    setEuler('neck', -0.2, 0, -0.12 * lean);
    reachArm(state, 'armL', [H.r[0] * 0.4 + 1, H.c[1] + H.r[1] + 2.5 + 1.5 * tf, 2.5]);
    reachArm(state, 'armR', [-(H.r[0] * 0.4 + 1), H.c[1] + H.r[1] + 2.5 + 1.5 * tf, 2.5]);
    state.eyeMode = 'shut';
  } else if (anim === 'catRub') {
    const lean = [-1, 0, 1, 0][F] ?? 0;
    setEuler('hips', 0, 0, 0.16 * lean);
    setEuler('neck', 0, 0, 0.38 * lean);
    setEuler('tail0', B.tail.pitch, B.tail.yaw + 0.3 * lean, 0, 'YXZ');
    reachArm(state, 'armL', [2.4, -2.6, 7.2 + (F % 2) * 0.8], false);
    reachArm(state, 'armR', [-2.4, -2.6, 7.2 + ((F + 1) % 2) * 0.8], false);
    state.eyeMode = 'happy';
  } else if (anim === 'catSpin') {
    setEuler('hips', 0, (F * Math.PI) / 2, 0);
    k.hips.pos[1] = [0, 2.4, 0.8, 2.4][F] ?? 0;
    reachArm(state, 'armL', [6.5, 5.5, 2.5]);
    reachArm(state, 'armR', [-6.5, 5.5, 2.5]);
    if (F % 2) state.eyeMode = 'happy';
  } else if (anim === 'catAngry') {
    const f = F % 2;
    state.torsoScale = [1.1, 1.1, 1.1];
    state.bellyScale = [1.06, 1.06, 1.06];
    k.hips.pos = [0.6 * (f ? 1 : -1), 0.8, 0];
    setEuler('neck', 0.12, 0, 0.06 * (f ? -1 : 1));
    setEuler('tail0', 1.3, B.tail.yaw * 0.25, 0, 'YXZ');
    reachArm(state, 'armL', [7.4, 2.8, 4.6]);
    reachArm(state, 'armR', [-7.4, 2.8, 4.6]);
  } else if (anim === 'catHeart') {
    const z = Math.max(B.arm.paw[2], B.belly.c[2] + B.belly.r[2] - 1) + 2.2;
    setEuler('neck', -0.08, 0, 0);
    k.hips.pos[1] = F === 2 ? 0.5 : 0;
    reachArm(state, 'armL', [1.6, -0.4, z]);
    reachArm(state, 'armR', [-1.6, -0.4, z]);
    if (F > 0) state.eyeMode = 'happy';
  } else if (anim === 'duoHug' || anim === 'duoBoop') {
    // Two-person side-view poses for two-character side-view interaction (`duoPose`):
    // partner sits to the right (`s = 1`, `dir16 < 8`) or left (`s = -1`), turned 3/4 toward partner (`yaw = ±RIG_DUO_VIEW*pi/8`).
    const s = (dir16 & 15) < 8 ? 1 : -1;
    const ya = s * (Math.PI / 2 - Math.abs(yaw));
    const cosY = Math.cos(ya);
    const sinY = Math.sin(ya);
    const P = (x: number, y: number, z: number): Vec3 => [x * cosY + z * sinY, y, -x * sinY + z * cosY];
    const side: 'armL' | 'armR' = s > 0 ? 'armL' : 'armR';
    const sx = s > 0 ? 1 : -1;
    if (B.cat) setEuler('tail0', 1.05, B.tail.yaw * 0.3, 0, 'YXZ');

    if (anim === 'duoBoop') {
      setEuler('neck', 0, ya * ([0.6, 0.8, 0.4][F] ?? 0.4), 0);
      k.hips.quat = quatFromAxisAngle(P(1, 0, 0), [0.12, 0.26, 0][F] ?? 0);
      if (B.cat) {
        const off = P(0, 0, [0.8, 2.0, 0][F] ?? 0);
        k.neck.pos[0] += off[0];
        k.neck.pos[1] += off[1];
        k.neck.pos[2] += off[2];
      }
      if (F === 1) state.eyeMode = 'shut';
      if (F === 2) {
        state.eyeMode = 'happy';
        k.hips.pos[1] = 0.8;
        reachArm(state, side, P(sx * (B.neckR[0] + 2), 3, 3), false);
      } else if (!B.cat) {
        reachArm(state, 'armL', P(2.4, -3.2, 6.2), false);
        reachArm(state, 'armR', P(-2.4, -3.2, 6.2), false);
      }
    } else {
      const view = s * (Math.PI / 2 - Math.abs(ya));
      const leanAndTurn = (leanR: number, bodyF: number) => {
        k.hips.quat = quatMul(
          quatFromAxisAngle(P(1, 0, 0), leanR),
          quatFromAxisAngle([0, 1, 0], -view * bodyF),
        );
      };
      if (B.cat) {
        leanAndTurn(0.06 + (F ? 0.04 : 0), 0.4);
        const shift = P(0, 0, F ? -1.4 : -0.8);
        k.hips.pos[0] += shift[0];
        k.hips.pos[1] += shift[1];
        k.hips.pos[2] += shift[2];
        const faceF = [0.6, 1, 0.9, 1][F] ?? 1;
        setEuler('neck', 0, -view * (faceF - 0.4), ([0, 0.3, 0.1, 0.3][F] ?? 0) * -sx);
        reachArm(state, 'armL', P(2.4, -2.6, 7.4 + (F % 2) * 0.8), false);
        reachArm(state, 'armR', P(-2.4, -2.6, 7.4 + ((F + 1) % 2) * 0.8), false);
        if (F) state.eyeMode = 'happy';
      } else {
        const back = (F ? 2.6 : 1.4) + Math.max(0, H.r[0] - 9.4) * 0.6;
        leanAndTurn([0.1, 0.18, 0.14, 0.18][F] ?? 0.14, 0.6);
        const shift = P(0, F === 2 ? 0.5 : 0, -back);
        k.hips.pos[0] += shift[0];
        k.hips.pos[1] += shift[1];
        k.hips.pos[2] += shift[2];
        const faceF = [0.7, 1, 0.9, 1][F] ?? 1;
        setEuler('neck', 0, -view * (faceF - 0.6), ([0.06, 0.24, 0.12, 0.22][F] ?? 0.12) * -sx);
        const tailYawAdd = ([0, 0.2, -0.1, 0.25][F] ?? 0) * sx;
        setEuler('tail0', B.tail.pitch, B.tail.yaw + tailYawAdd, 0, 'YXZ');
        reachArm(state, 'armL', P(2.4, -3, 6 + (F % 2) * 0.6), false);
        reachArm(state, 'armR', P(-2.4, -3, 6 + ((F + 1) % 2) * 0.6), false);
        if (F) state.eyeMode = 'happy';
      }
    }
  }

  updateRigMatrices(state);
  return state;
}

export {
  RIG_PRIMITIVE_SHAPES,
  validateRigCosmetic,
  validateRigClip,
  validateRigPrimitiveList,
  validateRigPixelSprite,
  evaluateRigClip,
  rigClipFrameCount,
  type RigPrimitiveShape,
  type RigPrimitiveSpec,
  type RigPixelSpriteSpec,
  type RigCosmeticSpec,
  type RigPropInstance,
  type RigBonePoseOverride,
  type RigKeyframe,
  type RigClip,
} from './rig-assets.ts';

export {
  RIG_BODY_CATEGORIES,
  RIG_DECOR_GROUPS,
  validateRigCustomBody,
  compileCustomBodySpec,
  validateRigDecorProp,
  type RigBodyCategory,
  type RigCustomBodyDefaultColors,
  type RigCustomBodySpec,
  type RigDecorGroup,
  type RigDecorPropSpec,
} from './rig-custom.ts';
