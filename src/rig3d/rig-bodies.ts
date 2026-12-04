// Canonical 3D skeleton proportions for all 8 Raft Deck character bodies (`engine/rig.ts`).
// Pure zero-DOM data catalog matching `assets/otters3d/otter3d.js`.
import type { RigPrimitiveSpec, Vec3 } from './rig.ts';

export const RIG_BODY_KEYS = ['0', 'A', 'B', 'C', 'Y', 'K', 'M', 'G'] as const;
export type RigBodyKey = (typeof RIG_BODY_KEYS)[number];

export const RIG_BODY_EYE_STYLES = ['otter', 'big', 'cat', 'dot', 'blue'] as const;
export type RigBodyEyeStyle = (typeof RIG_BODY_EYE_STYLES)[number];

export const RIG_BODY_TAIL_STYLES = ['otter', 'cat', 'fluffy', 'curled', 'stub'] as const;
export type RigBodyTailStyle = (typeof RIG_BODY_TAIL_STYLES)[number];

export const RIG_BODY_ATTACH_BONES = ['head', 'chest', 'hips', 'tail0', 'armL', 'armR'] as const;
export type RigBodyAttachBone = (typeof RIG_BODY_ATTACH_BONES)[number];

export interface RigBodyCustomColors {
  readonly head?: string;
  readonly torso?: string;
  readonly belly?: string;
  readonly muzzle?: string;
  readonly mask?: string;
  readonly nose?: string;
  readonly blush?: string;
  readonly ear?: string;
  readonly earIn?: string;
  readonly eye?: string;
  readonly tail?: string;
  readonly tailTip?: string;
  readonly feet?: string;
  readonly arm?: string;
}

export interface RigBodyAttachment {
  readonly bone: RigBodyAttachBone;
  readonly primitives: readonly RigPrimitiveSpec[];
}

export interface RigBodySpec {
  readonly key: RigBodyKey;
  /** Optional custom character ID when compiled from a Data Pack or Mod `RigCustomBodySpec`. */
  readonly customId?: string;
  readonly customName?: string;
  readonly cat?: boolean;
  readonly oneGroup?: boolean;
  readonly head: { readonly c: Vec3; readonly r: Vec3; readonly sq?: number };
  readonly mask?: { readonly c: Vec3; readonly r: Vec3 };
  readonly muzzle: { readonly c: Vec3; readonly r: Vec3 };
  readonly nose: Vec3;
  readonly noNose?: boolean;
  readonly noBlush?: boolean;
  readonly noWhiskers?: boolean;
  readonly eye: { readonly x: number; readonly y: number; readonly r: Vec3; readonly small?: boolean; readonly noHi?: boolean; readonly hi2?: boolean };
  readonly blush: { readonly x: number; readonly y: number };
  readonly cheeks?: { readonly x: number; readonly y: number; readonly z: number; readonly r: Vec3 };
  readonly cowlick?: boolean;
  readonly tufts?: { readonly x: number; readonly y: number; readonly z: number; readonly r: Vec3; readonly rot: number };
  readonly ear: { readonly p: Vec3; readonly r: Vec3; readonly cone?: boolean; readonly tilt?: number; readonly hidden?: boolean };
  readonly torso: { readonly c: Vec3; readonly r: Vec3; readonly sq?: number };
  readonly belly: { readonly c: Vec3; readonly r: Vec3 };
  readonly chestY: number;
  readonly neckR: readonly [number, number];
  readonly scarfY?: number;
  readonly scarfDy?: number;
  readonly hatPad?: number;
  readonly phonesY?: number;
  readonly runLean?: number;
  readonly arm: { readonly s: Vec3; readonly paw: Vec3; readonly len: number; readonly r: number };
  readonly hip: Vec3;
  readonly leg: number;
  readonly legR: number;
  readonly tail: {
    readonly base: Vec3;
    readonly yaw: number;
    readonly pitch: number;
    readonly hidden?: boolean;
    readonly segs?: ReadonlyArray<readonly [number, number, number, number, number?]>;
    readonly tube?: ReadonlyArray<readonly [number, number, number, number?, number?]>;
  };
  /** Material overrides matching `otter3d.js` (`head`, `torso`, `belly`, `arm`, `leg`, `foot`, `nose`, `earIn`, `ears`, `muzzle`, `mark`). */
  readonly mats?: {
    readonly head?: number;
    readonly torso?: number;
    readonly belly?: number;
    readonly arm?: number;
    readonly leg?: number;
    readonly foot?: number;
    readonly nose?: number;
    readonly earIn?: number;
    readonly ears?: readonly [number, number];
    readonly muzzle?: number;
    readonly mark?: number;
  };
  readonly locks?: ReadonlyArray<readonly [number, number, number, Vec3, number, number]>;
  /** Optional custom hex palette overrides for mod/pack-contributed playable characters. */
  readonly customColors?: RigBodyCustomColors;
  /** Optional custom eye stamp style for mod/pack-contributed playable characters. */
  readonly customEyeStyle?: RigBodyEyeStyle;
  /** Optional extra bone-attached 3D primitives (beaks, cheek fluff, antlers, flippers, antennae, etc.). */
  readonly customExtras?: readonly RigBodyAttachment[];
}

