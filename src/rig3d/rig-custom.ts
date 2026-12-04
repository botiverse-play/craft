// Declarative Mod & Data Pack Custom Playable Characters (`RigCustomBodySpec`) and Procedural Decor Props (`RigDecorPropSpec`).
// Pure zero-DOM TypeScript shared by Layer 1 Data Packs, Layer 2 Sandboxed Mods, RigHost, and Node verification.
import {
  RIG_BODIES,
  RIG_BODY_ATTACH_BONES,
  RIG_BODY_EYE_STYLES,
  RIG_BODY_KEYS,
  RIG_BODY_TAIL_STYLES,
  RIG_LIMITS,
  type RigBodyAttachBone,
  type RigBodyAttachment,
  type RigBodyCustomColors,
  type RigBodyEyeStyle,
  type RigBodyKey,
  type RigBodySpec,
  type RigBodyTailStyle,
  type Vec3,
} from './rig-core.ts';
import {
  RIG_HEX_COLOR_RE,
  RIG_ID_RE,
  cleanRigText,
  cleanRigVec3,
  hasRigForbiddenKey,
  validateRigPixelSprite,
  validateRigPrimitiveList,
  type RigPixelSpriteSpec,
  type RigPrimitiveSpec,
} from './rig-assets.ts';

export const RIG_DECOR_GROUPS = ['office', 'pet', 'nature', 'decor', 'game'] as const;
export type RigDecorGroup = (typeof RIG_DECOR_GROUPS)[number];

export const RIG_BODY_CATEGORIES = ['animal', 'character'] as const;
export type RigBodyCategory = (typeof RIG_BODY_CATEGORIES)[number];

export interface RigCustomBodyDefaultColors {
  readonly fur?: string;
  readonly belly?: string;
  readonly scarf?: string | null;
}

/** Declarative playable character contributed by a Data Pack or Mod (works like built-in otters & cats). */
export interface RigCustomBodySpec {
  readonly id: string; // e.g. 'pack:island-friends:shiba' or 'mod:cafe:barista'
  readonly name: string;
  readonly base: RigBodyKey;
  readonly category: RigBodyCategory;
  readonly head?: { readonly c?: Vec3; readonly r?: Vec3; readonly sq?: number };
  readonly torso?: { readonly c?: Vec3; readonly r?: Vec3; readonly sq?: number };
  readonly belly?: { readonly c?: Vec3; readonly r?: Vec3 };
  readonly muzzle?: { readonly c?: Vec3; readonly r?: Vec3 };
  readonly mask?: { readonly c: Vec3; readonly r: Vec3 } | null;
  readonly nose?: Vec3 | null;
  readonly ear?: { readonly p?: Vec3; readonly r?: Vec3; readonly cone?: boolean; readonly tilt?: number; readonly hidden?: boolean };
  readonly eye?: { readonly x?: number; readonly y?: number; readonly r?: Vec3; readonly style?: RigBodyEyeStyle };
  readonly blush?: { readonly x?: number; readonly y?: number; readonly hidden?: boolean };
  readonly tail?: { readonly hidden?: boolean; readonly style?: RigBodyTailStyle };
  readonly colors?: RigBodyCustomColors;
  readonly defaultColors?: RigCustomBodyDefaultColors;
  readonly extras?: readonly RigBodyAttachment[];
}

/** Declarative placeable/world decor prop contributed by a Data Pack or Mod (zero PNG upload required). */
export interface RigDecorPropSpec {
  readonly id: string; // e.g. 'p:island-friends:stone-lantern' or 'mod:cafe:sign'
  readonly name: string;
  readonly group: RigDecorGroup;
  readonly tilesW: number;
  readonly tilesD: number;
  readonly frameW: number;
  readonly frameH: number;
  readonly dirs: 1 | 4;
  readonly baseY: number;
  readonly solidMask: number;
  readonly underlay?: boolean;
  readonly scale?: number;
  readonly offset?: Vec3;
  readonly primitives?: readonly RigPrimitiveSpec[];
  readonly pixels?: RigPixelSpriteSpec;
  readonly light?: { readonly tone: 'warm' | 'cream' | 'aqua' | 'arcadeCyan' | 'arcadePink' | 'beacon' | 'ktv'; readonly r: number; readonly flicker?: boolean };
  readonly place?: { readonly x: number; readonly y: number; readonly dir?: number };
}

