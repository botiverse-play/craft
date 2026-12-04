// High-Resolution Smooth Pre-Rendered 3D & 2:1 Isometric Baker (`@holtjs/craft/hd3d`).
// Renders vibrant Krafteers: Tomb Defenders / Clash-style smooth shaded 3D sprites with 3x3 SSAA anti-aliasing,
// exact analytical surface normals, Blinn-Phong + hemisphere lighting, soft ground AO shadow, and smooth dark ink outlines.
// 100% pure ES2022 TypeScript — zero Three.js, zero WebGL/Chromium, zero external dependencies.

import {
  BUILTIN_ANIM_FRAMES,
  compileCustomBodySpec,
  createRigState,
  evaluateBuiltinPose,
  evaluateRigClip,
  mat4Compose,
  mat4Mul,
  quatFromEuler,
  rigClipFrameCount,
  type Mat4,
  type RigBodyKey,
  type RigBodySpec,
  type RigClip,
  type RigCosmeticSpec,
  type RigCustomBodySpec,
  type RigDecorPropSpec,
} from './rig3d/rig.ts';
import {
  DEFAULT_RIG_COLORS,
  type RenderedRigCell,
  type RigLookColors,
} from './rig3d/rig-render.ts';
import {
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
  addDeclarativePrimitives,
  buildBodyPrimitives,
  evalSurfaceMark,
  intersectPrimLocal,
  mixRgb,
  parseHexRgb,
  type MaterialDef,
  type RenderPrim,
  type RenderProjection,
  type Rgb,
} from './rig3d/rig-render-geom.ts';
import { bakeNormalMapRgba, type TerrainTextureStyle } from './tilemap.ts';

export interface HdCameraOptions {
  /** Camera elevation angle in degrees (`30` = true 2:1 isometric; `26` = 3/4 top-down). Default `30`. */
  readonly elevDeg?: number;
  /** Base yaw offset in degrees (`45` = true 2:1 isometric diamond orientation; `0` = cardinal). Default `45`. */
  readonly baseYawDeg?: number;
  /** Anti-aliasing supersample grid (`2` = 2x2, `3` = 3x3). Default `3`. */
  readonly ss?: number;
  /** Smooth dark ink silhouette & crease outline width in output pixels (`0` to disable). Default `1.75`. */
  readonly outlineWidthPx?: number;
  readonly outlineColor?: Rgb | string;
  /** Render a soft elliptical ground ambient-occlusion shadow. Default `true`. */
  readonly groundShadow?: boolean;
}

export interface HdBakeCharacterOptions extends HdCameraOptions {
  /** Output cell width & height in pixels (default `96` — crisp HD sprite cell!). */
  readonly cellSize?: number;
  readonly dirs?: 4 | 8;
  readonly rows?: ReadonlyArray<{ readonly clip: string | RigClip; readonly name?: string }>;
  readonly colors?: RigLookColors;
  readonly cosmetics?: readonly RigCosmeticSpec[];
  readonly bakeNormals?: boolean;
}

export interface HdBakedCharacterSheet {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly columns: number;
  readonly rowCount: number;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
}

export interface HdRenderedCell extends RenderedRigCell {
  /** Exact supersampled 3D camera-space tangent normal map (`+X` right, `+Y` up, `+Z` out). */
  readonly normalRgba: Uint8ClampedArray;
}
export interface HdPropRenderOptions extends HdCameraOptions {
  /** Multiplier relative to `spec.frameW` / `spec.frameH` (`2` -> `64..96px`, `2.5` -> `80..120px`). Default `2.25`. */
  readonly resolutionScale?: number;
}

export interface HdDualGridSpec {
  readonly id: string;
  readonly tileSize?: number; // default 64
  readonly baseColor: string;
  readonly accentColor?: string;
  readonly style?: TerrainTextureStyle;
  readonly outlineWidthPx?: number;
  readonly seed?: number;
  readonly bakeNormals?: boolean;
}

export interface HdBakedTileset {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
  readonly columns: number;
  readonly rows: number;
  readonly tileCount: number;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
}

// ---- Exact Analytical Local-Space Surface Gradient -> World Normal ----

function evalPrimLocalGradient(pr: RenderPrim, lx: number, ly: number, lz: number, out: [number, number, number]): void {
  switch (pr.shape) {
    case 'ellipsoid': {
      out[0] = lx; out[1] = ly; out[2] = lz;
      return;
    }
    case 'super': {
      const p = Math.max(2, pr.sq ?? 2.6) - 1;
      out[0] = Math.sign(lx) * (Math.abs(lx) ** p);
      out[1] = Math.sign(ly) * (Math.abs(ly) ** p);
      out[2] = Math.sign(lz) * (Math.abs(lz) ** p);
      return;
    }
    case 'box': {
      // Rounded-edge superquadric bevel (pow=8) so stone/timber boxes catch smooth pre-rendered 3D rim highlights!
      out[0] = Math.sign(lx) * (Math.abs(lx) ** 7);
      out[1] = Math.sign(ly) * (Math.abs(ly) ** 7);
      out[2] = Math.sign(lz) * (Math.abs(lz) ** 7);
      return;
    }
    case 'capsule': {
      const L = (pr.capLen ?? 1) * 2;
      const cy = Math.max(-L, Math.min(0, ly));
      out[0] = lx;
      out[1] = ly - cy;
      out[2] = lz;
      return;
    }
    case 'cylinder': {
      // Smoothly blend cap normal near |ly| > 0.88 for molded cylindrical rims
      if (Math.abs(ly) > 0.96) {
        out[0] = lx * 0.18; out[1] = Math.sign(ly); out[2] = lz * 0.18;
      } else {
        const rim = Math.max(0, (Math.abs(ly) - 0.84) / 0.12);
        out[0] = lx; out[1] = Math.sign(ly) * rim * 0.65; out[2] = lz;
      }
      return;
    }
    case 'cone': {
      if (ly < -0.97) {
        out[0] = 0; out[1] = -1; out[2] = 0;
      } else {
        out[0] = lx;
        out[1] = 0.25 * Math.max(0.05, 1 - ly);
        out[2] = lz;
      }
      return;
    }
    case 'torus': {
      const R = pr.torusR ?? 2.5;
      const rxz = Math.hypot(lx, lz) || 1e-6;
      const f = 1 - R / rxz;
      out[0] = lx * f;
      out[1] = ly;
      out[2] = lz * f;
      return;
    }
  }
}

