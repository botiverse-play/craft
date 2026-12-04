// Pure-TypeScript 3D -> 2D Pixel Character & Cosmetic Rasterizer (`engine/rig-render.ts`).
// Zero DOM, zero Three.js, zero Phaser — runs in ~0.4 ms/frame on CPU with analytical raycasting,
// supersampling, Deck's authentic 2D crescent shading, per-body eye stamps, and selective colored outlines.

import {
  BUILTIN_ANIM_FRAMES,
  RIG_CELL_SIZE,
  RIG_CAMERA_GROUND_Y,
  RIG_COS_E,
  RIG_SIN_E,
  createRigState,
  evaluateBuiltinPose,
  evaluateRigClip,
  projectSocket2D,
  mat4Compose,
  mat4Mul,
  quatFromEuler,
  rigClipFrameCount,
  type RigBodyKey,
  type RigBodySpec,
  type RigClip,
  type RigCosmeticSpec,
  type RigDecorPropSpec,
  type RigEyeMode,
  type RigPoseState,
} from './rig.ts';
import {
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
  addDeclarativePrimitives,
  buildBodyPrimitives,
  derivePixelRamp,
  evalSurfaceMark,
  intersectPrimLocal,
  mixRgb,
  parseHexRgb,
  type EyeStampDef,
  type MaterialDef,
  type Ramp4,
  type RenderPrim,
  type RenderProjection,
  type Rgb,
  type RigLookColors,
} from './rig-render-geom.ts';
export { derivePixelRamp, parseHexRgb, type Ramp4, type Rgb, type RigLookColors };

export interface RenderedRigCell {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
}

export interface CompiledRigStrip {
  readonly width: number;
  readonly height: number;
  readonly frames: number;
  readonly cellSize: number;
  readonly rgba: Uint8ClampedArray;
}

// ---- Material Ramps & Color Derivation (matching `looks.js` & `palette.js`) ----

export const DEFAULT_RIG_COLORS: RigLookColors = {
  fur: { fur: [138, 90, 59], shade: [107, 67, 41] },
  belly: [241, 220, 184],
  scarf: [255, 107, 74],
};

function makeFurRamp(fur: { readonly fur: Rgb; readonly shade: Rgb }): Ramp4 {
  return [
    mixRgb(fur.fur, [255, 236, 200], 0.26),
    fur.fur,
    fur.shade,
    mixRgb(fur.shade, [34, 18, 34], 0.6),
  ];
}

function makeCreamRamp(c: Rgb): Ramp4 {
  return [
    mixRgb(c, [255, 250, 235], 0.6),
    c,
    mixRgb(c, [150, 100, 60], 0.3),
    mixRgb(c, [80, 40, 10], 0.5),
  ];
}

function makeScarfRamp(c: Rgb): Ramp4 {
  return [
    mixRgb(c, [255, 255, 235], 0.35),
    c,
    mixRgb(c, [150, 40, 70], 0.28),
    mixRgb(c, [90, 20, 50], 0.55),
  ];
}

function buildPaletteTable(colors: RigLookColors): MaterialDef[] {
  const F = makeFurRamp(colors.fur);
  const C = makeCreamRamp(colors.belly);
  const S = colors.scarf ? makeScarfRamp(colors.scarf) : makeScarfRamp([255, 107, 74]);
  const table: MaterialDef[] = new Array(256);
  table[MAT_FUR] = { ramp: F, w: 1, ol: true };
  table[MAT_CREAM] = { ramp: C, w: 1, ol: true };
  table[MAT_SCARF] = { ramp: S, w: 1.5, ol: true };
  table[MAT_EYE] = { fixed: [46, 32, 56], w: 4.5, ol: true };
  table[MAT_EYEHI] = { fixed: [255, 255, 255], w: 8, ol: true };
  table[MAT_SHINE] = { fixed: [122, 104, 160], w: 3, ol: true };
  table[MAT_BLUSH] = { fixed: [247, 148, 158], w: 2.2, ol: true };
  table[MAT_NOSE] = { fixed: F[3], w: 5.5, ol: true };
  table[MAT_EARIN] = { ramp: F, shift: 1, w: 2, ol: true };
  table[MAT_FEET] = { ramp: F, shift: 1, w: 1, ol: true };
  table[MAT_PAD] = { ramp: C, w: 2, ol: true };
  table[MAT_MOUTH] = { fixed: F[3], w: 3, ol: true };
  table[MAT_YFUR] = { ramp: [[255, 236, 150], [252, 205, 84], [232, 163, 48], [150, 92, 28]], w: 1, ol: true };
  table[MAT_CATNOSE] = { fixed: [240, 128, 150], w: 5.5, ol: true };
  table[MAT_CATEAR] = { fixed: [247, 172, 182], w: 2, ol: true };
  table[MAT_CATEYE] = { fixed: [52, 84, 178], w: 4.5, ol: true };
  table[MAT_MWHITE] = { ramp: [C[1], C[1], C[1], C[3]], line: [84, 52, 36], w: 1, ol: true };
  table[MAT_MFUR] = { ramp: [F[1], F[1], F[1], F[3]], w: 1, ol: true };
  table[MAT_FOAM] = { fixed: [236, 250, 255], w: 3, ol: false };
  return table;
}

