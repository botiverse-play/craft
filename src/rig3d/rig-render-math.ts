// Material constants, color ramp derivation, per-body eye stamps, analytical local-space raycasting,
// and surface fur-marking evaluators for `engine/rig-render.ts` (`engine/rig-render-math.ts`).
// Pure zero-DOM leaf module with zero circular dependencies.
import type { Mat4, RigBodyKey } from './rig-core.ts';

export type Rgb = readonly [number, number, number];
export type Ramp4 = readonly [Rgb, Rgb, Rgb, Rgb]; // [light, base, shade, outline]

export interface RigLookColors {
  readonly fur: { readonly fur: Rgb; readonly shade: Rgb };
  readonly belly: Rgb;
  readonly scarf?: Rgb | null;
}

export interface MaterialDef {
  readonly ramp?: Ramp4;
  readonly fixed?: Rgb;
  readonly line?: Rgb;
  readonly shift?: number;
  readonly w: number;
  readonly ol: boolean;
}

export interface RenderPrim {
  readonly shape: 'ellipsoid' | 'super' | 'box' | 'cone' | 'capsule' | 'cylinder' | 'torus';
  readonly sq?: number;
  readonly capLen?: number; // capsule cylinder half-length in radius-normalized local space (axis along -Y)
  readonly torusR?: number; // major / tube ratio in tube-normalized space (ring in XZ plane)
  readonly headMark?: 'K' | 'M' | 'G';
  readonly torsoMark?: 'K';
  readonly mat: number;
  readonly grp: number;
  readonly flat: boolean;
  readonly dry: boolean;
  readonly invWorld: Mat4;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

// ---- Color Derivation ----

export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

export function parseHexRgb(hex: string): Rgb {
  const s = hex.startsWith('#') ? hex.slice(1) : hex;
  return [
    parseInt(s.slice(0, 2), 16) || 0,
    parseInt(s.slice(2, 4), 16) || 0,
    parseInt(s.slice(4, 6), 16) || 0,
  ];
}

/** Auto-derive a Deck-style 4-shade pixel ramp `[light, base, shade, outline]` from any base `#rrggbb` color. */
export function derivePixelRamp(hex: string): Ramp4 {
  const base = parseHexRgb(hex);
  const light = mixRgb(base, [255, 250, 232], 0.34);
  const shade = mixRgb(base, [56, 30, 52], 0.26);
  const line = mixRgb(base, [32, 18, 28], 0.62);
  return [light, base, shade, line];
}

// ---- Material IDs & Outline Groups ----

export const MAT_FUR = 1;
export const MAT_CREAM = 2;
export const MAT_SCARF = 3;
export const MAT_EYE = 4;
export const MAT_EYEHI = 5;
export const MAT_SHINE = 6;
export const MAT_BLUSH = 7;
export const MAT_NOSE = 8;
export const MAT_EARIN = 9;
export const MAT_FEET = 11;
export const MAT_PAD = 12;
export const MAT_MOUTH = 13;
export const MAT_YFUR = 14;
export const MAT_CATNOSE = 15;
export const MAT_CATEAR = 16;
export const MAT_CATEYE = 17;
export const MAT_MWHITE = 18;
export const MAT_MFUR = 19;
export const MAT_FOAM = 41;

export const GRP = {
  body: 1,
  head: 2,
  armL: 3,
  armR: 4,
  legL: 5,
  legR: 6,
  tail: 7,
  scarf: 8,
  footL: 14,
  footR: 15,
  prop: 16,
  fx: 17,
  cosmetic: 24,
} as const;

// ---- Exact Per-Body Eye Stamps (matching `assets/otters3d/pixelate.js`) ----

export interface EyeStampDef {
  readonly front: readonly string[];
  readonly side: readonly string[];
  readonly stampEye?: number;
  readonly seams?: boolean;
  readonly rough?: boolean;
}

export const BODY_EYES: Readonly<Record<RigBodyKey, EyeStampDef>> = {
  '0': { front: ['HEE', 'EEE', 'EES'], side: ['HE', 'EE', 'ES'] },
  A: { front: ['HEE', 'EEE', 'EEE', 'EES'], side: ['HE', 'EE', 'EE', 'ES'] },
  B: { front: ['HEE', 'EEE', 'EES'], side: ['HE', 'EE', 'ES'] },
  C: { front: ['HEE', 'EEE', 'EHE', 'EEE', 'EES'], side: ['HE', 'EE', 'HE', 'EE', 'ES'] },
  Y: { front: ['HEE', 'EEE', 'EEE', 'EES'], side: ['HE', 'EE', 'EE', 'ES'] },
  K: { front: ['EE', 'EE'], side: ['E', 'E'] },
  G: { front: ['E', 'E', 'E'], side: ['E', 'E', 'E'], stampEye: MAT_CATEYE },
  M: { front: ['EE', 'EE', 'EE', 'EE'], side: ['E', 'E', 'E', 'E'], stampEye: MAT_CATEYE, seams: true, rough: true },
};

// ---- Analytical Local-Space Ray Intersection (returns largest t = frontmost hit!) ----

export function intersectPrimLocal(
  p: RenderPrim,
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
): number {
  switch (p.shape) {
    case 'ellipsoid': {
      const A = dx * dx + dy * dy + dz * dz;
      const B = ox * dx + oy * dy + oz * dz;
      const C = ox * ox + oy * oy + oz * oz - 1;
      const disc = B * B - A * C;
      if (disc < 0) return -1e9;
      return (-B + Math.sqrt(disc)) / A;
    }
    case 'super': {
      // Bound with box [-1,1]^3 then bisect superellipsoid |x|^p+|y|^p+|z|^p <= 1 from tFar inward
      const tSpan = intersectUnitBoxSpan(ox, oy, oz, dx, dy, dz);
      if (!tSpan) return -1e9;
      const [tNear, tFar] = tSpan;
      const pow = p.sq ?? 2.6;
      const evalF = (t: number) => {
        const x = ox + t * dx, y = oy + t * dy, z = oz + t * dz;
        return Math.abs(x) ** pow + Math.abs(y) ** pow + Math.abs(z) ** pow - 1;
      };
      const steps = 6;
      let hitLo = -1e9, hitHi = tFar;
      for (let i = 0; i <= steps; i++) {
        const ts = tFar - ((tFar - tNear) * i) / steps;
        if (evalF(ts) <= 0) {
          hitLo = ts;
          hitHi = i === 0 ? tFar : tFar - ((tFar - tNear) * (i - 1)) / steps;
          break;
        }
      }
      if (hitLo < -1e8) return -1e9;
      let lo = hitLo, hi = hitHi;
      for (let it = 0; it < 5; it++) {
        const mid = 0.5 * (lo + hi);
        if (evalF(mid) <= 0) lo = mid; else hi = mid;
      }
      return lo;
    }
    case 'box': {
      const tSpan = intersectUnitBoxSpan(ox, oy, oz, dx, dy, dz);
      return tSpan ? tSpan[1] : -1e9;
    }
    case 'capsule': {
      // Capsule along -Y from y=0 down to y=-L (radius 1 in local space), L = capLen * 2
      const L = (p.capLen ?? 1) * 2;
      let best = -1e9;
      // 1. Cylinder side x^2 + z^2 = 1 for y in [-L, 0]
      const A = dx * dx + dz * dz;
      if (A > 1e-10) {
        const B = ox * dx + oz * dz;
        const C = ox * ox + oz * oz - 1;
        const disc = B * B - A * C;
        if (disc >= 0) {
          const t = (-B + Math.sqrt(disc)) / A;
          const hy = oy + t * dy;
          if (hy >= -L && hy <= 0 && t > best) best = t;
        }
      }
      // 2. Top & bottom hemisphere caps at y = 0 and y = -L
      const As = dx * dx + dy * dy + dz * dz;
      for (const cy of [0, -L]) {
        const oy2 = oy - cy;
        const Bs = ox * dx + oy2 * dy + oz * dz;
        const Cs = ox * ox + oy2 * oy2 + oz * oz - 1;
        const disc = Bs * Bs - As * Cs;
        if (disc >= 0) {
          const t = (-Bs + Math.sqrt(disc)) / As;
          if (t > best) best = t;
        }
      }
      return best;
    }
    case 'cone': {
      // Cone base at y = -1 (radius 1), apex at y = +1 (radius 0) -> x^2 + z^2 <= ((1 - y)/2)^2
      let best = -1e9;
      const k = 0.25;
      const A = dx * dx + dz * dz - k * dy * dy;
      const oy1 = 1 - oy;
      const B = ox * dx + oz * dz + k * oy1 * dy;
      const C = ox * ox + oz * oz - k * oy1 * oy1;
      if (Math.abs(A) > 1e-10) {
        const disc = B * B - A * C;
        if (disc >= 0) {
          const sd = Math.sqrt(disc);
          for (const t of [(-B + sd) / A, (-B - sd) / A]) {
            const hy = oy + t * dy;
            if (hy >= -1 && hy <= 1 && t > best) best = t;
          }
        }
      }
      // Base cap y = -1
      if (Math.abs(dy) > 1e-8) {
        const tb = (-1 - oy) / dy;
        const hx = ox + tb * dx, hz = oz + tb * dz;
        if (hx * hx + hz * hz <= 1 && tb > best) best = tb;
      }
      return best;
    }
    case 'cylinder': {
      // Flat-capped unit cylinder x^2 + z^2 <= 1, y in [-1, 1]
      let best = -1e9;
      const A = dx * dx + dz * dz;
      if (A > 1e-10) {
        const B = ox * dx + oz * dz;
        const C = ox * ox + oz * oz - 1;
        const disc = B * B - A * C;
        if (disc >= 0) {
          const t = (-B + Math.sqrt(disc)) / A;
          const hy = oy + t * dy;
          if (hy >= -1 && hy <= 1 && t > best) best = t;
        }
      }
      if (Math.abs(dy) > 1e-8) {
        for (const capY of [1, -1]) {
          const tc = (capY - oy) / dy;
          const hx = ox + tc * dx, hz = oz + tc * dz;
          if (hx * hx + hz * hz <= 1 && tc > best) best = tc;
        }
      }
      return best;
    }
    case 'torus': {
      // Ring in XZ plane, major radius R = torusR, tube radius 1 -> SDF march from bounding box tFar
      const R = p.torusR ?? 2.5;
      const span = intersectBoxSpan(ox, oy, oz, dx, dy, dz, R + 1.05, 1.05, R + 1.05);
      if (!span) return -1e9;
      const [tNear, tFar] = span;
      const steps = 10;
      const evalT = (t: number) => {
        const x = ox + t * dx, y = oy + t * dy, z = oz + t * dz;
        const qx = Math.hypot(x, z) - R;
        return qx * qx + y * y - 1;
      };
      let hitLo = -1e9, hitHi = tFar;
      for (let i = 0; i <= steps; i++) {
        const ts = tFar - ((tFar - tNear) * i) / steps;
        if (evalT(ts) <= 0) {
          hitLo = ts;
          hitHi = i === 0 ? tFar : tFar - ((tFar - tNear) * (i - 1)) / steps;
          break;
        }
      }
      if (hitLo < -1e8) return -1e9;
      let lo = hitLo, hi = hitHi;
      for (let it = 0; it < 5; it++) {
        const mid = 0.5 * (lo + hi);
        if (evalT(mid) <= 0) lo = mid; else hi = mid;
      }
      return lo;
    }
  }
}

function intersectUnitBoxSpan(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): [number, number] | null {
  return intersectBoxSpan(ox, oy, oz, dx, dy, dz, 1, 1, 1);
}

function intersectBoxSpan(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  ex: number, ey: number, ez: number,
): [number, number] | null {
  let tNear = -1e9, tFar = 1e9;
  const o0 = [ox, oy, oz], d0 = [dx, dy, dz], e0 = [ex, ey, ez];
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d0[k]) < 1e-8) {
      if (Math.abs(o0[k]) > e0[k]) return null;
      continue;
    }
    const inv = 1 / d0[k];
    let t1 = (-e0[k] - o0[k]) * inv;
    let t2 = (e0[k] - o0[k]) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tNear) tNear = t1;
    if (t2 < tFar) tFar = t2;
    if (tNear > tFar) return null;
  }
  return [tNear, tFar];
}