function buildHdBaseColorTable(colors: RigLookColors): Array<{ rgb: Rgb; emissive?: boolean }> {
  const t: Array<{ rgb: Rgb; emissive?: boolean }> = new Array(256);
  t[MAT_FUR] = { rgb: colors.fur.fur };
  t[MAT_CREAM] = { rgb: colors.belly };
  t[MAT_SCARF] = { rgb: colors.scarf ?? [214, 69, 53] };
  t[MAT_EYE] = { rgb: [34, 26, 44] };
  t[MAT_EYEHI] = { rgb: [255, 255, 255], emissive: true };
  t[MAT_SHINE] = { rgb: [148, 130, 190] };
  t[MAT_BLUSH] = { rgb: [247, 138, 152] };
  t[MAT_NOSE] = { rgb: mixRgb(colors.fur.shade, [28, 18, 28], 0.5) };
  t[MAT_EARIN] = { rgb: mixRgb(colors.fur.fur, [235, 145, 155], 0.4) };
  t[MAT_FEET] = { rgb: colors.fur.shade };
  t[MAT_PAD] = { rgb: colors.belly };
  t[MAT_MOUTH] = { rgb: [52, 28, 36] };
  t[MAT_YFUR] = { rgb: [252, 205, 84] };
  t[MAT_CATNOSE] = { rgb: [240, 128, 150] };
  t[MAT_CATEAR] = { rgb: [247, 172, 182] };
  t[MAT_CATEYE] = { rgb: [56, 189, 248], emissive: true };
  t[MAT_MWHITE] = { rgb: colors.belly };
  t[MAT_MFUR] = { rgb: colors.fur.fur };
  t[MAT_FOAM] = { rgb: [224, 247, 255], emissive: true };
  return t;
}

function resolveMaterialRgb(matId: number, palette: readonly MaterialDef[], baseTable: ReadonlyArray<{ rgb: Rgb; emissive?: boolean }>): { rgb: Rgb; emissive: boolean } {
  const entry = baseTable[matId];
  if (entry) return { rgb: entry.rgb, emissive: Boolean(entry.emissive) };
  const p = palette[matId];
  if (!p) return { rgb: [148, 163, 184], emissive: false };
  if (p.fixed) return { rgb: p.fixed, emissive: !p.ol };
  if (p.ramp) return { rgb: p.ramp[1], emissive: false };
  return { rgb: [148, 163, 184], emissive: false };
}

// Key sunlight & view vectors for Krafteers-style saturated pre-rendered 3D shading
const SUN_DIR = (() => {
  const x = -0.46, y = 0.75, z = 0.48;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l] as const;
})();