const BODY_KEY_SET = new Set<string>(RIG_BODY_KEYS);
const EYE_STYLE_SET = new Set<string>(RIG_BODY_EYE_STYLES);
const TAIL_STYLE_SET = new Set<string>(RIG_BODY_TAIL_STYLES);
const ATTACH_BONE_SET = new Set<string>(RIG_BODY_ATTACH_BONES);
const DECOR_GROUP_SET = new Set<string>(RIG_DECOR_GROUPS);
const LIGHT_TONES = new Set<string>(['warm', 'cream', 'aqua', 'arcadeCyan', 'arcadePink', 'beacon', 'ktv']);

const COLOR_KEYS: ReadonlyArray<keyof RigBodyCustomColors> = [
  'head', 'torso', 'belly', 'muzzle', 'mask', 'nose', 'blush',
  'ear', 'earIn', 'eye', 'tail', 'tailTip', 'feet', 'arm',
];

function cleanHex(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return RIG_HEX_COLOR_RE.test(s) ? s.toLowerCase() : null;
}

function cleanNum(v: unknown, min: number, max: number): number | null {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return +n.toFixed(4);
}

/** Strictly validate a Data Pack or Mod playable character spec (`RigCustomBodySpec`). */
export function validateRigCustomBody(
  raw: unknown,
): { ok: true; body: RigCustomBodySpec } | { ok: false; code: string; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasRigForbiddenKey(raw)) {
    return { ok: false, code: 'E_RIG_BODY', message: 'body must be a safe JSON object' };
  }
  const r = raw as Record<string, unknown>;
  const id = cleanRigText(r.id, 64);
  if (!RIG_ID_RE.test(id)) {
    return { ok: false, code: 'E_RIG_BODY', message: 'invalid custom body id' };
  }
  const name = cleanRigText(r.name, RIG_LIMITS.maxClipNameLen) || id;
  const baseRaw = r.base === undefined ? 'K' : String(r.base);
  if (!BODY_KEY_SET.has(baseRaw)) {
    return { ok: false, code: 'E_RIG_BODY', message: `invalid base body key: ${baseRaw}` };
  }
  const base = baseRaw as RigBodyKey;
  const category: RigBodyCategory = r.category === 'character' ? 'character' : 'animal';

  let head: RigCustomBodySpec['head'];
  if (r.head !== undefined) {
    if (!r.head || typeof r.head !== 'object' || Array.isArray(r.head)) return { ok: false, code: 'E_RIG_BODY', message: 'head must be an object' };
    const hr = r.head as Record<string, unknown>;
    const c = hr.c !== undefined ? cleanRigVec3(hr.c, -12, 16) : undefined;
    const rad = hr.r !== undefined ? cleanRigVec3(hr.r, 3, 14) : undefined;
    const sq = hr.sq !== undefined ? cleanNum(hr.sq, 2, 4.5) : undefined;
    if ((hr.c !== undefined && !c) || (hr.r !== undefined && !rad) || (hr.sq !== undefined && sq === null)) {
      return { ok: false, code: 'E_RIG_BODY', message: 'head bounds out of range' };
    }
    head = { ...(c ? { c } : {}), ...(rad ? { r: rad } : {}), ...(sq != null ? { sq } : {}) };
  }

  let torso: RigCustomBodySpec['torso'];
  if (r.torso !== undefined) {
    if (!r.torso || typeof r.torso !== 'object' || Array.isArray(r.torso)) return { ok: false, code: 'E_RIG_BODY', message: 'torso must be an object' };
    const tr = r.torso as Record<string, unknown>;
    const c = tr.c !== undefined ? cleanRigVec3(tr.c, -12, 16) : undefined;
    const rad = tr.r !== undefined ? cleanRigVec3(tr.r, 3, 13) : undefined;
    const sq = tr.sq !== undefined ? cleanNum(tr.sq, 2, 4.5) : undefined;
    if ((tr.c !== undefined && !c) || (tr.r !== undefined && !rad) || (tr.sq !== undefined && sq === null)) {
      return { ok: false, code: 'E_RIG_BODY', message: 'torso bounds out of range' };
    }
    torso = { ...(c ? { c } : {}), ...(rad ? { r: rad } : {}), ...(sq != null ? { sq } : {}) };
  }

  let belly: RigCustomBodySpec['belly'];
  if (r.belly !== undefined) {
    if (!r.belly || typeof r.belly !== 'object' || Array.isArray(r.belly)) return { ok: false, code: 'E_RIG_BODY', message: 'belly must be an object' };
    const br = r.belly as Record<string, unknown>;
    const c = br.c !== undefined ? cleanRigVec3(br.c, -12, 16) : undefined;
    const rad = br.r !== undefined ? cleanRigVec3(br.r, 1.5, 11) : undefined;
    if ((br.c !== undefined && !c) || (br.r !== undefined && !rad)) {
      return { ok: false, code: 'E_RIG_BODY', message: 'belly bounds out of range' };
    }
    belly = { ...(c ? { c } : {}), ...(rad ? { r: rad } : {}) };
  }

  let muzzle: RigCustomBodySpec['muzzle'];
  if (r.muzzle !== undefined) {
    if (!r.muzzle || typeof r.muzzle !== 'object' || Array.isArray(r.muzzle)) return { ok: false, code: 'E_RIG_BODY', message: 'muzzle must be an object' };
    const mr = r.muzzle as Record<string, unknown>;
    const c = mr.c !== undefined ? cleanRigVec3(mr.c, -12, 14) : undefined;
    const rad = mr.r !== undefined ? cleanRigVec3(mr.r, 0.5, 9) : undefined;
    if ((mr.c !== undefined && !c) || (mr.r !== undefined && !rad)) {
      return { ok: false, code: 'E_RIG_BODY', message: 'muzzle bounds out of range' };
    }
    muzzle = { ...(c ? { c } : {}), ...(rad ? { r: rad } : {}) };
  }

  let mask: RigCustomBodySpec['mask'];
  if (r.mask === null) {
    mask = null;
  } else if (r.mask !== undefined) {
    if (!r.mask || typeof r.mask !== 'object' || Array.isArray(r.mask)) return { ok: false, code: 'E_RIG_BODY', message: 'mask must be an object or null' };
    const mr = r.mask as Record<string, unknown>;
    const c = cleanRigVec3(mr.c, -12, 14);
    const rad = cleanRigVec3(mr.r, 1, 13);
    if (!c || !rad) return { ok: false, code: 'E_RIG_BODY', message: 'mask bounds out of range' };
    mask = { c, r: rad };
  }

  let nose: RigCustomBodySpec['nose'];
  if (r.nose === null) {
    nose = null;
  } else if (r.nose !== undefined) {
    const n = cleanRigVec3(r.nose, -12, 14);
    if (!n) return { ok: false, code: 'E_RIG_BODY', message: 'nose out of range' };
    nose = n;
  }

  let ear: RigCustomBodySpec['ear'];
  if (r.ear !== undefined) {
    if (!r.ear || typeof r.ear !== 'object' || Array.isArray(r.ear)) return { ok: false, code: 'E_RIG_BODY', message: 'ear must be an object' };
    const er = r.ear as Record<string, unknown>;
    const p = er.p !== undefined ? cleanRigVec3(er.p, -14, 16) : undefined;
    const rad = er.r !== undefined ? cleanRigVec3(er.r, 0.5, 10) : undefined;
    const tilt = er.tilt !== undefined ? cleanNum(er.tilt, -1.6, 1.6) : undefined;
    if ((er.p !== undefined && !p) || (er.r !== undefined && !rad) || (er.tilt !== undefined && tilt === null)) {
      return { ok: false, code: 'E_RIG_BODY', message: 'ear bounds out of range' };
    }
    ear = {
      ...(p ? { p } : {}),
      ...(rad ? { r: rad } : {}),
      ...(typeof er.cone === 'boolean' ? { cone: er.cone } : {}),
      ...(tilt != null ? { tilt } : {}),
      ...(er.hidden === true ? { hidden: true } : {}),
    };
  }

  let eye: RigCustomBodySpec['eye'];
  if (r.eye !== undefined) {
    if (!r.eye || typeof r.eye !== 'object' || Array.isArray(r.eye)) return { ok: false, code: 'E_RIG_BODY', message: 'eye must be an object' };
    const er = r.eye as Record<string, unknown>;
    const x = er.x !== undefined ? cleanNum(er.x, 1, 9) : undefined;
    const y = er.y !== undefined ? cleanNum(er.y, -4, 6) : undefined;
    const rad = er.r !== undefined ? cleanRigVec3(er.r, 0.4, 4.5) : undefined;
    if ((er.x !== undefined && x === null) || (er.y !== undefined && y === null) || (er.r !== undefined && !rad)) {
      return { ok: false, code: 'E_RIG_BODY', message: 'eye bounds out of range' };
    }
    let style: RigBodyEyeStyle | undefined;
    if (er.style !== undefined) {
      if (typeof er.style !== 'string' || !EYE_STYLE_SET.has(er.style)) {
        return { ok: false, code: 'E_RIG_BODY', message: `invalid eye.style: ${String(er.style)}` };
      }
      style = er.style as RigBodyEyeStyle;
    }
    eye = {
      ...(x != null ? { x } : {}),
      ...(y != null ? { y } : {}),
      ...(rad ? { r: rad } : {}),
      ...(style ? { style } : {}),
    };
  }

  let blush: RigCustomBodySpec['blush'];
  if (r.blush !== undefined) {
    if (!r.blush || typeof r.blush !== 'object' || Array.isArray(r.blush)) return { ok: false, code: 'E_RIG_BODY', message: 'blush must be an object' };
    const br = r.blush as Record<string, unknown>;
    const x = br.x !== undefined ? cleanNum(br.x, 1, 10) : undefined;
    const y = br.y !== undefined ? cleanNum(br.y, -6, 4) : undefined;
    if ((br.x !== undefined && x === null) || (br.y !== undefined && y === null)) {
      return { ok: false, code: 'E_RIG_BODY', message: 'blush bounds out of range' };
    }
    blush = {
      ...(x != null ? { x } : {}),
      ...(y != null ? { y } : {}),
      ...(br.hidden === true ? { hidden: true } : {}),
    };
  }

  let tail: RigCustomBodySpec['tail'];
  if (r.tail !== undefined) {
    if (!r.tail || typeof r.tail !== 'object' || Array.isArray(r.tail)) return { ok: false, code: 'E_RIG_BODY', message: 'tail must be an object' };
    const tr = r.tail as Record<string, unknown>;
    let style: RigBodyTailStyle | undefined;
    if (tr.style !== undefined) {
      if (typeof tr.style !== 'string' || !TAIL_STYLE_SET.has(tr.style)) {
        return { ok: false, code: 'E_RIG_BODY', message: `invalid tail.style: ${String(tr.style)}` };
      }
      style = tr.style as RigBodyTailStyle;
    }
    tail = {
      ...(tr.hidden === true ? { hidden: true } : {}),
      ...(style ? { style } : {}),
    };
  }

  let colors: RigBodyCustomColors | undefined;
  if (r.colors !== undefined) {
    if (!r.colors || typeof r.colors !== 'object' || Array.isArray(r.colors)) return { ok: false, code: 'E_RIG_BODY', message: 'colors must be an object' };
    const cr = r.colors as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const k of COLOR_KEYS) {
      if (cr[k] === undefined) continue;
      const hx = cleanHex(cr[k]);
      if (!hx) return { ok: false, code: 'E_RIG_BODY', message: `colors.${k} must be #rrggbb` };
      out[k] = hx;
    }
    if (Object.keys(out).length) colors = out as RigBodyCustomColors;
  }

  let defaultColors: RigCustomBodyDefaultColors | undefined;
  if (r.defaultColors !== undefined) {
    if (!r.defaultColors || typeof r.defaultColors !== 'object' || Array.isArray(r.defaultColors)) {
      return { ok: false, code: 'E_RIG_BODY', message: 'defaultColors must be an object' };
    }
    const dc = r.defaultColors as Record<string, unknown>;
    const fur = dc.fur !== undefined ? cleanHex(dc.fur) : undefined;
    const bellyC = dc.belly !== undefined ? cleanHex(dc.belly) : undefined;
    let scarf: string | null | undefined;
    if (dc.scarf === null) scarf = null;
    else if (dc.scarf !== undefined) {
      const sh = cleanHex(dc.scarf);
      if (!sh) return { ok: false, code: 'E_RIG_BODY', message: 'defaultColors.scarf must be #rrggbb or null' };
      scarf = sh;
    }
    if ((dc.fur !== undefined && !fur) || (dc.belly !== undefined && !bellyC)) {
      return { ok: false, code: 'E_RIG_BODY', message: 'defaultColors hex invalid' };
    }
    defaultColors = {
      ...(fur ? { fur } : {}),
      ...(bellyC ? { belly: bellyC } : {}),
      ...(scarf !== undefined ? { scarf } : {}),
    };
  }

  let extras: RigBodyAttachment[] | undefined;
  if (r.extras !== undefined) {
    if (!Array.isArray(r.extras) || r.extras.length > RIG_LIMITS.maxCustomBodyExtras) {
      return { ok: false, code: 'E_RIG_BODY', message: `extras must have at most ${RIG_LIMITS.maxCustomBodyExtras} entries` };
    }
    let totalPrims = 0;
    extras = [];
    for (let i = 0; i < r.extras.length; i++) {
      const item = r.extras[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return { ok: false, code: 'E_RIG_BODY', message: `extras[${i}] must be an object` };
      }
      const ir = item as Record<string, unknown>;
      if (typeof ir.bone !== 'string' || !ATTACH_BONE_SET.has(ir.bone)) {
        return { ok: false, code: 'E_RIG_BODY', message: `extras[${i}].bone invalid` };
      }
      const pv = validateRigPrimitiveList(ir.primitives, RIG_LIMITS.maxCustomBodyPrimitives);
      if (!pv.ok) return pv;
      totalPrims += pv.list.length;
      if (totalPrims > RIG_LIMITS.maxCustomBodyPrimitives) {
        return { ok: false, code: 'E_RIG_BODY', message: `total extra primitives exceeds ${RIG_LIMITS.maxCustomBodyPrimitives}` };
      }
      extras.push({ bone: ir.bone as RigBodyAttachBone, primitives: pv.list });
    }
  }

  return {
    ok: true,
    body: {
      id,
      name,
      base,
      category,
      ...(head ? { head } : {}),
      ...(torso ? { torso } : {}),
      ...(belly ? { belly } : {}),
      ...(muzzle ? { muzzle } : {}),
      ...(mask !== undefined ? { mask } : {}),
      ...(nose !== undefined ? { nose } : {}),
      ...(ear ? { ear } : {}),
      ...(eye ? { eye } : {}),
      ...(blush ? { blush } : {}),
      ...(tail ? { tail } : {}),
      ...(colors ? { colors } : {}),
      ...(defaultColors ? { defaultColors } : {}),
      ...(extras?.length ? { extras } : {}),
    },
  };
}