// ---- Rasterizer + Deck Pixelate Post-Processing (`shade2d`, `stampEyes`, inner lines, silhouette outline) ----

function rasterizePrimitives(
  prims: readonly RenderPrim[],
  palette: readonly MaterialDef[],
  opts: {
    cellSize: number;
    width?: number;
    height?: number;
    groundY?: number;
    cosE?: number;
    sinE?: number;
    ss: number;
    water: number;
    eyes?: EyeStampDef;
    eyeMode?: RigEyeMode;
  },
): RenderedRigCell {
  const nw = opts.width ?? opts.cellSize;
  const nh = opts.height ?? opts.cellSize;
  const ss = opts.ss;
  const W = nw * ss;
  const H = nh * ss;
  const totalSS = W * H;
  const groundY = opts.groundY ?? RIG_CAMERA_GROUND_Y;
  const cosE = opts.cosE ?? RIG_COS_E;
  const sinE = opts.sinE ?? RIG_SIN_E;

  const ssMat = new Uint8Array(totalSS);
  const ssGrp = new Uint8Array(totalSS);
  const ssTau = new Float32Array(totalSS).fill(-1e9);

  // Camera ray direction pointing toward camera: D = (0, sinE, cosE)
  const wdy = sinE, wdz = cosE;

  for (let pi = 0; pi < prims.length; pi++) {
    const pr = prims[pi];
    const m = pr.invWorld;
    // Transform constant ray direction D into primitive local space once per primitive!
    const ldx = m[4] * wdy + m[8] * wdz;
    const ldy = m[5] * wdy + m[9] * wdz;
    const ldz = m[6] * wdy + m[10] * wdz;

    for (let py = pr.minY; py <= pr.maxY; py++) {
      const sy = groundY - (py + 0.5) / ss;
      const woy = sy * cosE;
      const woz = -sy * sinE;
      const baseRow = py * W;
      // Pre-evaluate Y & Z contributions to local origin
      const loyBase = m[4] * woy + m[8] * woz + m[12];
      const lmyBase = m[5] * woy + m[9] * woz + m[13];
      const lnzBase = m[6] * woy + m[10] * woz + m[14];

      for (let px = pr.minX; px <= pr.maxX; px++) {
        const wox = (px + 0.5) / ss - nw * 0.5;
        const lox = m[0] * wox + loyBase;
        const loy = m[1] * wox + lmyBase;
        const loz = m[2] * wox + lnzBase;

        const tau = intersectPrimLocal(pr, lox, loy, loz, ldx, ldy, ldz);
        if (tau <= -1e8) continue;
        const idx = baseRow + px;
        if (tau <= ssTau[idx]) continue;

        if (!pr.dry && opts.water > -1e3) {
          const hitWorldY = woy + tau * wdy;
          if (hitWorldY < opts.water) continue;
        }
        ssTau[idx] = tau;
        ssMat[idx] = (pr.headMark || pr.torsoMark)
          ? evalSurfaceMark(pr, lox + tau * ldx, loy + tau * ldy, loz + tau * ldz)
          : pr.mat;
        ssGrp[idx] = pr.grp;
      }
    }
  }

  // Downsample ss x ss -> nw x nh using weighted material voting (identical to `pixelate.js`)
  const pxCount = nw * nh;
  const mat = new Uint8Array(pxCount);
  const grp = new Uint8Array(pxCount);
  const band = new Uint8Array(pxCount).fill(1);
  const dep = new Float32Array(pxCount).fill(1e9);
  const wt = new Float32Array(256);
  const gc = new Uint16Array(256);

  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      let empty = 0, best = 0, bw = 0, tot = 0;
      const y0 = y * ss, x0 = x * ss;
      for (let sy = 0; sy < ss; sy++) {
        const row = (y0 + sy) * W + x0;
        for (let sx = 0; sx < ss; sx++) {
          const m = ssMat[row + sx];
          if (m === 0) { empty++; continue; }
          const w = palette[m]?.w ?? 1;
          wt[m] += w;
          tot += w;
          if (wt[m] > bw) { bw = wt[m]; best = m; }
        }
      }
      for (let sy = 0; sy < ss; sy++) {
        const row = (y0 + sy) * W + x0;
        for (let sx = 0; sx < ss; sx++) wt[ssMat[row + sx]] = 0;
      }
      if (best === 0 || tot < empty) continue;

      let bestTau = -1e9, gBest = 0, gg = 0;
      for (let sy = 0; sy < ss; sy++) {
        const row = (y0 + sy) * W + x0;
        for (let sx = 0; sx < ss; sx++) {
          const i = row + sx;
          if (ssMat[i] !== best) continue;
          const g = ssGrp[i];
          if (++gc[g] > gg) { gg = gc[g]; gBest = g; }
          if (ssTau[i] > bestTau) bestTau = ssTau[i];
        }
      }
      for (let sy = 0; sy < ss; sy++) {
        const row = (y0 + sy) * W + x0;
        for (let sx = 0; sx < ss; sx++) gc[ssGrp[row + sx]] = 0;
      }

      const k = y * nw + x;
      mat[k] = best;
      grp[k] = gBest;
      // Convert frontness tau into pixelate.js depth units (smaller = nearer, 4 units per px)
      dep[k] = (60 - bestTau) * 4;
    }
  }

  // Smooth single-pixel notches/bumps
  if (!opts.eyes?.rough) {
    for (let pass = 0; pass < 2; pass++) {
      const m0 = mat.slice();
      for (let y = 0; y < nh; y++) {
        for (let x = 0; x < nw; x++) {
          const k = y * nw + x;
          const nbs: number[] = [];
          if (x + 1 < nw && m0[k + 1] && m0[k + 1] !== MAT_FOAM) nbs.push(k + 1);
          if (x > 0 && m0[k - 1] && m0[k - 1] !== MAT_FOAM) nbs.push(k - 1);
          if (y + 1 < nh && m0[k + nw] && m0[k + nw] !== MAT_FOAM) nbs.push(k + nw);
          if (y > 0 && m0[k - nw] && m0[k - nw] !== MAT_FOAM) nbs.push(k - nw);
          if (!m0[k] && nbs.length >= 3) {
            const pick = nbs[0];
            mat[k] = m0[pick];
            grp[k] = grp[pick];
            dep[k] = dep[pick];
          } else if (m0[k] && m0[k] !== MAT_FOAM && nbs.length <= 1 && pass === 0) {
            mat[k] = 0;
            dep[k] = 1e9;
          }
        }
      }
    }
  }

  // Crisp per-body eye stamping (handles open, happy ^ ^, shut - -, squeeze > <)
  if (opts.eyes) {
    stampRigEyes(nw, nh, mat, band, grp, dep, opts.eyes, opts.eyeMode ?? 'open');
  }

  // 2D connected-patch crescent shading (`pixelate.js` `shade2d`)
  shade2dRig(nw, nh, mat, band, grp, dep, palette, !!opts.eyes?.seams);

  // Fill base RGBA colors
  const rgba = new Uint8ClampedArray(pxCount * 4);
  const setPx = (k: number, c: Rgb) => {
    const o = k * 4;
    rgba[o] = c[0]; rgba[o + 1] = c[1]; rgba[o + 2] = c[2]; rgba[o + 3] = 255;
  };
  const lineOf = (m: MaterialDef): Rgb => m.line ?? (m.ramp ? m.ramp[3] : palette[MAT_FUR].ramp![3]);
  const colorOf = (m: MaterialDef, b: number): Rgb =>
    m.ramp ? m.ramp[Math.min(3, b + (m.shift ?? 0))] : (m.fixed ?? [46, 32, 56]);

  for (let k = 0; k < pxCount; k++) {
    if (mat[k] && palette[mat[k]]) setPx(k, colorOf(palette[mat[k]], band[k]));
  }

  // Depth-stepped inner group lines (gap = 1.6 px = 6.4 depth units)
  const gap = 1.6 * 4;
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const k = y * nw + x;
      const mk = mat[k];
      if (!mk || !palette[mk]?.ol) continue;
      let front = -1;
      const nbs = [x + 1 < nw ? k + 1 : -1, x > 0 ? k - 1 : -1, y + 1 < nh ? k + nw : -1, y > 0 ? k - nw : -1];
      for (let q = 0; q < 4; q++) {
        const j = nbs[q];
        if (j < 0 || !mat[j] || grp[j] === grp[k] || !palette[mat[j]]?.ol) continue;
        if (dep[j] + gap < dep[k] && (front < 0 || dep[j] < dep[front])) front = j;
      }
      if (front >= 0) setPx(k, lineOf(palette[mat[front]]));
    }
  }

  // 4-connected selective colored 1-px silhouette outline
  const out = rgba.slice();
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const k = y * nw + x;
      if (mat[k]) continue;
      let near = -1;
      const nbs = [x + 1 < nw ? k + 1 : -1, x > 0 ? k - 1 : -1, y + 1 < nh ? k + nw : -1, y > 0 ? k - nw : -1];
      for (let q = 0; q < 4; q++) {
        const j = nbs[q];
        if (j < 0 || !mat[j] || !palette[mat[j]]?.ol) continue;
        if (near < 0 || dep[j] < dep[near]) near = j;
      }
      if (near >= 0) {
        const c = lineOf(palette[mat[near]]);
        const o = k * 4;
        out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
      }
    }
  }

  return { width: nw, height: nh, rgba: out };
}

