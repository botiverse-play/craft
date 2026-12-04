// Declarative Rig plugin primitives, cosmetics, keyframe clips, strict validators, and keyframe interpolation (`engine/rig-assets.ts`).
// Pure zero-DOM module re-exported by `engine/rig.ts` (zero cycle with `rig.ts` via `rig-core.ts`).
import {
  RIG_BONE_NAMES,
  RIG_COSMETIC_SLOTS,
  RIG_EASE_MODES,
  RIG_EYE_MODES,
  RIG_LIMITS,
  RIG_SOCKET_NAMES,
  createRigState,
  quatFromEuler,
  quatMul,
  reachArm,
  updateRigMatrices,
  type MutVec3,
  type RigBodyKey,
  type RigBodySpec,
  type RigBoneName,
  type RigCosmeticSlot,
  type RigEaseMode,
  type RigEyeMode,
  type RigPoseState,
  type RigSocketName,
  type Vec3,
} from './rig-core.ts';

export const RIG_PRIMITIVE_SHAPES = ['ellipsoid', 'box', 'cone', 'capsule', 'cylinder', 'torus'] as const;
export type RigPrimitiveShape = (typeof RIG_PRIMITIVE_SHAPES)[number];
const RIG_PRIMITIVE_SHAPE_SET = new Set<string>(RIG_PRIMITIVE_SHAPES);

/** A single lightweight 3D volume primitive attached in socket local space (or prop local space). */
export interface RigPrimitiveSpec {
  readonly shape: RigPrimitiveShape;
  readonly pos: Vec3;
  readonly size: Vec3; // ellipsoid: [rx,ry,rz]; box: half-extents [hx,hy,hz]; cone: [r,h,r]; capsule: [r,len,r]; torus: [majorR,tubeR,1]
  readonly rot?: Vec3; // Euler XYZ radians
  readonly color: string; // hex '#rrggbb' -> auto-derived into Deck 4-shade pixel ramp!
  readonly shade?: 'ramp' | 'flat'; // 'ramp' uses 2D crescent + selective outline; 'flat' uses fixed color
  readonly outline?: boolean; // default true
  readonly group?: number; // outline group override (default cosmetic group)
}

/** Optional 2D pixel grid sprite for a cosmetic (e.g. 12x12 pixel art, 1-4 views). */
export interface RigPixelSpriteSpec {
  readonly width: number;
  readonly height: number;
  readonly anchorX: number; // pixel center anchored onto socket
  readonly anchorY: number;
  readonly palette: Readonly<Record<string, string>>; // single-char key -> '#rrggbb'
  readonly front: readonly string[]; // rows top-down, '.' or ' ' = transparent
  readonly side?: readonly string[]; // optional side view (auto-mirrored for sideL/sideR)
  readonly back?: readonly string[]; // optional back view
}

/** Declarative socket-attached cosmetic contributed by a Data Pack or Mod (zero PNG sheet baking). */
export interface RigCosmeticSpec {
  readonly id: string; // e.g. 'pack:royal:crown' or 'mod:cafe:mug'
  readonly name: string;
  readonly socket: RigSocketName;
  readonly slot: RigCosmeticSlot;
  readonly offset?: Vec3;
  readonly rot?: Vec3;
  readonly scale?: number;
  readonly primitives?: readonly RigPrimitiveSpec[];
  readonly pixels?: RigPixelSpriteSpec;
}

/** Declarative prop temporarily shown on a socket during a `RigClip` keyframe. */
export interface RigPropInstance {
  readonly socket: RigSocketName;
  readonly offset?: Vec3;
  readonly rot?: Vec3;
  readonly scale?: number;
  readonly primitives: readonly RigPrimitiveSpec[];
}

export interface RigBonePoseOverride {
  readonly pos?: Vec3; // additive offset in bone parent space
  readonly rot?: Vec3; // additive Euler XYZ radians
  readonly scale?: Vec3; // multiplicative scale
}