// Material IDs matching `rig-bodies.ts` (1 fur, 2 cream)
const M_FUR = 1;
const M_CREAM = 2;

function buildTailPreset(style: RigBodyTailStyle, baseTail: RigBodySpec['tail']): RigBodySpec['tail'] {
  if (style === 'otter') {
    return {
      base: [1.8, 3.0, -5.0],
      yaw: 1.05,
      pitch: 0.1,
      segs: [
        [2.5, 1.7, 3.0, M_FUR],
        [3.0, 1.1, 3.0, M_FUR],
        [2.6, 0.9, 2.2, M_FUR],
      ],
    };
  }
  if (style === 'cat') {
    return {
      base: [-1.8, 4.3, -5.2],
      yaw: 1.25,
      pitch: 0.45,
      tube: [
        [1.65, 3.0, M_FUR],
        [1.6, 2.4, M_FUR, 0.12, -0.1],
        [1.55, 2.2, M_FUR, 0.25, -0.1],
      ],
    };
  }
  if (style === 'fluffy') {
    return {
      base: [0.0, 4.0, -5.8],
      yaw: 0.55,
      pitch: 0.42,
      segs: [
        [3.0, 2.8, 3.3, M_FUR],
        [3.6, 3.4, 3.6, M_FUR, 0.22],
        [2.8, 2.7, 3.0, M_CREAM, 0.18],
      ],
    };
  }
  if (style === 'curled') {
    return {
      base: [0.0, 4.6, -5.4],
      yaw: 0.25,
      pitch: 0.95,
      segs: [
        [2.4, 2.3, 2.6, M_FUR],
        [2.5, 2.4, 2.6, M_FUR, 0.72],
        [2.1, 2.0, 2.2, M_CREAM, 0.85],
      ],
    };
  }
  if (style === 'stub') {
    return {
      base: [0.0, 3.8, -5.8],
      yaw: 0.0,
      pitch: 0.15,
      segs: [
        [2.1, 1.8, 2.0, M_FUR],
      ],
    };
  }
  return baseTail;
}