function rasterizeSmoothHd(
  prims: readonly RenderPrim[],
  palette: readonly MaterialDef[],
  baseTable: ReadonlyArray<{ rgb: Rgb; emissive?: boolean }>,
  opts: {
    width: number;
    height: number;
    groundY: number;
    worldScalePx: number;
    cosE: number;
    sinE: number;
    ss: number;
    outlineWidthPx: number;
    outlineRgb: Rgb;
    groundShadow: boolean;
    shadowRadiusWorld: number;
  },
): HdRenderedCell {
  const nw = opts.width;
  const nh = opts.height;
  const ss = Math.max(1, Math.min(4, Math.floor(opts.ss)));
  const W = nw * ss;
  const H = nh * ss;
  const totalSS = W * H;
  const scalePx = opts.worldScalePx;
  const cosE = opts.cosE;
  const sinE = opts.sinE;

  const ssR = new Float32Array(totalSS);
  const ssG = new Float32Array(totalSS);
  const ssB = new Float32Array(totalSS);
  const ssA = new Float32Array(totalSS);
  const ssNx = new Float32Array(totalSS);
  const ssNy = new Float32Array(totalSS);
  const ssNz = new Float32Array(totalSS);
  const ssGrp = new Uint8Array(totalSS);
  const ssTau = new Float32Array(totalSS).fill(-1e9);

  // View vector pointing toward orthographic camera: V = (0, sinE, cosE)
  const vx = 0, vy = sinE, vz = cosE;
  // Halfway vector H = normalize(L + V)
  const hx0 = SUN_DIR[0] + vx, hy0 = SUN_DIR[1] + vy, hz0 = SUN_DIR[2] + vz;
  const hLen = Math.hypot(hx0, hy0, hz0) || 1;
  const hx = hx0 / hLen, hy = hy0 / hLen, hz = hz0 / hLen;

  const gradLocal: [number, number, number] = [0, 1, 0];

  for (let pi = 0; pi < prims.length; pi++) {
    const pr = prims[pi];
    const m = pr.invWorld;
    const ldx = m[4] * vy + m[8] * vz;
    const ldy = m[5] * vy + m[9] * vz;
    const ldz = m[6] * vy + m[10] * vz;

    for (let py = pr.minY; py <= pr.maxY; py++) {
      const sy = (opts.groundY - (py + 0.5) / ss) / scalePx;
      const woy = sy * cosE;
      const woz = -sy * sinE;
      const baseRow = py * W;

      const loyBase = m[4] * woy + m[8] * woz + m[12];
      const lmyBase = m[5] * woy + m[9] * woz + m[13];
      const lnzBase = m[6] * woy + m[10] * woz + m[14];

      for (let px = pr.minX; px <= pr.maxX; px++) {
        const wox = ((px + 0.5) / ss - nw * 0.5) / scalePx;
        const lox = m[0] * wox + loyBase;
        const loy = m[1] * wox + lmyBase;
        const loz = m[2] * wox + lnzBase;

        const tau = intersectPrimLocal(pr, lox, loy, loz, ldx, ldy, ldz);
        if (tau <= -1e8) continue;
        const idx = baseRow + px;
        if (tau <= ssTau[idx]) continue;

        const hitLx = lox + tau * ldx;
        const hitLy = loy + tau * ldy;
        const hitLz = loz + tau * ldz;
        const matId = (pr.headMark || pr.torsoMark)
          ? evalSurfaceMark(pr, hitLx, hitLy, hitLz)
          : pr.mat;
        const { rgb: albedo, emissive } = resolveMaterialRgb(matId, palette, baseTable);

        ssTau[idx] = tau;
        ssGrp[idx] = pr.grp;
        ssA[idx] = 1;

        evalPrimLocalGradient(pr, hitLx, hitLy, hitLz, gradLocal);
        // World normal via transpose(invWorld) * gradLocal
        let nx = m[0] * gradLocal[0] + m[1] * gradLocal[1] + m[2] * gradLocal[2];
        let ny = m[4] * gradLocal[0] + m[5] * gradLocal[1] + m[6] * gradLocal[2];
        let nz = m[8] * gradLocal[0] + m[9] * gradLocal[1] + m[10] * gradLocal[2];
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen; ny /= nLen; nz /= nLen;

        // Camera-space analytical normal (+X right, +Y screen-up, +Z toward viewer)
        const cnx = nx;
        const cny = ny * cosE - nz * sinE;
        const cnz = Math.max(0.08, ny * sinE + nz * cosE);
        const cnLen = Math.hypot(cnx, cny, cnz) || 1;
        ssNx[idx] = cnx / cnLen;
        ssNy[idx] = cny / cnLen;
        ssNz[idx] = cnz / cnLen;

        if (emissive || pr.flat) {
          ssR[idx] = Math.min(255, albedo[0] * 1.06);
          ssG[idx] = Math.min(255, albedo[1] * 1.06);
          ssB[idx] = Math.min(255, albedo[2] * 1.06);
          continue;
        }

        const ndotl = nx * SUN_DIR[0] + ny * SUN_DIR[1] + nz * SUN_DIR[2];
        // Saturated wrap diffuse + sky/ground hemisphere + soft specular + subtle rim
        const wrap = Math.max(0, Math.min(1, (ndotl + 0.38) / 1.38));
        const smoothDiff = wrap * wrap * (3 - 2 * wrap);
        const hemi = 0.5 + 0.5 * ny;
        const ndoth = Math.max(0, nx * hx + ny * hy + nz * hz);
        const spec = (ndoth ** 20) * 0.24;
        const ndotv = Math.max(0, nx * vx + ny * vy + nz * vz);
        const rim = ((1 - ndotv) ** 3) * 0.14 * Math.max(0, ny + 0.3);

        // Warm golden sunlight in lit areas, rich cool indigo-plum in shadows (saturated Krafteers look!)
        const shadowR = albedo[0] * 0.46 + 10;
        const shadowG = albedo[1] * 0.44 + 8;
        const shadowB = Math.min(255, albedo[2] * 0.54 + 22);

        const litR = Math.min(255, albedo[0] * 1.14 + 14 * hemi);
        const litG = Math.min(255, albedo[1] * 1.11 + 10 * hemi);
        const litB = Math.min(255, albedo[2] * 1.05 + 6 * hemi);

        const r = shadowR + (litR - shadowR) * smoothDiff + (spec + rim) * 255;
        const g = shadowG + (litG - shadowG) * smoothDiff + (spec * 0.96 + rim * 0.9) * 255;
        const b = shadowB + (litB - shadowB) * smoothDiff + (spec * 0.88 + rim * 1.05) * 255;

        ssR[idx] = Math.max(0, Math.min(255, r));
        ssG[idx] = Math.max(0, Math.min(255, g));
        ssB[idx] = Math.max(0, Math.min(255, b));
      }
    }
  }

  // Downsample ss x ss -> nw x nh with premultiplied box averaging (silky anti-aliased edges!)
  const pxCount = nw * nh;
  const baseR = new Float32Array(pxCount);
  const baseG = new Float32Array(pxCount);
  const baseB = new Float32Array(pxCount);
  const baseA = new Float32Array(pxCount);
  const baseNx = new Float32Array(pxCount);
  const baseNy = new Float32Array(pxCount);
  const baseNz = new Float32Array(pxCount).fill(1);
  const topTau = new Float32Array(pxCount).fill(-1e9);
  const topGrp = new Uint8Array(pxCount);
  const invSamples = 1 / (ss * ss);

  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      let snx = 0, sny = 0, snz = 0;
      let maxTau = -1e9, grp = 0;
      const y0 = y * ss, x0 = x * ss;
      for (let sy = 0; sy < ss; sy++) {
        const row = (y0 + sy) * W + x0;
        for (let sx = 0; sx < ss; sx++) {
          const i = row + sx;
          if (ssA[i] > 0) {
            sr += ssR[i];
            sg += ssG[i];
            sb += ssB[i];
            sa += ssA[i];
            snx += ssNx[i];
            sny += ssNy[i];
            snz += ssNz[i];
            if (ssTau[i] > maxTau) {
              maxTau = ssTau[i];
              grp = ssGrp[i];
            }
          }
        }
      }
      const k = y * nw + x;
      if (sa > 0) {
        baseR[k] = sr / sa;
        baseG[k] = sg / sa;
        baseB[k] = sb / sa;
        baseA[k] = sa * invSamples;
        const nl = Math.hypot(snx, sny, snz) || 1;
        baseNx[k] = snx / nl;
        baseNy[k] = sny / nl;
        baseNz[k] = snz / nl;
        topTau[k] = maxTau;
        topGrp[k] = grp;
      }
    }
  }

  // Smooth anti-aliased Euclidean dark ink outline + internal depth-crease ink lines + ground AO shadow!
  const out = new Uint8ClampedArray(pxCount * 4);
  const normOut = new Uint8ClampedArray(pxCount * 4);
  const ow = Math.max(0, opts.outlineWidthPx);
  const searchR = Math.ceil(ow + 1);
  const olR = opts.outlineRgb[0], olG = opts.outlineRgb[1], olB = opts.outlineRgb[2];
  const shadowRx = opts.shadowRadiusWorld * scalePx;
  const shadowRy = shadowRx * sinE; // exact 2:1 isometric foreshortened ellipse!

  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const k = y * nw + x;
      let cov = baseA[k];
      let r = baseR[k];
      let g = baseG[k];
      let b = baseB[k];

      // 1. Internal group/depth crease darkening (subtle smooth comic/Krafteers crease)
      if (cov > 0.6 && ow > 0) {
        let crease = 0;
        const myTau = topTau[k];
        const myGrp = topGrp[k];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= nw || ny >= nh) continue;
          const nk = ny * nw + nx;
          if (baseA[nk] > 0.5 && topGrp[nk] !== myGrp && topTau[nk] > myTau + 2.2) {
            crease = Math.max(crease, 0.52);
          }
        }
        if (crease > 0) {
          r = r * (1 - crease) + olR * crease;
          g = g * (1 - crease) + olG * crease;
          b = b * (1 - crease) + olB * crease;
        }
      }

      // 2. Smooth anti-aliased outer dark ink stroke around silhouette
      let strokeAlpha = 0;
      if (ow > 0 && cov < 0.999) {
        let minDist = 1e9;
        for (let dy = -searchR; dy <= searchR; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= nh) continue;
          for (let dx = -searchR; dx <= searchR; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= nw) continue;
            const na = baseA[ny * nw + nx];
            if (na <= 0.15) continue;
            // Subpixel edge offset estimation from neighbor coverage `na`
            const d = Math.hypot(dx, dy) - (na - 0.5) * 0.85;
            if (d < minDist) minDist = d;
          }
        }
        if (minDist < ow + 0.65) {
          strokeAlpha = Math.max(0, Math.min(1, ow + 0.5 - minDist));
        }
      }

      // 3. Soft ground AO contact shadow underneath character/prop
      let shadowAlpha = 0;
      if (opts.groundShadow && shadowRx > 1 && shadowRy > 1) {
        const sx = (x + 0.5 - nw * 0.5) / shadowRx;
        const sy = (y + 0.5 - opts.groundY) / shadowRy;
        const d2 = sx * sx + sy * sy;
        if (d2 < 1) {
          shadowAlpha = ((1 - d2) ** 1.8) * 0.42;
        }
      }

      // Premultiplied Porter-Duff over composition: body OVER stroke OVER groundShadow
      let pr = r * cov;
      let pg = g * cov;
      let pb = b * cov;
      let pa = cov;

      if (strokeAlpha > 0) {
        const rem = 1 - pa;
        pr += olR * strokeAlpha * rem;
        pg += olG * strokeAlpha * rem;
        pb += olB * strokeAlpha * rem;
        pa += strokeAlpha * rem;
      }

      if (shadowAlpha > 0) {
        const rem = 1 - pa;
        pr += 12 * shadowAlpha * rem;
        pg += 15 * shadowAlpha * rem;
        pb += 24 * shadowAlpha * rem;
        pa += shadowAlpha * rem;
      }

      const o = k * 4;
      if (pa > 1e-4) {
        out[o] = Math.round(Math.min(255, pr / pa));
        out[o + 1] = Math.round(Math.min(255, pg / pa));
        out[o + 2] = Math.round(Math.min(255, pb / pa));
        out[o + 3] = Math.round(Math.min(255, pa * 255));
      }
      if (cov > 1e-3) {
        normOut[o] = Math.round((baseNx[k] * 0.5 + 0.5) * 255);
        normOut[o + 1] = Math.round((baseNy[k] * 0.5 + 0.5) * 255);
        normOut[o + 2] = Math.round((baseNz[k] * 0.5 + 0.5) * 255);
        normOut[o + 3] = Math.round(Math.min(255, Math.max(cov, strokeAlpha) * 255));
      } else {
        normOut[o] = 128;
        normOut[o + 1] = 128;
        normOut[o + 2] = 255;
        normOut[o + 3] = 0;
      }
    }
  }

  return { width: nw, height: nh, rgba: out, normalRgba: normOut };
}