export interface RigKeyframe {
  readonly at: number; // normalized [0..1]
  readonly ease?: RigEaseMode;
  readonly bones?: Readonly<Partial<Record<RigBoneName, RigBonePoseOverride>>>;
  readonly reach?: Readonly<Partial<Record<'armL' | 'armR', { readonly target: Vec3; readonly stretch?: boolean }>>>;
  readonly eyes?: RigEyeMode;
  readonly water?: number | null;
  readonly props?: readonly RigPropInstance[];
}

/** Declarative bone-keyframe animation clip contributed by a Data Pack or Mod. */
export interface RigClip {
  readonly id: string; // e.g. 'pack:cafe:sip' or 'mod:party:cheer'
  readonly name: string;
  readonly durationMs: number;
  readonly fps: number;
  readonly dirs: 1 | 4 | 8 | 16;
  readonly loop: boolean;
  readonly icon?: string;
  readonly keyframes: readonly RigKeyframe[];
}

// ---- Strict Validators (Safe for Layer 1 Data Packs & Layer 2 Sandboxed Mods) ----

export const RIG_ID_RE = /^[a-z0-9][a-z0-9:_-]{1,63}$/;
export const RIG_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const HEX_COLOR_RE = RIG_HEX_COLOR_RE;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const STRIP_CTRL_RE = /[\p{Cc}\p{Cf}\p{Cs}]/gu;

const SOCKET_SET = new Set<string>(RIG_SOCKET_NAMES);
const BONE_SET = new Set<string>(RIG_BONE_NAMES);
const SLOT_SET = new Set<string>(RIG_COSMETIC_SLOTS);
const EYE_SET = new Set<string>(RIG_EYE_MODES);
const EASE_SET = new Set<string>(RIG_EASE_MODES);

export function cleanRigText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return [...v.replace(STRIP_CTRL_RE, '').trim()].slice(0, max).join('');
}
const cleanStr = cleanRigText;

export function hasRigForbiddenKey(v: unknown, depth = 0): boolean {
  if (depth > 10 || v === null || typeof v !== 'object') return false;
  if (Array.isArray(v)) return v.some((x) => hasRigForbiddenKey(x, depth + 1));
  for (const k of Object.keys(v as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (hasRigForbiddenKey((v as Record<string, unknown>)[k], depth + 1)) return true;
  }
  return false;
}
const hasForbidden = hasRigForbiddenKey;

export function cleanRigVec3(v: unknown, min: number, max: number): Vec3 | null {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const n = Number(v[i]);
    if (!Number.isFinite(n) || n < min || n > max) return null;
    out[i] = +n.toFixed(4);
  }
  return out;
}
const cleanVec3 = cleanRigVec3;

export function validateRigPrimitiveList(raw: unknown, maxCount: number): { ok: true; list: RigPrimitiveSpec[] } | { ok: false; code: string; message: string } {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > maxCount) {
    return { ok: false, code: 'E_RIG_PRIM', message: `primitives must have 1..${maxCount} entries` };
  }
  const list: RigPrimitiveSpec[] = [];
  for (let i = 0; i < raw.length; i++) {
    const pr = raw[i];
    if (!pr || typeof pr !== 'object' || Array.isArray(pr)) {
      return { ok: false, code: 'E_RIG_PRIM', message: `primitive[${i}] must be an object` };
    }
    const r = pr as Record<string, unknown>;
    if (typeof r.shape !== 'string' || !RIG_PRIMITIVE_SHAPE_SET.has(r.shape)) {
      return { ok: false, code: 'E_RIG_PRIM', message: `primitive[${i}].shape invalid` };
    }
    const pos = cleanVec3(r.pos, -32, 32);
    const size = cleanVec3(r.size, 0.15, 24);
    if (!pos || !size) {
      return { ok: false, code: 'E_RIG_PRIM', message: `primitive[${i}].pos/size out of bounds` };
    }
    const rot = r.rot !== undefined ? cleanVec3(r.rot, -Math.PI * 2, Math.PI * 2) : undefined;
    if (r.rot !== undefined && !rot) {
      return { ok: false, code: 'E_RIG_PRIM', message: `primitive[${i}].rot out of bounds` };
    }
    if (typeof r.color !== 'string' || !HEX_COLOR_RE.test(r.color.trim())) {
      return { ok: false, code: 'E_RIG_PRIM', message: `primitive[${i}].color must be #rrggbb` };
    }
    const shade = r.shade === 'flat' ? 'flat' : 'ramp';
    const outline = r.outline !== false;
    const group = Number.isInteger(r.group) && (r.group as number) >= 1 && (r.group as number) <= 250
      ? (r.group as number)
      : undefined;
    list.push({
      shape: r.shape as RigPrimitiveShape,
      pos,
      size,
      ...(rot ? { rot } : {}),
      color: r.color.trim().toLowerCase(),
      shade,
      outline,
      ...(group !== undefined ? { group } : {}),
    });
  }
  return { ok: true, list };
}
const validatePrimitiveList = validateRigPrimitiveList;