/** Compile a validated `RigCustomBodySpec` into a full `RigBodySpec` runnable by `createRigState` / `renderRigPose`. */
export function compileCustomBodySpec(spec: RigCustomBodySpec): RigBodySpec {
  const src = RIG_BODIES[spec.base] ?? RIG_BODIES.K;
  // Strip built-in cat/mascot material locks so fur/belly/scarf recoloring works cleanly on custom characters.
  const { mats: _m, locks: _l, oneGroup: _og, cowlick: _cw, tufts: _tf, mask: _mk, ...cleanSrc } = src;
  const tailBase = spec.tail?.style ? buildTailPreset(spec.tail.style, src.tail) : src.tail;
  const nextMask = spec.mask === null ? undefined : (spec.mask ?? src.mask);
  return {
    ...cleanSrc,
    customId: spec.id,
    customName: spec.name,
    head: {
      c: spec.head?.c ?? src.head.c,
      r: spec.head?.r ?? src.head.r,
      ...(spec.head?.sq !== undefined ? { sq: spec.head.sq } : src.head.sq !== undefined ? { sq: src.head.sq } : {}),
    },
    torso: {
      c: spec.torso?.c ?? src.torso.c,
      r: spec.torso?.r ?? src.torso.r,
      ...(spec.torso?.sq !== undefined ? { sq: spec.torso.sq } : src.torso.sq !== undefined ? { sq: src.torso.sq } : {}),
    },
    belly: {
      c: spec.belly?.c ?? src.belly.c,
      r: spec.belly?.r ?? src.belly.r,
    },
    muzzle: {
      c: spec.muzzle?.c ?? src.muzzle.c,
      r: spec.muzzle?.r ?? src.muzzle.r,
    },
    ...(nextMask ? { mask: nextMask } : {}),
    nose: spec.nose === null ? src.nose : (spec.nose ?? src.nose),
    noNose: spec.nose === null ? true : false,
    ear: {
      p: spec.ear?.p ?? src.ear.p,
      r: spec.ear?.r ?? src.ear.r,
      ...(spec.ear?.cone !== undefined ? { cone: spec.ear.cone } : src.ear.cone !== undefined ? { cone: src.ear.cone } : {}),
      ...(spec.ear?.tilt !== undefined ? { tilt: spec.ear.tilt } : src.ear.tilt !== undefined ? { tilt: src.ear.tilt } : {}),
      ...(spec.ear?.hidden ? { hidden: true } : {}),
    },
    eye: {
      ...src.eye,
      x: spec.eye?.x ?? src.eye.x,
      y: spec.eye?.y ?? src.eye.y,
      r: spec.eye?.r ?? src.eye.r,
    },
    blush: {
      x: spec.blush?.x ?? src.blush.x,
      y: spec.blush?.y ?? src.blush.y,
    },
    noBlush: spec.blush?.hidden === true ? true : false,
    tail: {
      ...tailBase,
      ...(spec.tail?.hidden ? { hidden: true } : {}),
    },
    ...(spec.colors ? { customColors: spec.colors } : {}),
    ...(spec.eye?.style ? { customEyeStyle: spec.eye.style } : {}),
    ...(spec.extras?.length ? { customExtras: spec.extras } : {}),
  };
}