function shade2dRig(
  nw: number,
  nh: number,
  mat: Uint8Array,
  band: Uint8Array,
  grp: Uint8Array,
  dep: Float32Array,
  palette: readonly MaterialDef[],
  seams: boolean,
): void {
  const pxCount = nw * nh;
  const comp = new Int32Array(pxCount).fill(-1);
  const boxes: Array<{ cx: number; cy: number; h: number }> = [];
  for (let k0 = 0; k0 < pxCount; k0++) {
    if (!mat[k0] || comp[k0] >= 0) continue;
    const id = boxes.length;
    const st = [k0];
    comp[k0] = id;
    let x0 = nw, y0 = nh, x1 = -1, y1 = -1;
    while (st.length) {
      const k = st.pop()!;
      const x = k % nw, y = (k / nw) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const nbs = [x + 1 < nw ? k + 1 : -1, x > 0 ? k - 1 : -1, y + 1 < nh ? k + nw : -1, y > 0 ? k - nw : -1];
      for (let q = 0; q < 4; q++) {
        const j = nbs[q];
        if (j >= 0 && comp[j] < 0 && mat[j] === mat[k0] && grp[j] === grp[k0]) {
          comp[j] = id;
          st.push(j);
        }
      }
    }
    boxes.push({ cx: (x0 + x1 + 1) * 0.5, cy: (y0 + y1 + 1) * 0.5, h: y1 - y0 + 1 });
  }

  const inside = (k: number, x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= nw || y >= nh) return false;
    const j = y * nw + x;
    if (!mat[j]) return false;
    return comp[j] === comp[k] || dep[j] + 4 < dep[k] || (seams && grp[j] === grp[k] && Math.abs(dep[j] - dep[k]) <= 4);
  };

  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const k = y * nw + x;
      const m = mat[k];
      if (!m || !palette[m]?.ramp) continue;
      const b = boxes[comp[k]];
      let i = 1;
      if (!inside(k, x, y + 2) || !inside(k, x + 1, y + 1) || !inside(k, x + 2, y + 1)) i = 2;
      else if (x + 0.5 < b.cx && y + 0.5 < b.cy - b.h * 0.15 && inside(k, x - 1, y - 1) && (!inside(k, x - 2, y - 1) || !inside(k, x - 1, y - 2) || !inside(k, x - 2, y - 2))) i = 0;
      band[k] = i;
    }
  }
}