function validatePixelGrid(rows: unknown, w: number, h: number, paletteKeys: Set<string>): string[] | null {
  if (!Array.isArray(rows) || rows.length !== h) return null;
  const out: string[] = [];
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (typeof row !== 'string' || row.length !== w) return null;
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch !== '.' && ch !== ' ' && !paletteKeys.has(ch)) return null;
    }
    out.push(row);
  }
  return out;
}

export function validateRigPixelSprite(
  raw: unknown,
  maxSize: number,
): { ok: true; pixels: RigPixelSpriteSpec } | { ok: false; code: string; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, code: 'E_RIG_PIXELS', message: 'pixels must be an object' };
  }
  const px = raw as Record<string, unknown>;
  const width = Number(px.width), height = Number(px.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > maxSize || height > maxSize) {
    return { ok: false, code: 'E_RIG_PIXELS', message: `pixels width/height must be 1..${maxSize}` };
  }
  const anchorX = Number(px.anchorX ?? width * 0.5);
  const anchorY = Number(px.anchorY ?? height * 0.5);
  if (!Number.isFinite(anchorX) || !Number.isFinite(anchorY) || anchorX < -16 || anchorX > width + 16 || anchorY < -16 || anchorY > height + 16) {
    return { ok: false, code: 'E_RIG_PIXELS', message: 'pixels anchor out of range' };
  }
  if (!px.palette || typeof px.palette !== 'object' || Array.isArray(px.palette)) {
    return { ok: false, code: 'E_RIG_PIXELS', message: 'pixels.palette must be an object' };
  }
  const palEntries = Object.entries(px.palette as Record<string, unknown>);
  if (palEntries.length === 0 || palEntries.length > 32) {
    return { ok: false, code: 'E_RIG_PIXELS', message: 'pixels.palette must have 1..32 colors' };
  }
  const palette: Record<string, string> = {};
  const pKeys = new Set<string>();
  for (const [k, v] of palEntries) {
    if (k.length !== 1 || k === '.' || k === ' ' || typeof v !== 'string' || !HEX_COLOR_RE.test(v.trim())) {
      return { ok: false, code: 'E_RIG_PIXELS', message: `invalid palette color entry: ${k}` };
    }
    palette[k] = v.trim().toLowerCase();
    pKeys.add(k);
  }
  const front = validatePixelGrid(px.front, width, height, pKeys);
  if (!front) return { ok: false, code: 'E_RIG_PIXELS', message: 'invalid pixels.front grid' };
  const side = px.side !== undefined ? validatePixelGrid(px.side, width, height, pKeys) : undefined;
  const back = px.back !== undefined ? validatePixelGrid(px.back, width, height, pKeys) : undefined;
  if ((px.side !== undefined && !side) || (px.back !== undefined && !back)) {
    return { ok: false, code: 'E_RIG_PIXELS', message: 'invalid pixels.side or pixels.back grid' };
  }
  return {
    ok: true,
    pixels: {
      width,
      height,
      anchorX: +anchorX.toFixed(2),
      anchorY: +anchorY.toFixed(2),
      palette,
      front,
      ...(side ? { side } : {}),
      ...(back ? { back } : {}),
    },
  };
}