export function evalSurfaceMark(pr: RenderPrim, lx: number, ly: number, lz: number): number {
  if (!pr.headMark && !pr.torsoMark) return pr.mat;
  const len = Math.hypot(lx, ly, lz) || 1;
  const x = lx / len, y = ly / len, z = lz / len;
  if (pr.torsoMark === 'K') {
    const dot = (x * 0.25 + y * 0.55 - z * 0.8) / Math.hypot(0.25, 0.55, 0.8);
    return dot > Math.cos(0.62) ? MAT_FUR : pr.mat;
  }
  if (pr.headMark === 'K') {
    const c1 = (x * 0.62 + y * 0.62 + z * 0.2) / Math.hypot(0.62, 0.62, 0.2) > Math.cos(0.55);
    const c2 = (x * 0.5 + y * 0.42 + z * 0.75) / Math.hypot(0.5, 0.42, 0.75) > Math.cos(0.3);
    const c3 = (-x * 0.45 + y * 0.45 - z * 0.75) / Math.hypot(0.45, 0.45, 0.75) > Math.cos(0.3);
    return c1 || c2 || c3 ? MAT_FUR : pr.mat;
  }
  if (pr.headMark === 'M') {
    const arch = z > 0 && (x / 0.5) ** 2 + (Math.max(0, y + 0.12) / 0.58) ** 2 < 1;
    if (arch) return pr.mat;
    if (y > -0.05 || (Math.abs(x) > 0.55 && y > -0.7) || (z < -0.2 && y > -0.5)) return MAT_MFUR;
    return pr.mat;
  }
  if (pr.headMark === 'G') {
    if (z > 0.12 && y < 0.8 && (y < -0.42 || Math.abs(x) < 0.06 + 0.85 * Math.max(0, 0.62 - y))) return MAT_CREAM;
    return pr.mat;
  }
  return pr.mat;
}