function reprojectPrimsForHd(
  prims: RenderPrim[],
  width: number,
  height: number,
  groundY: number,
  scalePx: number,
  cosE: number,
  sinE: number,
  ss: number,
): RenderPrim[] {
  const W = width * ss;
  const H = height * ss;
  const out: RenderPrim[] = [];

  for (const p of prims) {
    // Invert `invWorld` to recover `world`? Even simpler: conservatively bound screen AABB across full HD canvas
    // or transform the 8 local corners through `mat4Invert(p.invWorld)`!
    const world = invert4x4(p.invWorld);
    if (!world) continue;
    const bx = p.shape === 'torus' ? (p.torusR ?? 2) + 1.2 : 1.1;
    const by = p.shape === 'capsule' ? (p.capLen ?? 1) + 1.15 : p.shape === 'torus' ? 1.2 : 1.1;
    const bz = p.shape === 'torus' ? (p.torusR ?? 2) + 1.2 : 1.1;
    const yMinL = p.shape === 'capsule' ? -((p.capLen ?? 1) * 2 + 1.15) : -by;
    const yMaxL = p.shape === 'capsule' ? 1.15 : by;

    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let ix = 0; ix < 2; ix++) {
      const lx = ix ? bx : -bx;
      for (let iy = 0; iy < 2; iy++) {
        const ly = iy ? yMaxL : yMinL;
        for (let iz = 0; iz < 2; iz++) {
          const lz = iz ? bz : -bz;
          const wx = world[0] * lx + world[4] * ly + world[8] * lz + world[12];
          const wy = world[1] * lx + world[5] * ly + world[9] * lz + world[13];
          const wz = world[2] * lx + world[6] * ly + world[10] * lz + world[14];
          const sx = (width * 0.5 + wx * scalePx) * ss;
          const sy = (groundY - (wy * cosE - wz * sinE) * scalePx) * ss;
          if (sx < minX) minX = sx;
          if (sx > maxX) maxX = sx;
          if (sy < minY) minY = sy;
          if (sy > maxY) maxY = sy;
        }
      }
    }

    const x0 = Math.max(0, Math.floor(minX) - 2);
    const x1 = Math.min(W - 1, Math.ceil(maxX) + 2);
    const y0 = Math.max(0, Math.floor(minY) - 2);
    const y1 = Math.min(H - 1, Math.ceil(maxY) + 2);
    if (x0 <= x1 && y0 <= y1) {
      out.push({ ...p, minX: x0, maxX: x1, minY: y0, maxY: y1 });
    }
  }
  return out;
}