export function validateRigCosmetic(
  raw: unknown,
): { ok: true; cosmetic: RigCosmeticSpec } | { ok: false; code: string; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasForbidden(raw)) {
    return { ok: false, code: 'E_RIG_COSMETIC', message: 'cosmetic must be a safe JSON object' };
  }
  const r = raw as Record<string, unknown>;
  const id = cleanStr(r.id, 64);
  if (!RIG_ID_RE.test(id)) {
    return { ok: false, code: 'E_RIG_COSMETIC', message: 'invalid cosmetic id' };
  }
  const name = cleanStr(r.name, RIG_LIMITS.maxClipNameLen) || id;
  if (typeof r.socket !== 'string' || !SOCKET_SET.has(r.socket)) {
    return { ok: false, code: 'E_RIG_COSMETIC', message: `invalid cosmetic socket: ${String(r.socket)}` };
  }
  const slot = typeof r.slot === 'string' && SLOT_SET.has(r.slot) ? (r.slot as RigCosmeticSlot) : 'other';
  const offset = r.offset !== undefined ? cleanVec3(r.offset, -16, 16) : undefined;
  const rot = r.rot !== undefined ? cleanVec3(r.rot, -Math.PI * 2, Math.PI * 2) : undefined;
  if ((r.offset !== undefined && !offset) || (r.rot !== undefined && !rot)) {
    return { ok: false, code: 'E_RIG_COSMETIC', message: 'cosmetic offset/rot out of bounds' };
  }
  const scaleRaw = r.scale === undefined ? 1 : Number(r.scale);
  if (!Number.isFinite(scaleRaw) || scaleRaw < 0.25 || scaleRaw > 2.5) {
    return { ok: false, code: 'E_RIG_COSMETIC', message: 'cosmetic scale must be 0.25..2.5' };
  }

  let primitives: RigPrimitiveSpec[] | undefined;
  if (r.primitives !== undefined) {
    const pv = validatePrimitiveList(r.primitives, RIG_LIMITS.maxCosmeticPrimitives);
    if (!pv.ok) return pv;
    primitives = pv.list;
  }

  let pixels: RigPixelSpriteSpec | undefined;
  if (r.pixels !== undefined) {
    const pv = validateRigPixelSprite(r.pixels, RIG_LIMITS.maxCosmeticPixelSize);
    if (!pv.ok) return pv;
    pixels = pv.pixels;
  }

  if (!primitives && !pixels) {
    return { ok: false, code: 'E_RIG_COSMETIC', message: 'cosmetic must define primitives or pixels' };
  }

  return {
    ok: true,
    cosmetic: {
      id,
      name,
      socket: r.socket as RigSocketName,
      slot,
      ...(offset ? { offset } : {}),
      ...(rot ? { rot } : {}),
      ...(scaleRaw !== 1 ? { scale: +scaleRaw.toFixed(3) } : {}),
      ...(primitives ? { primitives } : {}),
      ...(pixels ? { pixels } : {}),
    },
  };
}