/** Strictly validate a declarative procedural decor prop (`RigDecorPropSpec`) for Data Packs or Sandboxed Mods. */
export function validateRigDecorProp(
  raw: unknown,
): { ok: true; prop: RigDecorPropSpec } | { ok: false; code: string; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasRigForbiddenKey(raw)) {
    return { ok: false, code: 'E_RIG_DECOR', message: 'decor prop must be a safe JSON object' };
  }
  const r = raw as Record<string, unknown>;
  const id = cleanRigText(r.id, 64);
  if (!RIG_ID_RE.test(id)) {
    return { ok: false, code: 'E_RIG_DECOR', message: 'invalid decor prop id' };
  }
  const name = cleanRigText(r.name, 32) || id;
  const group: RigDecorGroup = typeof r.group === 'string' && DECOR_GROUP_SET.has(r.group)
    ? (r.group as RigDecorGroup)
    : 'decor';
  const tilesW = Math.max(1, Math.min(4, Math.round(Number(r.tilesW ?? 1)) || 1));
  const tilesD = Math.max(1, Math.min(4, Math.round(Number(r.tilesD ?? 1)) || 1));
  const defW = Math.min(96, Math.max(16, tilesW * 16));
  const defH = Math.min(96, Math.max(24, tilesD * 16 + 8));
  const frameW = Math.max(16, Math.min(96, Math.round(Number(r.frameW ?? defW)) || defW));
  const frameH = Math.max(16, Math.min(96, Math.round(Number(r.frameH ?? defH)) || defH));
  const dirs: 1 | 4 = r.dirs === 4 ? 4 : 1;
  const baseY = Math.max(0, Math.min(frameH, Math.round(Number(r.baseY ?? frameH))));
  const underlay = r.underlay === true;
  const fullMask = ((1 << (tilesW * tilesD)) - 1) & 0xffff;
  const solidMask = underlay ? 0 : (r.solidMask !== undefined ? (Number(r.solidMask) | 0) & 0xffff : fullMask);

  const scaleRaw = r.scale === undefined ? 1 : Number(r.scale);
  if (!Number.isFinite(scaleRaw) || scaleRaw < 0.35 || scaleRaw > 2.5) {
    return { ok: false, code: 'E_RIG_DECOR', message: 'decor scale must be 0.35..2.5' };
  }
  const offset = r.offset !== undefined ? cleanRigVec3(r.offset, -24, 24) : undefined;
  if (r.offset !== undefined && !offset) {
    return { ok: false, code: 'E_RIG_DECOR', message: 'decor offset out of range' };
  }

  let primitives: RigPrimitiveSpec[] | undefined;
  if (r.primitives !== undefined) {
    const pv = validateRigPrimitiveList(r.primitives, RIG_LIMITS.maxDecorPrimitives);
    if (!pv.ok) return pv;
    primitives = pv.list;
  }

  let pixels: RigPixelSpriteSpec | undefined;
  if (r.pixels !== undefined) {
    const pv = validateRigPixelSprite(r.pixels, RIG_LIMITS.maxDecorPixelSize);
    if (!pv.ok) return pv;
    pixels = pv.pixels;
  }

  if (!primitives && !pixels) {
    return { ok: false, code: 'E_RIG_DECOR', message: 'decor prop must define primitives or pixels' };
  }

  let light: RigDecorPropSpec['light'];
  if (r.light !== undefined) {
    if (!r.light || typeof r.light !== 'object' || Array.isArray(r.light)) {
      return { ok: false, code: 'E_RIG_DECOR', message: 'decor light must be an object' };
    }
    const lr = r.light as Record<string, unknown>;
    const rad = cleanNum(lr.r ?? 2.2, 0.8, 6);
    if (typeof lr.tone !== 'string' || !LIGHT_TONES.has(lr.tone) || rad === null) {
      return { ok: false, code: 'E_RIG_DECOR', message: 'decor light tone/r invalid' };
    }
    light = {
      tone: lr.tone as NonNullable<RigDecorPropSpec['light']>['tone'],
      r: +rad.toFixed(2),
      ...(lr.flicker === true ? { flicker: true } : {}),
    };
  }

  let place: RigDecorPropSpec['place'];
  if (r.place !== undefined) {
    if (!r.place || typeof r.place !== 'object' || Array.isArray(r.place)) {
      return { ok: false, code: 'E_RIG_DECOR', message: 'decor place must be an object' };
    }
    const pr = r.place as Record<string, unknown>;
    const x = cleanNum(pr.x, -256, 512);
    const y = cleanNum(pr.y, -256, 512);
    const dir = pr.dir !== undefined ? (((Math.round(Number(pr.dir)) % 4) + 4) % 4) : 0;
    if (x === null || y === null) return { ok: false, code: 'E_RIG_DECOR', message: 'decor place x/y out of range' };
    place = { x: +x.toFixed(2), y: +y.toFixed(2), ...(dir ? { dir } : {}) };
  }

  return {
    ok: true,
    prop: {
      id,
      name,
      group,
      tilesW,
      tilesD,
      frameW,
      frameH,
      dirs,
      baseY,
      solidMask,
      ...(underlay ? { underlay: true } : {}),
      ...(scaleRaw !== 1 ? { scale: +scaleRaw.toFixed(3) } : {}),
      ...(offset ? { offset } : {}),
      ...(primitives ? { primitives } : {}),
      ...(pixels ? { pixels } : {}),
      ...(light ? { light } : {}),
      ...(place ? { place } : {}),
    },
  };
}