function invert4x4(m: Mat4): Float64Array | null {
  const inv = new Float64Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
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

/**
 * Render a single smooth high-resolution (`cellSize x cellSize`, default `96x96`) 2:1 isometric 3D character cell
 * with 3x3 SSAA anti-aliasing, analytical surface normals, and smooth dark ink outlines.
 */
export function renderHdCharacterCell(
  bodyOrCustom: RigBodyKey | RigBodySpec | RigCustomBodySpec,
  animOrClip: string | RigClip,
  frame = 0,
  yawRad = Math.PI * 0.25,
  opts: HdBakeCharacterOptions = {},
): HdRenderedCell {
  const isCustomSpec = typeof bodyOrCustom === 'object' && 'base' in bodyOrCustom;
  const body: RigBodyKey | RigBodySpec = isCustomSpec ? compileCustomBodySpec(bodyOrCustom) : bodyOrCustom;
  const cellSize = Math.max(32, Math.floor(opts.cellSize ?? 96));
  const ss = opts.ss ?? 3;
  const elevRad = ((opts.elevDeg ?? 30) * Math.PI) / 180;
  const cosE = Math.cos(elevRad);
  const sinE = Math.sin(elevRad);
  const scalePx = (cellSize / 32) * 0.86;
  const groundY = cellSize * 0.84;

  const colors: RigLookColors = opts.colors ?? (
    isCustomSpec && bodyOrCustom.defaultColors
      ? {
          fur: bodyOrCustom.defaultColors.fur
            ? { fur: parseHexRgb(bodyOrCustom.defaultColors.fur), shade: DEFAULT_RIG_COLORS.fur.shade }
            : DEFAULT_RIG_COLORS.fur,
          belly: bodyOrCustom.defaultColors.belly
            ? parseHexRgb(bodyOrCustom.defaultColors.belly)
            : DEFAULT_RIG_COLORS.belly,
          scarf: bodyOrCustom.defaultColors.scarf === null
            ? null
            : bodyOrCustom.defaultColors.scarf
              ? parseHexRgb(bodyOrCustom.defaultColors.scarf)
              : DEFAULT_RIG_COLORS.scarf,
        }
      : DEFAULT_RIG_COLORS
  );

  // Evaluate pose at continuous isometric yaw!
  let state = typeof animOrClip === 'string'
    ? evaluateBuiltinPose(body, animOrClip, frame, 0)
    : evaluateRigClip(body, animOrClip, frame, 0);
  // Override root yaw with exact smooth isometric yawRad
  const rootState = createRigState(body, yawRad);
  state.bones.root.quat = rootState.bones.root.quat;
  // Re-propagate world matrices with exact isometric yaw
  const localTmp = new Float64Array(16);
  const order = ['root', 'hips', 'chest', 'neck', 'head', 'armL', 'armR', 'legL', 'legR', 'tail0', 'tail1', 'tail2'] as const;
  const parents: Record<string, string | null> = {
    root: null, hips: 'root', chest: 'hips', neck: 'chest', head: 'neck',
    armL: 'chest', armR: 'chest', legL: 'hips', legR: 'hips',
    tail0: 'hips', tail1: 'tail0', tail2: 'tail1',
  };
  for (const bName of order) {
    const b = state.bones[bName];
    mat4Compose(b.pos, b.quat, b.scale, localTmp);
    const pName = parents[bName];
    if (!pName) b.world.set(localTmp);
    else mat4Mul(state.bones[pName as keyof typeof state.bones].world, localTmp, b.world);
  }

  const palette: MaterialDef[] = new Array(256);
  const baseTable = buildHdBaseColorTable(colors);
  if (state.body.customColors?.eye) {
    const eyeEntry = { rgb: parseHexRgb(state.body.customColors.eye), emissive: true };
    baseTable[MAT_EYE] = eyeEntry;
    baseTable[MAT_CATEYE] = eyeEntry;
  }
  const rawPrims = buildBodyPrimitives(state, colors, opts.cosmetics ?? [], palette, 256, 1);
  const hdPrims = reprojectPrimsForHd(rawPrims, cellSize, cellSize, groundY, scalePx, cosE, sinE, ss);
  const outlineRgb = opts.outlineColor
    ? (typeof opts.outlineColor === 'string' ? parseHexRgb(opts.outlineColor) : opts.outlineColor)
    : ([26, 22, 34] as const);

  return rasterizeSmoothHd(hdPrims, palette, baseTable, {
    width: cellSize,
    height: cellSize,
    groundY,
    worldScalePx: scalePx,
    cosE,
    sinE,
    ss,
    outlineWidthPx: opts.outlineWidthPx ?? Math.max(1.85, cellSize / 46),
    outlineRgb: opts.outlineColor ? outlineRgb : ([20, 16, 28] as const),
    groundShadow: opts.groundShadow !== false,
    shadowRadiusWorld: 9.2,
  });
}

/**
 * Bake a multi-direction 2:1 isometric (`45°, 135°, 225°, 315°` or 8-dir) smooth pre-rendered 3D character spritesheet!
 */
export function bakeHdCharacterSheet(
  bodyOrCustom: RigBodyKey | RigBodySpec | RigCustomBodySpec,
  opts: HdBakeCharacterOptions = {},
): HdBakedCharacterSheet {
  const cellSize = Math.max(32, Math.floor(opts.cellSize ?? 96));
  const dirs = opts.dirs ?? 4;
  const baseYawRad = ((opts.baseYawDeg ?? 45) * Math.PI) / 180;
  const rowsSpec = opts.rows ?? [
    { clip: 'walk', name: 'walk' },
  ];

  let maxFrames = 1;
  const resolved = rowsSpec.map((r) => {
    const fc = typeof r.clip === 'string'
      ? (BUILTIN_ANIM_FRAMES[r.clip]?.frames ?? 4)
      : rigClipFrameCount(r.clip);
    if (fc > maxFrames) maxFrames = fc;
    return { clip: r.clip, frameCount: fc };
  });

  const rowCount = resolved.length * dirs;
  const width = maxFrames * cellSize;
  const height = rowCount * cellSize;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const normalRgba = opts.bakeNormals ? new Uint8ClampedArray(width * height * 4) : undefined;
  if (normalRgba) {
    for (let i = 0; i < normalRgba.length; i += 4) {
      normalRgba[i] = 128; normalRgba[i + 1] = 128; normalRgba[i + 2] = 255; normalRgba[i + 3] = 0;
    }
  }

  let rowIdx = 0;
  for (const row of resolved) {
    for (let d = 0; d < dirs; d++) {
      const yaw = baseYawRad + (d / dirs) * Math.PI * 2;
      for (let f = 0; f < row.frameCount; f++) {
        const arg = typeof row.clip === 'string'
          ? f
          : (row.clip.loop ? f / row.frameCount : row.frameCount > 1 ? f / (row.frameCount - 1) : 0);
        const cell = renderHdCharacterCell(bodyOrCustom, row.clip, arg, yaw, opts);
        const ox = f * cellSize;
        const oy = rowIdx * cellSize;
        for (let y = 0; y < cellSize; y++) {
          const srcOff = y * cellSize * 4;
          const dstOff = ((oy + y) * width + ox) * 4;
          rgba.set(cell.rgba.subarray(srcOff, srcOff + cellSize * 4), dstOff);
          if (normalRgba) {
            normalRgba.set(cell.normalRgba.subarray(srcOff, srcOff + cellSize * 4), dstOff);
          }
        }
      }
      rowIdx++;
    }
  }

  return {
    width,
    height,
    cellSize,
    columns: maxFrames,
    rowCount,
    rgba,
    ...(normalRgba ? { normalRgba } : {}),
  };
}

/**
 * Render a smooth high-resolution 2:1 isometric (`elev = 30°`, `yaw = 45° + dir4 * 90°`) pre-rendered 3D world prop
 * (turrets, tombs, walls, chests, trees, rocks) with anti-aliased dark ink outlines and ground AO shadow.
 */
export function renderHdPropSprite(
  spec: RigDecorPropSpec,
  dir4 = 0,
  opts: HdPropRenderOptions = {},
): HdRenderedCell {
  const resScale = Math.max(1, opts.resolutionScale ?? 2.25);
  const w = Math.max(32, Math.round(spec.frameW * resScale));
  const h = Math.max(32, Math.round(spec.frameH * resScale));
  const ss = opts.ss ?? 3;
  const elevRad = ((opts.elevDeg ?? 30) * Math.PI) / 180;
  const cosE = Math.cos(elevRad);
  const sinE = Math.sin(elevRad);
  const baseYawRad = ((opts.baseYawDeg ?? 45) * Math.PI) / 180;
  const d = ((Math.floor(dir4) % 4) + 4) % 4;
  const yaw = baseYawRad + d * Math.PI * 0.5;

  const sc = (spec.scale ?? 1) * resScale * 0.88;
  const off = spec.offset ?? [0, 0, 0];
  const groundY = Math.max(8, Math.min(h - 6, Math.round(spec.baseY * resScale * 0.94)));

  const palette: MaterialDef[] = new Array(256);
  const baseTable = buildHdBaseColorTable(DEFAULT_RIG_COLORS);
  const nextMatRef = { id: 180 };
  const colorCache = new Map<string, number>();

  const proj: RenderProjection = { width: w, height: h, groundY, cosE, sinE };
  const rootM = mat4Compose([0, 0, 0], quatFromEuler(0, yaw, 0, 'XYZ'), [sc, sc, sc]);
  const offM = mat4Compose(off, [0, 0, 0, 1], [1, 1, 1]);
  const worldM = mat4Mul(rootM, offM);

  const prims: RenderPrim[] = [];
  if (spec.primitives?.length) {
    addDeclarativePrimitives(prims, worldM, spec.primitives, palette, nextMatRef, colorCache, GRP.prop, Math.max(w, h), ss, proj);
  }

  const outlineRgb = opts.outlineColor
    ? (typeof opts.outlineColor === 'string' ? parseHexRgb(opts.outlineColor) : opts.outlineColor)
    : ([26, 22, 34] as const);

  return rasterizeSmoothHd(prims, palette, baseTable, {
    width: w,
    height: h,
    groundY,
    worldScalePx: 1,
    cosE,
    sinE,
    ss,
    outlineWidthPx: opts.outlineWidthPx ?? Math.max(1.85, Math.min(w, h) / 46),
    outlineRgb: opts.outlineColor ? outlineRgb : ([20, 16, 28] as const),
    groundShadow: opts.groundShadow !== false,
    shadowRadiusWorld: Math.max(spec.tilesW, spec.tilesD) * 9.5 * resScale,
  });
}

/** Compile all `1` or `4` isometric directions of a prop into a horizontal smooth HD spritesheet. */
export function renderHdPropSheet(
  spec: RigDecorPropSpec,
  opts: HdPropRenderOptions = {},
): { readonly width: number; readonly height: number; readonly frameW: number; readonly frameH: number; readonly dirs: 1 | 4; readonly rgba: Uint8ClampedArray; readonly normalRgba: Uint8ClampedArray } {
  const dirs = spec.dirs;
  const first = renderHdPropSprite(spec, 0, opts);
  const fw = first.width;
  const fh = first.height;
  const width = fw * dirs;
  const rgba = new Uint8ClampedArray(width * fh * 4);
  const normalRgba = new Uint8ClampedArray(width * fh * 4);

  for (let d = 0; d < dirs; d++) {
    const cell = d === 0 ? first : renderHdPropSprite(spec, d, opts);
    for (let y = 0; y < fh; y++) {
      const srcOff = y * fw * 4;
      const dstOff = (y * width + d * fw) * 4;
      rgba.set(cell.rgba.subarray(srcOff, srcOff + fw * 4), dstOff);
      normalRgba.set(cell.normalRgba.subarray(srcOff, srcOff + fw * 4), dstOff);
    }
  }
  return { width, height: fh, frameW: fw, frameH: fh, dirs, rgba, normalRgba };
}

// ---- Smooth Painted High-Resolution Dual-Grid Terrain Tileset Baker ----

function hashFloat(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number, period: number, seed: number): number {
  // Periodic value noise with period `period` so adjacent tiles tile seamlessly!
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  const x0 = Math.floor(px), y0 = Math.floor(py);
  const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
  const fx = px - x0, fy = py - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hashFloat(x0, y0, seed), b = hashFloat(x1, y0, seed);
  const c = hashFloat(x0, y1, seed), d = hashFloat(x1, y1, seed);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

function evalSmoothDualGridSdf(mask: number, u: number, v: number): number {
  const tl = (mask & 1) ? 1 : 0;
  const tr = (mask & 2) ? 1 : 0;
  const bl = (mask & 4) ? 1 : 0;
  const br = (mask & 8) ? 1 : 0;
  const top = tl * (1 - u) + tr * u;
  const bot = bl * (1 - u) + br * u;
  return top * (1 - v) + bot * v - 0.5;
}

/**
 * Bake a smooth, anti-aliased high-resolution (`64x64` default) 16-tile Dual-Grid terrain spritesheet
 * with seamless procedural hand-painted gradients, soft sunlit lip bevels, and dark ink borders.
 */
export function bakeHdDualGridSheet(spec: HdDualGridSpec): HdBakedTileset {
  const ts = Math.max(32, Math.floor(spec.tileSize ?? 64));
  const cols = 4, rows = 4;
  const width = ts * cols, height = ts * rows;
  const rgba = new Uint8ClampedArray(width * height * 4);

  const base = parseHexRgb(spec.baseColor);
  const accent = spec.accentColor
    ? parseHexRgb(spec.accentColor)
    : mixRgb(base, [255, 248, 210], 0.24);
  const shadow = mixRgb(base, [32, 24, 48], 0.34);
  const ink: Rgb = [28, 24, 36];
  const seed = spec.seed ?? 777;
  const ow = (spec.outlineWidthPx ?? 2.0) / ts;

  for (let mask = 0; mask < 16; mask++) {
    const ox = (mask % cols) * ts;
    const oy = Math.floor(mask / cols) * ts;

    for (let ly = 0; ly < ts; ly++) {
      const v = (ly + 0.5) / ts;
      for (let lx = 0; lx < ts; lx++) {
        const u = (lx + 0.5) / ts;
        const n1 = smoothNoise(u * 8, v * 8, 8, seed);
        const n2 = smoothNoise(u * 16, v * 16, 16, seed + 41);
        const fbm = n1 * 0.65 + n2 * 0.35;

        const sdf = evalSmoothDualGridSdf(mask, u, v) + (mask === 0 || mask === 15 ? 0 : (fbm - 0.5) * 0.08);
        const aaWidth = 1.15 / ts;
        const fillCov = Math.max(0, Math.min(1, (sdf + aaWidth) / (2 * aaWidth)));
        const strokeCov = mask === 0 ? 0 : Math.max(0, Math.min(1, (sdf + ow + aaWidth) / (2 * aaWidth)));
        if (strokeCov <= 0 && fillCov <= 0) continue;

        let surf = mixRgb(shadow, accent, Math.max(0, Math.min(1, fbm * 1.15)));
        if (spec.style === 'cobble' || spec.style === 'stone_brick') {
          // Smooth beveled flagstones (non-pixelated!)
          const gx = (u * 4 + ((Math.floor(v * 4) & 1) * 0.5)) % 1;
          const gy = (v * 4) % 1;
          const edgeDist = Math.min(gx, 1 - gx, gy, 1 - gy);
          const groove = Math.max(0, Math.min(1, (edgeDist - 0.05) / 0.09));
          surf = mixRgb(shadow, surf, groove);
        }

        // Soft sunlit highlight along upper-left transition lip
        const sdfUpLeft = evalSmoothDualGridSdf(mask, Math.max(0, u - 0.06), Math.max(0, v - 0.06));
        if (sdf > 0 && sdfUpLeft < 0.04) {
          surf = mixRgb(surf, [255, 252, 232], 0.32);
        }

        // Composite smooth fill over dark ink border
        const pa = Math.max(fillCov, strokeCov);
        const r = surf[0] * fillCov + ink[0] * (pa - fillCov);
        const g = surf[1] * fillCov + ink[1] * (pa - fillCov);
        const b = surf[2] * fillCov + ink[2] * (pa - fillCov);

        const o = ((oy + ly) * width + (ox + lx)) * 4;
        rgba[o] = Math.round(r / pa);
        rgba[o + 1] = Math.round(g / pa);
        rgba[o + 2] = Math.round(b / pa);
        rgba[o + 3] = Math.round(pa * 255);
      }
    }
  }

  const normalRgba = spec.bakeNormals !== false
    ? bakeNormalMapRgba(rgba, width, height, { strength: 2.0 })
    : undefined;

  return {
    id: spec.id,
    width,
    height,
    tileSize: ts,
    columns: cols,
    rows,
    tileCount: 16,
    rgba,
    ...(normalRgba ? { normalRgba } : {}),
  };
}

// ---- Krafteers: Tomb Defenders Smooth Saturated 2:1 Isometric 3D Presets ----

const KRAFTEERS_EXPLORER: RigCustomBodySpec = {
  id: 'craft:krafteers:explorer',
  name: 'Tomb Explorer',
  base: 'A',
  category: 'character',
  head: { c: [0, 7.0, 0.3], r: [8.8, 7.8, 8.2], sq: 2.3 },
  torso: { c: [0, 7.3, -0.1], r: [6.8, 6.2, 6.0], sq: 2.4 },
  belly: { c: [0, 6.6, 2.5], r: [4.8, 4.5, 3.8] },
  muzzle: { c: [0, -2.8, 6.8], r: [3.2, 1.8, 1.8] },
  nose: [0, -1.2, 8.5],
  ear: { hidden: true },
  blush: { x: 5.8, y: -1.8 },
  tail: { hidden: true },
  eye: { x: 3.5, y: 1.0, style: 'dot' },
  colors: {
    head: '#f8cba6',
    muzzle: '#f8cba6',
    nose: '#e6a87c',
    torso: '#0ea5e9', // vibrant saturated cerulean tunic
    belly: '#eab308', // golden chest strap / buckle accent
    arm: '#0284c7',
    feet: '#78350f',
  },
  defaultColors: {
    scarf: '#ef4444', // bright crimson adventurer bandana!
  },
  extras: [
    {
      bone: 'head',
      primitives: [
        // Explorer pith/safari helmet + brass goggles!
        { shape: 'ellipsoid', pos: [0, 4.6, -0.2], size: [10.4, 3.2, 9.8], color: '#f59e0b' },
        { shape: 'ellipsoid', pos: [0, 6.8, -0.2], size: [8.2, 4.8, 7.8], color: '#fbbf24' },
        { shape: 'cylinder', pos: [-3.2, 5.4, 7.6], size: [2.2, 1.8, 2.2], rot: [Math.PI * 0.5, 0, 0], color: '#38bdf8', shade: 'flat' },
        { shape: 'cylinder', pos: [3.2, 5.4, 7.6], size: [2.2, 1.8, 2.2], rot: [Math.PI * 0.5, 0, 0], color: '#38bdf8', shade: 'flat' },
      ],
    },
    {
      bone: 'chest',
      primitives: [
        // Saturated leather survival backpack
        { shape: 'box', pos: [0, -2.5, -6.5], size: [5.2, 4.8, 2.8], color: '#b45309' },
        { shape: 'cylinder', pos: [0, 2.6, -6.5], size: [2.0, 10.6, 2.0], rot: [0, 0, Math.PI * 0.5], color: '#16a34a' },
      ],
    },
  ],
};

const KRAFTEERS_TOMB_MUMMY: RigCustomBodySpec = {
  id: 'craft:krafteers:tomb-mummy',
  name: 'Cursed Tomb Guardian',
  base: 'A',
  category: 'character',
  head: { c: [0, 6.8, 0.6], r: [8.8, 7.6, 8.0], sq: 2.4 },
  torso: { c: [0, 7.2, 0.1], r: [7.2, 6.2, 5.8], sq: 2.4 },
  belly: { c: [0, 6.5, 2.4], r: [5.0, 4.5, 3.8] },
  muzzle: { c: [0, -2.6, 6.5], r: [3.4, 1.8, 1.8] },
  nose: null,
  ear: { hidden: true },
  blush: { hidden: true },
  tail: { hidden: true },
  eye: { x: 3.4, y: 0.8, style: 'dot' },
  colors: {
    head: '#d6c9ab',
    muzzle: '#bfb192',
    eye: '#22d3ee',   // glowing cyan curse eyes!
    torso: '#c7b99b',
    belly: '#7c3aed', // royal purple pharaoh sash
    arm: '#d6c9ab',
    feet: '#78350f',
  },
  defaultColors: {
    scarf: '#eab308', // golden pharaoh collar!
  },
  extras: [
    {
      bone: 'head',
      primitives: [
        // Linen mummy head bandage wraps + Golden Nemes cobra crest!
        { shape: 'torus', pos: [0, 2.8, 0.4], size: [7.9, 1.35, 7.9], rot: [0.12, 0, 0.08], color: '#ede4cf' },
        { shape: 'torus', pos: [0, -1.6, 0.6], size: [7.5, 1.25, 7.5], rot: [-0.08, 0, -0.08], color: '#e2d7be' },
        { shape: 'box', pos: [0, 6.2, 5.8], size: [2.2, 3.0, 1.8], color: '#eab308' },
        { shape: 'ellipsoid', pos: [0, 6.8, 7.3], size: [1.3, 1.5, 1.1], color: '#22d3ee', shade: 'flat' },
      ],
    },
    {
      bone: 'chest',
      primitives: [
        { shape: 'torus', pos: [0, -0.8, 0.2], size: [6.2, 1.25, 6.2], rot: [0.1, 0, -0.12], color: '#ede4cf' },
      ],
    },
  ],
};

const PHARAOH_OBELISK_PROP: RigDecorPropSpec = {
  id: 'craft:krafteers:obelisk',
  name: 'Ancient Tomb Obelisk',
  group: 'game',
  tilesW: 2,
  tilesD: 2,
  frameW: 44,
  frameH: 58,
  dirs: 4,
  baseY: 50,
  solidMask: 15,
  primitives: [
    { shape: 'box', pos: [0, 3.0, 0], size: [13.5, 3.0, 13.5], color: '#d97706' },
    { shape: 'box', pos: [0, 8.0, 0], size: [10.5, 2.5, 10.5], color: '#f59e0b' },
    { shape: 'box', pos: [0, 22.5, 0], size: [6.8, 12.5, 6.8], color: '#fbbf24' },
    { shape: 'cone', pos: [0, 39.5, 0], size: [7.6, 9.5, 7.6], color: '#eab308' },
    // Glowing turquoise tomb core rune!
    { shape: 'ellipsoid', pos: [0, 22.0, 6.9], size: [2.6, 5.2, 1.2], color: '#06b6d4', shade: 'flat', outline: false },
  ],
};

const BALLISTA_TURRET_PROP: RigDecorPropSpec = {
  id: 'craft:krafteers:ballista',
  name: ' Twin-Arm Defense Ballista',
  group: 'game',
  tilesW: 2,
  tilesD: 2,
  frameW: 46,
  frameH: 52,
  dirs: 4,
  baseY: 44,
  solidMask: 15,
  primitives: [
    // Reinforced stone & timber bastion base
    { shape: 'cylinder', pos: [0, 5.0, 0], size: [13.0, 10.0, 13.0], color: '#64748b' },
    { shape: 'cylinder', pos: [0, 12.0, 0], size: [9.5, 6.0, 9.5], color: '#b45309' },
    // Rotating crossbow stock & twin prod arms
    { shape: 'box', pos: [0, 18.5, 2.0], size: [3.2, 2.6, 11.5], color: '#d97706' },
    { shape: 'box', pos: [0, 19.2, 8.5], size: [13.5, 1.8, 2.2], color: '#475569' },
    // Loaded glowing-tipped bolt!
    { shape: 'cylinder', pos: [0, 20.8, 5.5], size: [1.1, 14.0, 1.1], rot: [Math.PI * 0.5, 0, 0], color: '#e2e8f0' },
    { shape: 'cone', pos: [0, 20.8, 13.5], size: [2.2, 4.5, 2.2], rot: [Math.PI * 0.5, 0, 0], color: '#ef4444' },
  ],
};

const FORTRESS_WALL_PROP: RigDecorPropSpec = {
  id: 'craft:krafteers:wall',
  name: 'Reinforced Bastion Wall',
  group: 'game',
  tilesW: 1,
  tilesD: 1,
  frameW: 40,
  frameH: 46,
  dirs: 4,
  baseY: 39,
  solidMask: 1,
  primitives: [
    { shape: 'box', pos: [0, 10.5, 0], size: [11.5, 10.5, 9.5], color: '#94a3b8' },
    { shape: 'box', pos: [0, 21.5, 0], size: [12.5, 2.4, 10.5], color: '#cbd5e1' },
    { shape: 'cylinder', pos: [-9.2, 13.0, 7.5], size: [3.2, 26.0, 3.2], color: '#b45309' },
    { shape: 'cylinder', pos: [9.2, 13.0, 7.5], size: [3.2, 26.0, 3.2], color: '#b45309' },
  ],
};

const STYLIZED_TREE_PROP: RigDecorPropSpec = {
  id: 'craft:krafteers:tree',
  name: 'Lush Island Canopy Tree',
  group: 'nature',
  tilesW: 1,
  tilesD: 1,
  frameW: 46,
  frameH: 58,
  dirs: 1,
  baseY: 50,
  solidMask: 1,
  primitives: [
    { shape: 'cylinder', pos: [0, 9.0, 0], size: [3.8, 18.0, 3.8], color: '#92400e' },
    { shape: 'ellipsoid', pos: [-6.5, 23.0, 2.0], size: [9.5, 8.2, 9.0], color: '#16a34a' },
    { shape: 'ellipsoid', pos: [6.8, 24.0, 1.5], size: [9.2, 8.0, 8.8], color: '#22c55e' },
    { shape: 'ellipsoid', pos: [0, 31.0, 0], size: [11.2, 10.2, 10.8], color: '#4ade80' },
  ],
};

const EXPLORER_PICKAXE_COSMETIC: RigCosmeticSpec = {
  id: 'craft:krafteers:pickaxe',
  name: 'Golden Steel Pickaxe',
  slot: 'hand',
  socket: 'handR',
  rot: [1.15, 0, 0],
  primitives: [
    // Handle extending forward from the right hand (+Z after rotX)
    { shape: 'cylinder', pos: [0, 4.8, 0], size: [1.05, 13.0, 1.05], color: '#92400e' },
    { shape: 'box', pos: [0, 10.2, 0], size: [2.2, 1.8, 2.2], color: '#eab308' },
    // Curved double pickaxe blades sweeping along Z
    { shape: 'cone', pos: [0, 10.0, 5.0], size: [1.5, 4.6, 1.5], rot: [Math.PI * 0.52, 0, 0], color: '#38bdf8' },
    { shape: 'cone', pos: [0, 10.0, -5.0], size: [1.5, 4.6, 1.5], rot: [-Math.PI * 0.52, 0, 0], color: '#38bdf8' },
  ],
};

const EXPLORER_TORCH_COSMETIC: RigCosmeticSpec = {
  id: 'craft:krafteers:torch',
  name: 'Expedition Brazier Torch',
  slot: 'hand',
  socket: 'handL',
  rot: [1.65, 0, -0.25],
  primitives: [
    { shape: 'cylinder', pos: [0, 4.2, 0], size: [1.05, 10.5, 1.05], color: '#78350f' },
    { shape: 'cylinder', pos: [0, 9.0, 0], size: [2.1, 2.6, 2.1], color: '#475569' },
    { shape: 'ellipsoid', pos: [0, 12.0, 0], size: [3.0, 4.2, 3.0], color: '#f97316', shade: 'flat', outline: false },
    { shape: 'ellipsoid', pos: [0, 12.8, 0], size: [1.8, 2.6, 1.8], color: '#fde047', shade: 'flat', outline: false },
  ],
};

const KRAFTEERS_SWING_CLIP: RigClip = {
  id: 'craft:krafteers:swing',
  name: 'Mine / Chop Swing',
  durationMs: 480,
  fps: 8,
  dirs: 16,
  loop: true,
  keyframes: [
    { at: 0.0, ease: 'easeOut', bones: { chest: { rot: [-0.18, 0, 0] } }, reach: { armR: { target: [-4.5, 8.5, 2.0] } } },
    { at: 0.45, ease: 'easeInOut', bones: { chest: { rot: [0.28, 0, 0] } }, reach: { armR: { target: [-2.0, -4.5, 10.5] } } },
    { at: 1.0, ease: 'easeOut', bones: { chest: { rot: [-0.18, 0, 0] } }, reach: { armR: { target: [-4.5, 8.5, 2.0] } } },
  ],
};

const KRAFTEERS_SHAMBLE_CLIP: RigClip = {
  id: 'craft:krafteers:shamble',
  name: 'Mummy Raid Shamble',
  durationMs: 800,
  fps: 6,
  dirs: 16,
  loop: true,
  keyframes: [
    {
      at: 0.0,
      bones: { chest: { rot: [0.26, 0, -0.1] }, head: { rot: [0.12, 0, 0.14] }, legL: { rot: [-0.45, 0, 0] }, legR: { rot: [0.45, 0, 0] } },
      reach: { armL: { target: [4.2, -0.5, 10.5] }, armR: { target: [-4.2, -1.2, 9.8] } },
    },
    {
      at: 0.5,
      bones: { chest: { rot: [0.3, 0, 0.1] }, head: { rot: [0.15, 0, -0.14] }, legL: { rot: [0.45, 0, 0] }, legR: { rot: [-0.45, 0, 0] } },
      reach: { armL: { target: [4.2, -1.2, 9.8] }, armR: { target: [-4.2, -0.5, 10.5] } },
    },
  ],
};

export const KRAFTEERS_PRESETS = {
  explorerBody: KRAFTEERS_EXPLORER,
  tombMummyBody: KRAFTEERS_TOMB_MUMMY,
  cosmetics: {
    goldenPickaxe: EXPLORER_PICKAXE_COSMETIC,
    expeditionTorch: EXPLORER_TORCH_COSMETIC,
  },
  clips: {
    swing: KRAFTEERS_SWING_CLIP,
    shamble: KRAFTEERS_SHAMBLE_CLIP,
  },
  props: {
    pharaohObelisk: PHARAOH_OBELISK_PROP,
    ballistaTurret: BALLISTA_TURRET_PROP,
    fortressWall: FORTRESS_WALL_PROP,
    stylizedTree: STYLIZED_TREE_PROP,
  },
} as const;