export function validateRigClip(
  raw: unknown,
): { ok: true; clip: RigClip } | { ok: false; code: string; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasForbidden(raw)) {
    return { ok: false, code: 'E_RIG_CLIP', message: 'clip must be a safe JSON object' };
  }
  const r = raw as Record<string, unknown>;
  const id = cleanStr(r.id, 64);
  if (!RIG_ID_RE.test(id)) return { ok: false, code: 'E_RIG_CLIP', message: 'invalid clip id' };
  const name = cleanStr(r.name, RIG_LIMITS.maxClipNameLen) || id;
  const durationMs = Math.round(Number(r.durationMs));
  if (!Number.isFinite(durationMs) || durationMs < RIG_LIMITS.minClipDurationMs || durationMs > RIG_LIMITS.maxClipDurationMs) {
    return { ok: false, code: 'E_RIG_CLIP', message: `durationMs must be ${RIG_LIMITS.minClipDurationMs}..${RIG_LIMITS.maxClipDurationMs}` };
  }
  const fpsRaw = r.fps === undefined ? 6 : Math.round(Number(r.fps));
  if (!Number.isFinite(fpsRaw) || fpsRaw < RIG_LIMITS.minClipFps || fpsRaw > RIG_LIMITS.maxClipFps) {
    return { ok: false, code: 'E_RIG_CLIP', message: `fps must be ${RIG_LIMITS.minClipFps}..${RIG_LIMITS.maxClipFps}` };
  }
  const dirsRaw = r.dirs === undefined ? 4 : Number(r.dirs);
  if (dirsRaw !== 1 && dirsRaw !== 4 && dirsRaw !== 8 && dirsRaw !== 16) {
    return { ok: false, code: 'E_RIG_CLIP', message: 'dirs must be 1, 4, 8, or 16' };
  }
  const loop = r.loop !== false;
  const icon = r.icon !== undefined ? cleanStr(r.icon, 16) : undefined;

  if (!Array.isArray(r.keyframes) || r.keyframes.length === 0 || r.keyframes.length > RIG_LIMITS.maxClipKeyframes) {
    return { ok: false, code: 'E_RIG_CLIP', message: `keyframes must have 1..${RIG_LIMITS.maxClipKeyframes} entries` };
  }
  const keyframes: RigKeyframe[] = [];
  for (let i = 0; i < r.keyframes.length; i++) {
    const kf = r.keyframes[i];
    if (!kf || typeof kf !== 'object' || Array.isArray(kf)) {
      return { ok: false, code: 'E_RIG_CLIP', message: `keyframe[${i}] must be an object` };
    }
    const kr = kf as Record<string, unknown>;
    const at = Number(kr.at);
    if (!Number.isFinite(at) || at < 0 || at > 1) {
      return { ok: false, code: 'E_RIG_CLIP', message: `keyframe[${i}].at must be in [0, 1]` };
    }
    const ease = typeof kr.ease === 'string' && EASE_SET.has(kr.ease) ? (kr.ease as RigEaseMode) : undefined;
    let bones: Partial<Record<RigBoneName, RigBonePoseOverride>> | undefined;
    if (kr.bones !== undefined) {
      if (!kr.bones || typeof kr.bones !== 'object' || Array.isArray(kr.bones)) {
        return { ok: false, code: 'E_RIG_CLIP', message: `keyframe[${i}].bones must be an object` };
      }
      bones = {};
      for (const [bName, ov] of Object.entries(kr.bones as Record<string, unknown>)) {
        if (!BONE_SET.has(bName) || !ov || typeof ov !== 'object' || Array.isArray(ov)) {
          return { ok: false, code: 'E_RIG_CLIP', message: `invalid bone override: ${bName}` };
        }
        const or = ov as Record<string, unknown>;
        const pos = or.pos !== undefined ? cleanVec3(or.pos, -16, 16) : undefined;
        const rot = or.rot !== undefined ? cleanVec3(or.rot, -Math.PI * 2, Math.PI * 2) : undefined;
        const scale = or.scale !== undefined ? cleanVec3(or.scale, 0.3, 2.5) : undefined;
        if ((or.pos !== undefined && !pos) || (or.rot !== undefined && !rot) || (or.scale !== undefined && !scale)) {
          return { ok: false, code: 'E_RIG_CLIP', message: `bone ${bName} transform out of range` };
        }
        bones[bName as RigBoneName] = {
          ...(pos ? { pos } : {}),
          ...(rot ? { rot } : {}),
          ...(scale ? { scale } : {}),
        };
      }
    }

    let reach: Partial<Record<'armL' | 'armR', { target: Vec3; stretch?: boolean }>> | undefined;
    if (kr.reach !== undefined) {
      if (!kr.reach || typeof kr.reach !== 'object' || Array.isArray(kr.reach)) {
        return { ok: false, code: 'E_RIG_CLIP', message: `keyframe[${i}].reach must be an object` };
      }
      reach = {};
      for (const side of ['armL', 'armR'] as const) {
        const rr = (kr.reach as Record<string, unknown>)[side];
        if (rr === undefined) continue;
        if (!rr || typeof rr !== 'object' || Array.isArray(rr)) {
          return { ok: false, code: 'E_RIG_CLIP', message: `invalid reach.${side}` };
        }
        const target = cleanVec3((rr as Record<string, unknown>).target, -24, 24);
        if (!target) return { ok: false, code: 'E_RIG_CLIP', message: `reach.${side}.target out of range` };
        reach[side] = { target, ...((rr as Record<string, unknown>).stretch === false ? { stretch: false } : {}) };
      }
    }

    const eyes = typeof kr.eyes === 'string' && EYE_SET.has(kr.eyes) ? (kr.eyes as RigEyeMode) : undefined;
    const water = kr.water === null ? null : kr.water !== undefined ? Number(kr.water) : undefined;
    if (typeof water === 'number' && (!Number.isFinite(water) || water < -20 || water > 32)) {
      return { ok: false, code: 'E_RIG_CLIP', message: `keyframe[${i}].water out of range` };
    }

    let props: RigPropInstance[] | undefined;
    if (kr.props !== undefined) {
      if (!Array.isArray(kr.props) || kr.props.length > RIG_LIMITS.maxClipProps) {
        return { ok: false, code: 'E_RIG_CLIP', message: `keyframe[${i}].props exceeds max ${RIG_LIMITS.maxClipProps}` };
      }
      props = [];
      for (let j = 0; j < kr.props.length; j++) {
        const pObj = kr.props[j] as Record<string, unknown>;
        if (!pObj || typeof pObj !== 'object' || Array.isArray(pObj) || typeof pObj.socket !== 'string' || !SOCKET_SET.has(pObj.socket)) {
          return { ok: false, code: 'E_RIG_CLIP', message: `keyframe[${i}].props[${j}] invalid socket` };
        }
        const pv = validatePrimitiveList(pObj.primitives, RIG_LIMITS.maxCosmeticPrimitives);
        if (!pv.ok) return pv;
        const offset = pObj.offset !== undefined ? cleanVec3(pObj.offset, -16, 16) : undefined;
        const rot = pObj.rot !== undefined ? cleanVec3(pObj.rot, -Math.PI * 2, Math.PI * 2) : undefined;
        if ((pObj.offset !== undefined && !offset) || (pObj.rot !== undefined && !rot)) {
          return { ok: false, code: 'E_RIG_CLIP', message: `keyframe[${i}].props[${j}] offset/rot out of range` };
        }
        const scale = pObj.scale === undefined ? 1 : Number(pObj.scale);
        if (!Number.isFinite(scale) || scale < 0.25 || scale > 2.5) {
          return { ok: false, code: 'E_RIG_CLIP', message: `keyframe[${i}].props[${j}].scale out of range` };
        }
        props.push({
          socket: pObj.socket as RigSocketName,
          ...(offset ? { offset } : {}),
          ...(rot ? { rot } : {}),
          ...(scale !== 1 ? { scale: +scale.toFixed(3) } : {}),
          primitives: pv.list,
        });
      }
    }

    keyframes.push({
      at: +at.toFixed(4),
      ...(ease ? { ease } : {}),
      ...(bones ? { bones } : {}),
      ...(reach ? { reach } : {}),
      ...(eyes ? { eyes } : {}),
      ...(water !== undefined ? { water } : {}),
      ...(props ? { props } : {}),
    });
  }

  keyframes.sort((a, b) => a.at - b.at);
  return {
    ok: true,
    clip: {
      id,
      name,
      durationMs,
      fps: fpsRaw,
      dirs: dirsRaw,
      loop,
      ...(icon ? { icon } : {}),
      keyframes,
    },
  };
}