// Material IDs matching `assets/otters3d/palette.js` (1 fur, 2 cream, 11 feet, 14 yfur, 15 catNose, 16 catEarIn, 18 mWhite, 19 mFur)
const MAT_FUR = 1;
const MAT_CREAM = 2;
const MAT_FEET = 11;
const MAT_YFUR = 14;
const MAT_CATNOSE = 15;
const MAT_CATEAR = 16;
const MAT_MWHITE = 18;
const MAT_MFUR = 19;

/** Exact canonical proportions of all 8 Raft Deck character bodies. */
export const RIG_BODIES: Readonly<Record<RigBodyKey, RigBodySpec>> = {
  '0': {
    key: '0',
    head: { c: [0, 5.8, 0.4], r: [10.0, 7.7, 8.6] },
    mask: { c: [0, -3.0, 3.2], r: [6.6, 3.9, 5.8] },
    muzzle: { c: [0, -3.2, 7.6], r: [2.7, 1.9, 1.8] },
    nose: [0, -2.0, 9.4],
    eye: { x: 4.7, y: 0.6, r: [2.2, 2.9, 1.6] },
    blush: { x: 7.0, y: -2.6 },
    ear: { p: [8.4, 5.6, -1.0], r: [2.0, 2.8, 1.6], tilt: 0.5 },
    torso: { c: [0, 7.2, -0.3], r: [8.0, 5.6, 6.4] },
    belly: { c: [0, 6.8, 2.6], r: [6.6, 4.8, 4.6] },
    chestY: 10.0,
    neckR: [6.6, 5.6],
    scarfDy: 1.0,
    arm: { s: [6.6, 0.0, 1.6], paw: [5.8, -3.4, 5.6], len: 4.0, r: 1.6 },
    hip: [3.6, 3.6, 0.6],
    leg: 2.3,
    legR: 1.9,
    tail: {
      base: [2.2, 2.4, -4.6],
      yaw: 1.3,
      pitch: 0.12,
      segs: [
        [1.7, 1.5, 2.8, MAT_FUR],
        [1.5, 1.3, 2.8, MAT_FUR],
        [1.3, 1.1, 2.6, MAT_FUR],
        [1.0, 0.9, 2.2, MAT_FUR],
      ],
    },
  },
  A: {
    key: 'A',
    head: { c: [0, 6.8, 0.2], r: [10.2, 7.9, 8.7] },
    muzzle: { c: [0, -3.2, 7.0], r: [5.0, 3.3, 3.0] },
    nose: [0, -1.9, 9.8],
    eye: { x: 4.6, y: 0.8, r: [1.9, 2.6, 1.5] },
    blush: { x: 7.0, y: -2.3 },
    ear: { p: [8.4, 6.2, -1.2], r: [2.6, 2.6, 2.1] },
    torso: { c: [0, 7.4, -0.2], r: [6.6, 6.0, 6.0] },
    belly: { c: [0, 6.8, 2.6], r: [4.6, 4.6, 4.0] },
    chestY: 10.5,
    neckR: [5.8, 5.2],
    arm: { s: [5.6, 0.2, 0.4], paw: [6.6, -4.6, 1.6], len: 4.2, r: 1.5 },
    hip: [3.0, 3.6, 0.5],
    leg: 2.3,
    legR: 1.8,
    tail: {
      base: [1.6, 3.6, -4.6],
      yaw: 1.0,
      pitch: 0.1,
      segs: [
        [2.4, 2.4, 2.8, MAT_FUR],
        [2.6, 2.6, 2.8, MAT_FUR],
        [2.2, 2.2, 2.4, MAT_FUR],
      ],
    },
  },
  B: {
    key: 'B',
    head: { c: [0, 7.1, 0.4], r: [11.0, 8.0, 9.0] },
    mask: { c: [0, -1.5, 2.6], r: [9.6, 6.4, 7.0] },
    muzzle: { c: [0, -3.0, 8.6], r: [3.6, 2.4, 2.2] },
    nose: [0, -1.8, 10.6],
    eye: { x: 4.9, y: 0.5, r: [2.0, 2.25, 1.5] },
    blush: { x: 7.6, y: -2.4 },
    ear: { p: [10.2, 4.6, -1.4], r: [2.7, 2.7, 2.2] },
    torso: { c: [0, 7.2, -0.3], r: [7.8, 5.6, 6.4] },
    belly: { c: [0, 6.8, 2.6], r: [6.0, 4.4, 4.4] },
    chestY: 10.5,
    neckR: [6.6, 5.6],
    scarfDy: 0.1,
    arm: { s: [5.6, 0.0, 2.6], paw: [2.6, -2.8, 8.4], len: 4.4, r: 1.65 },
    hip: [3.4, 3.6, 0.6],
    leg: 2.3,
    legR: 1.9,
    tail: {
      base: [1.8, 3.0, -5.0],
      yaw: 1.05,
      pitch: 0.1,
      segs: [
        [2.5, 1.7, 3.0, MAT_FUR],
        [3.0, 1.1, 3.0, MAT_FUR],
        [2.6, 0.9, 2.2, MAT_FEET],
      ],
    },
  },
  C: {
    key: 'C',
    head: { c: [0, 6.9, 0.2], r: [10.2, 8.2, 8.6], sq: 2.7 },
    hatPad: 0.7,
    muzzle: { c: [0, -3.4, 7.0], r: [4.4, 2.9, 2.8] },
    nose: [0, -2.4, 9.6],
    eye: { x: 4.5, y: 0.9, r: [1.8, 2.9, 1.5], hi2: true },
    blush: { x: 6.9, y: -2.0 },
    cheeks: { x: 7.2, y: -3.9, z: 4.4, r: [2.4, 2.0, 2.4] },
    cowlick: true,
    ear: { p: [8.6, 6.6, -1.4], r: [2.5, 2.5, 2.0] },
    torso: { c: [0, 7.2, -0.2], r: [7.0, 5.6, 6.0], sq: 2.6 },
    belly: { c: [0, 6.6, 2.5], r: [5.0, 4.2, 4.2] },
    chestY: 10.5,
    neckR: [6.0, 5.4],
    arm: { s: [6.0, 0.0, 0.8], paw: [7.4, -4.4, 2.4], len: 4.2, r: 1.6 },
    hip: [3.2, 3.6, 0.5],
    leg: 2.3,
    legR: 1.9,
    tail: {
      base: [2.6, 4.2, -4.2],
      yaw: 1.05,
      pitch: 0.32,
      segs: [
        [2.9, 2.9, 3.0, MAT_FUR],
        [3.4, 3.3, 3.2, MAT_FUR, 0.28],
        [2.9, 2.9, 2.7, MAT_FUR, 0.25],
      ],
    },
  },
  Y: {
    key: 'Y',
    head: { c: [0, 6.4, 0.6], r: [11.4, 9.2, 10.0] },
    mats: { head: MAT_YFUR, torso: MAT_YFUR },
    mask: { c: [0, -2.6, 3.0], r: [8.8, 5.6, 7.2] },
    muzzle: { c: [0, -3.4, 9.0], r: [3.4, 2.3, 2.2] },
    nose: [0, -2.2, 11.0],
    eye: { x: 4.9, y: 0.6, r: [2.0, 2.3, 1.5] },
    blush: { x: 7.6, y: -2.6 },
    ear: { p: [9.8, 5.4, -1.2], r: [2.5, 2.5, 2.0] },
    torso: { c: [0, 7.0, -0.2], r: [9.4, 6.6, 8.2] },
    belly: { c: [0, 6.6, 3.6], r: [7.0, 5.0, 5.0] },
    chestY: 10.5,
    neckR: [7.4, 6.6],
    scarfDy: 1.2,
    arm: { s: [6.0, -0.4, 3.2], paw: [3.4, -3.4, 8.2], len: 3.6, r: 1.6 },
    hip: [4.0, 3.6, 1.2],
    leg: 2.1,
    legR: 2.0,
    tail: {
      base: [2.2, 3.0, -6.6],
      yaw: 1.05,
      pitch: 0.1,
      segs: [
        [3.0, 1.9, 3.2, MAT_FUR],
        [3.3, 1.3, 3.0, MAT_FUR],
        [2.6, 1.0, 2.2, MAT_FEET],
      ],
    },
  },
  K: {
    key: 'K',
    cat: true,
    head: { c: [0, 5.7, 0.4], r: [10.6, 8.2, 9.2] },
    mats: { head: MAT_CREAM, torso: MAT_CREAM, arm: MAT_CREAM, leg: MAT_CREAM, foot: MAT_CREAM, nose: MAT_CATNOSE, earIn: MAT_CATEAR, ears: [MAT_FUR, MAT_CREAM] },
    muzzle: { c: [0, -3.0, 7.4], r: [3.4, 2.3, 2.1] },
    nose: [0, -1.9, 9.3],
    eye: { x: 4.5, y: 0.1, r: [1.4, 1.5, 1.2], small: true },
    blush: { x: 7.0, y: -2.6 },
    ear: { p: [6.1, 8.7, -0.6], r: [3.8, 6.6, 2.5], cone: true, tilt: 0.34 },
    torso: { c: [0, 7.3, -0.6], r: [8.4, 5.6, 7.4] },
    belly: { c: [0, 6.6, 2.6], r: [6.4, 4.4, 4.6] },
    chestY: 10.0,
    neckR: [6.8, 6.0],
    phonesY: 0.6,
    arm: { s: [5.4, -0.2, 2.8], paw: [3.0, -3.2, 7.8], len: 3.2, r: 1.5 },
    hip: [3.6, 3.6, 1.0],
    leg: 2.2,
    legR: 1.9,
    tail: {
      base: [-2.0, 4.4, -5.4],
      yaw: 1.3,
      pitch: 0.45,
      tube: [
        [1.7, 3.2, MAT_CREAM],
        [1.65, 2.4, MAT_CREAM, 0.1, -0.1],
        [1.6, 2.2, MAT_FUR, 0.15, -0.1],
        [1.55, 2.2, MAT_CREAM, 0.3, 0],
        [1.55, 2.0, MAT_FUR, 0.3, 0],
        [1.5, 1.6, MAT_FUR, 0.25, 0],
      ],
    },
  },
  M: {
    key: 'M',
    cat: true,
    oneGroup: true,
    head: { c: [0, 6.4, 0.2], r: [11.0, 7.0, 9.0] },
    mats: { head: MAT_MWHITE, torso: MAT_MWHITE, belly: MAT_MWHITE, arm: MAT_MWHITE, leg: MAT_MWHITE, foot: MAT_MWHITE, ears: [MAT_MFUR, MAT_MFUR], muzzle: MAT_MWHITE, mark: MAT_MFUR },
    muzzle: { c: [0, -1.4, 7.8], r: [2.0, 1.2, 1.2] },
    nose: [0, 0.4, 9.9],
    noNose: true,
    noBlush: true,
    noWhiskers: true,
    eye: { x: 5.3, y: 0.4, r: [0.7, 1.9, 1.0], small: true, noHi: true },
    blush: { x: 7.0, y: -2.6 },
    ear: { p: [6.8, 7.4, -0.8], r: [4.4, 5.4, 2.6], cone: true, tilt: 0.42 },
    locks: [
      [10.0, -0.6, 1.5, [1, -0.3, 0.1], 5.6, 1.7],
      [9.0, -3.6, 1.8, [0.75, -0.9, 0.15], 5.0, 1.6],
      [10.2, 2.8, 0.2, [1, 0.2, 0], 4.4, 1.6],
      [9.0, -1.6, -3.5, [0.9, -0.5, -0.5], 4.6, 1.6],
      [6.4, -4.4, 4.6, [0.45, -1, 0.3], 3.6, 1.4],
      [3.0, 6.2, -1.0, [0.2, 1, 0.1], 2.6, 1.3],
    ],
    torso: { c: [0, 8.6, -0.2], r: [9.2, 8.6, 7.6] },
    belly: { c: [0, 7.6, 2.0], r: [7.4, 7.0, 5.6] },
    chestY: 12.0,
    neckR: [9.0, 7.6],
    scarfY: -4.4,
    phonesY: 0.6,
    runLean: 0,
    arm: { s: [7.0, -1.2, 3.4], paw: [7.2, -4.6, 6.2], len: 2.4, r: 1.5 },
    hip: [3.8, 3.2, 1.2],
    leg: 1.9,
    legR: 2.0,
    tail: {
      base: [2.0, 4.8, -5.6],
      yaw: -1.25,
      pitch: 0.7,
      tube: [
        [1.5, 3.4, MAT_MFUR],
        [1.45, 2.6, MAT_MFUR, 0.05, 0.15],
        [1.45, 2.4, MAT_MFUR, 0.05, 0.15],
        [1.4, 2.2, MAT_MFUR, 0.2, 0],
        [1.5, 1.8, MAT_MFUR, 0.25, 0],
      ],
    },
  },
  G: {
    key: 'G',
    cat: true,
    head: { c: [0, 5.6, 0.4], r: [10.8, 8.0, 9.0] },
    mats: { head: MAT_FUR, torso: MAT_CREAM, arm: MAT_CREAM, leg: MAT_CREAM, foot: MAT_CREAM, ears: [MAT_FUR, MAT_FUR] },
    muzzle: { c: [0, -3.4, 7.2], r: [2.6, 1.8, 1.8] },
    nose: [0, -2.4, 8.8],
    noNose: true,
    noBlush: true,
    noWhiskers: true,
    eye: { x: 4.3, y: 0.3, r: [0.8, 1.7, 1.0], small: true, noHi: true },
    blush: { x: 7.0, y: -2.6 },
    ear: { p: [6.4, 8.3, -0.6], r: [4.3, 6.4, 2.6], cone: true, tilt: 0.4 },
    tufts: { x: 9.6, y: -3.4, z: 1.2, r: [2.6, 1.3, 2.4], rot: 0.55 },
    torso: { c: [0, 7.6, -0.4], r: [7.8, 6.2, 7.0] },
    belly: { c: [0, 6.6, 2.4], r: [6.0, 4.6, 4.6] },
    chestY: 10.6,
    neckR: [6.4, 5.8],
    phonesY: 0.6,
    arm: { s: [5.2, -0.2, 2.6], paw: [3.4, -3.0, 7.4], len: 3.0, r: 1.4 },
    hip: [3.4, 3.6, 1.0],
    leg: 2.2,
    legR: 1.8,
    tail: {
      base: [-1.9, 4.2, -5.0],
      yaw: 1.3,
      pitch: 0.45,
      tube: [
        [1.6, 3.2, MAT_FUR],
        [1.6, 2.4, MAT_FUR, 0.1, -0.1],
        [1.6, 2.2, MAT_FUR, 0.15, -0.1],
        [1.55, 2.2, MAT_FUR, 0.3, 0],
        [1.55, 2.0, MAT_FUR, 0.3, 0],
      ],
    },
  },
};

export function rigBodyKeyFromIndex(bodyIdx: number): RigBodyKey {
  if (Number.isInteger(bodyIdx) && bodyIdx >= 0 && bodyIdx < RIG_BODY_KEYS.length) {
    return RIG_BODY_KEYS[bodyIdx];
  }
  return '0';
}