function stampRigEyes(
  nw: number,
  nh: number,
  mat: Uint8Array,
  band: Uint8Array,
  grp: Uint8Array,
  dep: Float32Array,
  eyes: EyeStampDef,
  eyeMode: RigEyeMode,
): void {
  const pxCount = nw * nh;
  const isEye = (m: number) => m === MAT_EYE || m === MAT_EYEHI || m === MAT_SHINE || m === MAT_CATEYE || (eyes.stampEye !== undefined && m === eyes.stampEye);
  const seen = new Uint8Array(pxCount);
  const found: Array<{ px: number[]; x0: number; x1: number; y0: number; y1: number; d: number }> = [];

  for (let k0 = 0; k0 < pxCount; k0++) {
    if (!isEye(mat[k0]) || seen[k0]) continue;
    const st = [k0], px: number[] = [];
    seen[k0] = 1;
    let x0 = nw, x1 = -1, y0 = nh, y1 = -1, d = 1e9;
    while (st.length) {
      const k = st.pop()!;
      const x = k % nw, y = (k / nw) | 0;
      px.push(k);
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (dep[k] < d) d = dep[k];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= nw || Y >= nh) continue;
          const j = Y * nw + X;
          if (!seen[j] && isEye(mat[j])) { seen[j] = 1; st.push(j); }
        }
      }
    }
    found.push({ px, x0, x1, y0, y1, d });
  }
  if (!found.length) return;

  let hx = 0, hn = 0;
  for (let k = 0; k < pxCount; k++) if (grp[k] === GRP.head) { hx += k % nw; hn++; }
  hx = hn ? hx / hn : nw * 0.5;

  const squint = eyeMode === 'open' ? '' : eyeMode;
  const stampMat: Record<string, number> = {
    E: eyes.stampEye ?? MAT_EYE,
    H: MAT_EYEHI,
    S: MAT_SHINE,
  };

  for (const e of found) {
    const w = e.x1 - e.x0 + 1;
    const cx = (e.x0 + e.x1 + 1) * 0.5;
    const cy = (e.y0 + e.y1 + 1) * 0.5;
    const isProfile = found.length === 1 && Math.abs(cx - hx) > 2.0;

    let st: readonly string[];
    if (squint === 'happy') st = isProfile ? (cx < hx ? ['.E', 'E.'] : ['E.', '.E']) : ['.E.', 'E.E'];
    else if (squint === 'shut') st = isProfile ? ['EE'] : ['EEE'];
    else if (squint === 'squeeze') st = isProfile ? (cx < hx ? ['.E', 'E.', '.E'] : ['E.', '.E', 'E.']) : (cx < hx ? ['E.', '.E', 'E.'] : ['.E', 'E.', '.E']);
    else st = w >= eyes.front[0].length ? eyes.front : eyes.side;

    // Fill behind eye with surrounding face material
    const counts = new Map<number, number>();
    for (let y = e.y0 - 1; y <= e.y1 + 1; y++) {
      for (let x = e.x0 - 1; x <= e.x1 + 1; x++) {
        if (x < 0 || y < 0 || x >= nw || y >= nh) continue;
        const j = y * nw + x;
        if (mat[j] && !isEye(mat[j])) {
          const key = mat[j] * 256 + grp[j];
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
    }
    let bestKey = MAT_CREAM * 256 + GRP.head, bestCnt = -1;
    for (const [k, cnt] of counts) if (cnt > bestCnt) { bestCnt = cnt; bestKey = k; }
    const fm = bestKey >> 8, fg = bestKey & 255;
    for (const k of e.px) { mat[k] = fm; grp[k] = fg; band[k] = 1; }

    const sw = st[0].length, sh = st.length;
    const X0 = Math.round(cx - sw * 0.5), Y0 = Math.round(cy - sh * 0.5);
    for (let r = 0; r < sh; r++) {
      for (let c = 0; c < sw; c++) {
        const ch = st[r][c];
        if (ch === '.') continue;
        const X = X0 + c, Y = Y0 + r;
        if (X < 0 || Y < 0 || X >= nw || Y >= nh) continue;
        const j = Y * nw + X;
        mat[j] = stampMat[ch] ?? MAT_EYE;
        band[j] = 1;
        dep[j] = Math.min(dep[j], e.d);
      }
    }
  }
}

// ---- Public Pure-TS Render APIs ----

function resolveEyeStamp(body: RigBodySpec, palette: MaterialDef[]): EyeStampDef {
  let base: EyeStampDef;
  if (body.customEyeStyle === 'otter') base = BODY_EYES.B;
  else if (body.customEyeStyle === 'big') base = BODY_EYES.C;
  else if (body.customEyeStyle === 'cat') base = BODY_EYES.K;
  else if (body.customEyeStyle === 'dot') base = { front: ['HE', 'EE'], side: ['HE', 'EE'] };
  else if (body.customEyeStyle === 'blue') base = BODY_EYES.G;
  else base = BODY_EYES[body.key] ?? BODY_EYES.B;

  if (body.customColors?.eye) {
    palette[252] = { fixed: parseHexRgb(body.customColors.eye), w: 4.5, ol: true };
    return { ...base, stampEye: 252 };
  }
  return base;
}

/** Render any posed `RigPoseState` (+ look colors & optional 3D cosmetics) to a crisp 32x32 RGBA pixel cell. */
export function renderRigPose(
  state: RigPoseState,
  opts?: {
    colors?: RigLookColors;
    cosmetics?: readonly RigCosmeticSpec[];
    cellSize?: number;
    ss?: number;
  },
): RenderedRigCell {
  const cellSize = opts?.cellSize ?? RIG_CELL_SIZE;
  const ss = opts?.ss ?? 2;
  const colors = opts?.colors ?? DEFAULT_RIG_COLORS;
  const cosmetics = opts?.cosmetics ?? [];
  const palette = buildPaletteTable(colors);
  const prims = buildBodyPrimitives(state, colors, cosmetics, palette, cellSize, ss);
  const eyes = resolveEyeStamp(state.body, palette);
  const cell = rasterizePrimitives(prims, palette, {
    cellSize,
    ss,
    water: state.water,
    eyes,
    eyeMode: state.eyeMode,
  });
  const pixelCosmetics = cosmetics.filter((c) => c.pixels && !c.primitives?.length);
  if (!pixelCosmetics.length) return cell;
  const dir16 = Math.round(((((state.yaw / (Math.PI * 2)) % 1) + 1) % 1) * 16) & 15;
  const scale = cellSize / RIG_CELL_SIZE;
  const out = new Uint8ClampedArray(cell.rgba);
  for (const cos of pixelCosmetics) {
    const sock = projectSocket2D(state, cos.socket);
    if (!sock.visible) continue;
    const cosCell = renderCosmeticSprite(cos, dir16, { size: 24, ss });
    compositeSpriteRgba(out, cellSize, cellSize, cosCell, sock.x * scale, sock.y * scale, sock.behind);
  }
  return { width: cellSize, height: cellSize, rgba: out };
}

/** Lazily compile an entire declarative `RigClip` into a horizontal 32x32 RGBA sprite strip for `(body, look, dir16)`. */
export function renderRigClipStrip(
  bodyOrKey: RigBodyKey | RigBodySpec,
  clip: RigClip,
  dir16 = 0,
  opts?: {
    colors?: RigLookColors;
    cosmetics?: readonly RigCosmeticSpec[];
    cellSize?: number;
    ss?: number;
  },
): CompiledRigStrip {
  const cellSize = opts?.cellSize ?? RIG_CELL_SIZE;
  const frames = rigClipFrameCount(clip);
  const width = frames * cellSize;
  const rgba = new Uint8ClampedArray(width * cellSize * 4);
  for (let f = 0; f < frames; f++) {
    const tNorm = clip.loop ? f / frames : frames > 1 ? f / (frames - 1) : 0;
    const state = evaluateRigClip(bodyOrKey, clip, tNorm, dir16);
    const cell = renderRigPose(state, opts);
    for (let y = 0; y < cellSize; y++) {
      const srcOff = y * cellSize * 4;
      const dstOff = (y * width + f * cellSize) * 4;
      rgba.set(cell.rgba.subarray(srcOff, srcOff + cellSize * 4), dstOff);
    }
  }
  return { width, height: cellSize, frames, cellSize, rgba };
}

/** Lazily compile all frames of a built-in animation (`idle`, `walk`, `run`, `swim`, `sit`, ...) for a custom body at `dir16`. */
export function renderBodyAnimStrip(
  bodyOrKey: RigBodyKey | RigBodySpec,
  anim: string,
  dir16 = 0,
  opts?: {
    colors?: RigLookColors;
    cosmetics?: readonly RigCosmeticSpec[];
    cellSize?: number;
    ss?: number;
  },
): CompiledRigStrip {
  const cellSize = opts?.cellSize ?? RIG_CELL_SIZE;
  const meta = BUILTIN_ANIM_FRAMES[anim] ?? BUILTIN_ANIM_FRAMES.idle;
  const frames = meta.frames;
  const width = frames * cellSize;
  const rgba = new Uint8ClampedArray(width * cellSize * 4);
  for (let f = 0; f < frames; f++) {
    const state = evaluateBuiltinPose(bodyOrKey, anim, f, dir16);
    const cell = renderRigPose(state, opts);
    for (let y = 0; y < cellSize; y++) {
      const srcOff = y * cellSize * 4;
      const dstOff = (y * width + f * cellSize) * 4;
      rgba.set(cell.rgba.subarray(srcOff, srcOff + cellSize * 4), dstOff);
    }
  }
  return { width, height: cellSize, frames, cellSize, rgba };
}

/** Render a standalone declarative cosmetic (either 3D primitives or 2D pixel grid) centered at `(size/2, size/2)`. */
export function renderCosmeticSprite(
  cosmetic: RigCosmeticSpec,
  dir16 = 0,
  opts?: { size?: number; ss?: number },
): RenderedRigCell {
  const size = opts?.size ?? 24;
  if (cosmetic.pixels && !cosmetic.primitives?.length) {
    const px = cosmetic.pixels;
    const d = ((dir16 % 16) + 16) % 16;
    const useBack = d >= 6 && d <= 10 && px.back;
    const useSide = ((d >= 2 && d <= 5) || (d >= 11 && d <= 14)) && px.side;
    const flipX = d >= 11 && d <= 14;
    const grid = useBack ? px.back! : useSide ? px.side! : px.front;

    const rgba = new Uint8ClampedArray(size * size * 4);
    const anchorX = flipX ? px.width - px.anchorX : px.anchorX;
    const ox = Math.round(size * 0.5 - anchorX);
    const oy = Math.round(size * 0.5 - px.anchorY);
    const rgbCache = new Map<string, Rgb>();
    for (const [k, hex] of Object.entries(px.palette)) rgbCache.set(k, parseHexRgb(hex));

    for (let y = 0; y < px.height; y++) {
      const row = grid[y];
      for (let x = 0; x < px.width; x++) {
        const ch = row[flipX ? px.width - 1 - x : x];
        if (ch === '.' || ch === ' ') continue;
        const c = rgbCache.get(ch);
        if (!c) continue;
        const dx = ox + x, dy = oy + y;
        if (dx < 0 || dy < 0 || dx >= size || dy >= size) continue;
        const o = (dy * size + dx) * 4;
        rgba[o] = c[0]; rgba[o + 1] = c[1]; rgba[o + 2] = c[2]; rgba[o + 3] = 255;
      }
    }
    return { width: size, height: size, rgba };
  }

  // Render 3D primitives centered at the virtual ground origin so pixel (size/2, size/2) is the socket origin!
  const ss = opts?.ss ?? 2;
  const palette = buildPaletteTable(DEFAULT_RIG_COLORS);
  const nextMatRef = { id: 180 };
  const colorCache = new Map<string, number>();
  const yaw = ((dir16 & 15) / 16) * Math.PI * 2;
  const sc = cosmetic.scale ?? 1;
  const off = cosmetic.offset ?? [0, 0, 0];
  const r = cosmetic.rot ?? [0, 0, 0];

  // Place socket origin at world Y = (RIG_CAMERA_GROUND_Y - size/2) / RIG_COS_E so it projects to (size/2, size/2)!
  const centerWorldY = (RIG_CAMERA_GROUND_Y - size * 0.5) / RIG_COS_E;
  const rootM = mat4Compose([0, centerWorldY, 0], quatFromEuler(0, yaw, 0, 'XYZ'), [0.93, 0.93, 0.93]);
  const cosLocal = mat4Compose(off, quatFromEuler(r[0], r[1], r[2], 'XYZ'), [sc, sc, sc]);
  const cosWorld = mat4Mul(rootM, cosLocal);

  const prims: RenderPrim[] = [];
  if (cosmetic.primitives?.length) {
    addDeclarativePrimitives(prims, cosWorld, cosmetic.primitives, palette, nextMatRef, colorCache, GRP.cosmetic, size, ss);
  }
  return rasterizePrimitives(prims, palette, { cellSize: size, ss, water: -1e4 });
}

/** Alpha-composite a cosmetic sprite onto a target RGBA buffer at socket pixel `(cx, cy)` (rounded, nearest-neighbor). */
export function compositeSpriteRgba(
  dst: Uint8ClampedArray,
  dstW: number,
  dstH: number,
  src: RenderedRigCell,
  cx: number,
  cy: number,
  behind = false,
): void {
  const ox = Math.round(cx - src.width * 0.5);
  const oy = Math.round(cy - src.height * 0.5);
  for (let y = 0; y < src.height; y++) {
    const ty = oy + y;
    if (ty < 0 || ty >= dstH) continue;
    for (let x = 0; x < src.width; x++) {
      const tx = ox + x;
      if (tx < 0 || tx >= dstW) continue;
      const so = (y * src.width + x) * 4;
      const sa = src.rgba[so + 3];
      if (sa === 0) continue;
      const doff = (ty * dstW + tx) * 4;
      if (behind && dst[doff + 3] > 0) continue;
      dst[doff] = src.rgba[so];
      dst[doff + 1] = src.rgba[so + 1];
      dst[doff + 2] = src.rgba[so + 2];
      dst[doff + 3] = sa;
    }
  }
}

const DECOR_ELEV_RAD = (26 * Math.PI) / 180;
const DECOR_COS_E = Math.cos(DECOR_ELEV_RAD);
const DECOR_SIN_E = Math.sin(DECOR_ELEV_RAD);

/** Render one directional frame (`dir4 ∈ 0..3`) of a declarative `RigDecorPropSpec` (3D primitives or 2D pixel grid). */
export function renderDecorPropSprite(
  spec: RigDecorPropSpec,
  dir4 = 0,
  opts?: { ss?: number },
): RenderedRigCell {
  const w = spec.frameW;
  const h = spec.frameH;
  const d = ((Math.floor(dir4) % 4) + 4) % 4;
  if (spec.pixels && !spec.primitives?.length) {
    const px = spec.pixels;
    const grid = d === 2 && px.back ? px.back : (d === 1 || d === 3) && px.side ? px.side : px.front;
    const flipX = d === 3;
    const rgba = new Uint8ClampedArray(w * h * 4);
    const anchorX = flipX ? px.width - px.anchorX : px.anchorX;
    const ox = Math.round(w * 0.5 - anchorX);
    const oy = Math.round(h - px.height + (px.height - px.anchorY) * 0.5);
    const rgbCache = new Map<string, Rgb>();
    for (const [k, hex] of Object.entries(px.palette)) rgbCache.set(k, parseHexRgb(hex));
    for (let y = 0; y < px.height; y++) {
      const row = grid[y];
      for (let x = 0; x < px.width; x++) {
        const ch = row[flipX ? px.width - 1 - x : x];
        if (ch === '.' || ch === ' ') continue;
        const c = rgbCache.get(ch);
        if (!c) continue;
        const dx = ox + x, dy = oy + y;
        if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
        const o = (dy * w + dx) * 4;
        rgba[o] = c[0]; rgba[o + 1] = c[1]; rgba[o + 2] = c[2]; rgba[o + 3] = 255;
      }
    }
    return { width: w, height: h, rgba };
  }

  const ss = opts?.ss ?? 2;
  const palette = buildPaletteTable(DEFAULT_RIG_COLORS);
  const nextMatRef = { id: 180 };
  const colorCache = new Map<string, number>();
  const yaw = d * Math.PI * 0.5;
  const sc = spec.scale ?? 1;
  const off = spec.offset ?? [0, 0, 0];
  const groundY = Math.max(4, Math.min(h - 2, spec.baseY - 2));
  const proj: RenderProjection = {
    width: w,
    height: h,
    groundY,
    cosE: DECOR_COS_E,
    sinE: DECOR_SIN_E,
  };
  const rootM = mat4Compose([0, 0, 0], quatFromEuler(0, yaw, 0, 'XYZ'), [sc, sc, sc]);
  const offM = mat4Compose(off, [0, 0, 0, 1], [1, 1, 1]);
  const worldM = mat4Mul(rootM, offM);

  const prims: RenderPrim[] = [];
  if (spec.primitives?.length) {
    addDeclarativePrimitives(prims, worldM, spec.primitives, palette, nextMatRef, colorCache, GRP.prop, Math.max(w, h), ss, proj);
  }
  return rasterizePrimitives(prims, palette, {
    cellSize: Math.max(w, h),
    width: w,
    height: h,
    groundY,
    cosE: DECOR_COS_E,
    sinE: DECOR_SIN_E,
    ss,
    water: -1e4,
  });
}

/** Compile a 1-dir or 4-dir declarative `RigDecorPropSpec` into a horizontal `(frameW * dirs) × frameH` RGBA spritesheet. */
export function renderDecorPropSheet(
  spec: RigDecorPropSpec,
  opts?: { ss?: number },
): { readonly width: number; readonly height: number; readonly frameW: number; readonly frameH: number; readonly dirs: 1 | 4; readonly rgba: Uint8ClampedArray } {
  const dirs = spec.dirs;
  const fw = spec.frameW;
  const fh = spec.frameH;
  const width = fw * dirs;
  const rgba = new Uint8ClampedArray(width * fh * 4);
  for (let d = 0; d < dirs; d++) {
    const cell = renderDecorPropSprite(spec, d, opts);
    for (let y = 0; y < fh; y++) {
      const srcOff = y * fw * 4;
      const dstOff = (y * width + d * fw) * 4;
      rgba.set(cell.rgba.subarray(srcOff, srcOff + fw * 4), dstOff);
    }
  }
  return { width, height: fh, frameW: fw, frameH: fh, dirs, rgba };
}

/** Helper for debugging/verification: evaluate rest pose of a built-in or custom body at dir16. */
export function renderBodyRestPreview(bodyOrKey: RigBodyKey | RigBodySpec, dir16 = 0, colors?: RigLookColors): RenderedRigCell {
  const yaw = ((dir16 & 15) / 16) * Math.PI * 2;
  const state = createRigState(bodyOrKey, yaw);
  return renderRigPose(state, { colors });
}