// ---- Keyframe Interpolation Engine ----

function applyEase(u: number, ease: RigEaseMode): number {
  const c = Math.max(0, Math.min(1, u));
  if (ease === 'step') return 0;
  if (ease === 'easeOut') return 1 - (1 - c) * (1 - c);
  if (ease === 'easeInOut') return c < 0.5 ? 2 * c * c : 1 - 2 * (1 - c) * (1 - c);
  return c;
}

function lerpVec3(a: Vec3, b: Vec3, t: number): MutVec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Evaluate a declarative `RigClip` at normalized time `tNorm ∈ [0, 1]` and direction `dir16`. */
export function evaluateRigClip(
  bodyOrKey: RigBodyKey | RigBodySpec,
  clip: RigClip,
  tNorm: number,
  dir16 = 0,
): RigPoseState {
  const yaw = clip.dirs === 1 ? 0 : ((dir16 & 15) / 16) * Math.PI * 2;
  const state = createRigState(bodyOrKey, yaw);
  const kfs = clip.keyframes;
  if (!kfs.length) return state;

  const t = clip.loop ? (((tNorm % 1) + 1) % 1) : Math.max(0, Math.min(1, tNorm));
  let k0 = kfs[0];
  let k1 = kfs[kfs.length - 1];
  let span = 0;

  if (kfs.length === 1) {
    k0 = k1 = kfs[0];
  } else if (t < kfs[0].at) {
    if (clip.loop && (kfs[0].at > 0 || kfs[kfs.length - 1].at < 1)) {
      k0 = kfs[kfs.length - 1];
      k1 = kfs[0];
      const total = (1 - k0.at) + k1.at;
      span = total > 1e-6 ? ((1 - k0.at) + t) / total : 0;
    } else {
      k0 = k1 = kfs[0];
    }
  } else if (t >= kfs[kfs.length - 1].at) {
    if (clip.loop && (kfs[0].at > 0 || kfs[kfs.length - 1].at < 1)) {
      k0 = kfs[kfs.length - 1];
      k1 = kfs[0];
      const total = (1 - k0.at) + k1.at;
      span = total > 1e-6 ? (t - k0.at) / total : 0;
    } else {
      k0 = k1 = kfs[kfs.length - 1];
    }
  } else {
    for (let i = 0; i < kfs.length - 1; i++) {
      if (t >= kfs[i].at && t <= kfs[i + 1].at) {
        k0 = kfs[i];
        k1 = kfs[i + 1];
        const d = k1.at - k0.at;
        span = d > 1e-6 ? (t - k0.at) / d : 0;
        break;
      }
    }
  }

  const u = applyEase(span, k0.ease ?? 'easeInOut');

  // Interpolate additive bone transforms
  for (let i = 0; i < RIG_BONE_NAMES.length; i++) {
    const bName = RIG_BONE_NAMES[i];
    const o0 = k0.bones?.[bName];
    const o1 = k1.bones?.[bName];
    if (!o0 && !o1) continue;
    const bone = state.bones[bName];
    if (o0?.pos || o1?.pos) {
      const dp = lerpVec3(o0?.pos ?? [0, 0, 0], o1?.pos ?? [0, 0, 0], u);
      bone.pos[0] += dp[0];
      bone.pos[1] += dp[1];
      bone.pos[2] += dp[2];
    }
    if (o0?.rot || o1?.rot) {
      const dr = lerpVec3(o0?.rot ?? [0, 0, 0], o1?.rot ?? [0, 0, 0], u);
      bone.quat = quatMul(bone.quat, quatFromEuler(dr[0], dr[1], dr[2], 'XYZ'));
    }
    if (o0?.scale || o1?.scale) {
      const ds = lerpVec3(o0?.scale ?? [1, 1, 1], o1?.scale ?? [1, 1, 1], u);
      bone.scale[0] *= ds[0];
      bone.scale[1] *= ds[1];
      bone.scale[2] *= ds[2];
    }
  }

  // Interpolate arm reach targets
  const B = state.body;
  for (const side of ['armL', 'armR'] as const) {
    const r0 = k0.reach?.[side];
    const r1 = k1.reach?.[side];
    if (!r0 && !r1) continue;
    const s = side === 'armL' ? 1 : -1;
    const restPaw: Vec3 = [s * B.arm.paw[0], B.arm.paw[1], B.arm.paw[2]];
    const tgt = lerpVec3(r0?.target ?? restPaw, r1?.target ?? restPaw, u);
    const stretch = (r0?.stretch ?? r1?.stretch) !== false;
    reachArm(state, side, tgt, stretch);
  }

  state.eyeMode = (u >= 0.5 && k1.eyes ? k1.eyes : k0.eyes) ?? 'open';
  const w = u >= 0.5 && k1.water !== undefined ? k1.water : k0.water;
  if (typeof w === 'number') {
    state.water = w;
    state.shadow = false;
  }
  state.props = (u >= 0.5 && k1.props ? k1.props : k0.props) ?? [];

  updateRigMatrices(state);
  return state;
}

/** Compute the discrete frame count for compiling a `RigClip` into a sprite strip. */
export function rigClipFrameCount(clip: RigClip): number {
  return Math.max(2, Math.min(24, Math.round((clip.durationMs / 1000) * clip.fps)));
}
