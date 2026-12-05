// Three.js 2:1 Isometric (`45°/30°`) Offline Mesh, Character, Turret & GLB Sprite Atlas Baker (`@holtjs/craft/three`).
// Complements `@holtjs/craft/hd3d` (zero-dep CPU raytracer) with a full GPU / Headless-WebGL2 polygon & Lathe/Extrude
// baking pipeline aligned 1:1 with `@holtjs/stage/projection` (`Camera25D`).
//
// Zero forced runtime dependencies: pass `import * as THREE from 'three'` into `createThreeBaker(THREE)` / `createThreeKit(THREE)`.
// Reads pixels directly from WebGL (`gl.readPixels` with `premultipliedAlpha: false`), trims empty AABB margins to tight
// pixel silhouettes while shifting `ax/ay` & `anchors` in lockstep, and optionally bakes camera-space normal maps + emissive glow masks!

import {
  writeRgbaToCanvas,
  type MinimalCanvas2D,
  type StageFrameMetaInput,
  type StageSceneTextureHost,
} from './atlas.ts';
import { encodePngRgba, encodePng8Rgba, type PixelSpriteLike, type Rgb } from './pixel.ts';

// ---- Minimal Structural `THREE` Namespace Interface (Zero `@types/three` Required!) ----

export interface ThreeVec2Like {
  x: number;
  y: number;
}

export interface ThreeVec3Like {
  x: number;
  y: number;
  z: number;
  set(x: number, y: number, z: number): this;
  copy(v: ThreeVec3Like): this;
  clone(): ThreeVec3Like;
  sub(v: ThreeVec3Like): this;
  add(v: ThreeVec3Like): this;
  addScaledVector(v: ThreeVec3Like, s: number): this;
  multiplyScalar(s: number): this;
  normalize(): this;
  length(): number;
  dot(v: ThreeVec3Like): number;
  applyMatrix4(m: unknown): this;
  fromBufferAttribute(attr: ThreeBufferAttributeLike, index: number): this;
}

export interface ThreeBox3Like {
  min: ThreeVec3Like;
  max: ThreeVec3Like;
  setFromObject(obj: ThreeObject3DLike): this;
  getSize(target: ThreeVec3Like): ThreeVec3Like;
  getCenter(target: ThreeVec3Like): ThreeVec3Like;
}

export interface ThreeBufferAttributeLike {
  readonly count: number;
  getX(i: number): number;
  getY(i: number): number;
  getZ(i: number): number;
  setX(i: number, x: number): this;
  setY(i: number, y: number): this;
  setZ(i: number, z: number): this;
  setXYZ(i: number, x: number, y: number, z: number): this;
}

export interface ThreeGeometryLike {
  attributes: Record<string, ThreeBufferAttributeLike>;
  index?: { array: ArrayLike<number>; count: number } | null;
  parameters?: Record<string, number>;
  translate(x: number, y: number, z: number): this;
  rotateX(angle: number): this;
  computeVertexNormals(): void;
  deleteAttribute(name: string): unknown;
  setAttribute(name: string, attr: unknown): this;
  setIndex(index: number[]): this;
  dispose?(): void;
}

export interface ThreeObject3DLike {
  parent?: ThreeObject3DLike | null;
  position: ThreeVec3Like;
  rotation: { x: number; y: number; z: number; set(x: number, y: number, z: number): unknown };
  scale: { x: number; y: number; z: number; set(x: number, y: number, z: number): unknown; setScalar(s: number): unknown };
  quaternion: { setFromUnitVectors(from: ThreeVec3Like, to: ThreeVec3Like): unknown };
  matrixWorld: unknown;
  visible: boolean;
  renderOrder?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  isMesh?: boolean;
  geometry?: ThreeGeometryLike;
  material?: unknown;
  add(...children: ThreeObject3DLike[]): this;
  remove(...children: ThreeObject3DLike[]): this;
  updateMatrixWorld(force?: boolean): void;
  getWorldPosition(target: ThreeVec3Like): ThreeVec3Like;
  traverse(cb: (obj: ThreeObject3DLike) => void): void;
}

export interface ThreeOrthographicCameraLike extends ThreeObject3DLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
  near: number;
  far: number;
  up: ThreeVec3Like;
  matrixWorldInverse: unknown;
  lookAt(x: number, y: number, z: number): void;
  updateProjectionMatrix(): void;
}

export interface ThreeDirectionalLightLike extends ThreeObject3DLike {
  target: ThreeObject3DLike;
  shadow: {
    camera: ThreeOrthographicCameraLike;
    mapSize: { set(w: number, h: number): void };
    bias: number;
    normalBias: number;
  };
}

export interface ThreeSceneLike extends ThreeObject3DLike {
  overrideMaterial: unknown;
}

export interface MinimalGlReadContext {
  readonly RGBA: number;
  readonly UNSIGNED_BYTE: number;
  getContextAttributes?(): { premultipliedAlpha?: boolean } | null;
  readPixels(x: number, y: number, width: number, height: number, format: number, type: number, pixels: Uint8Array): void;
}

export interface ThreeWebGLRendererLike {
  domElement?: unknown;
  shadowMap: { enabled: boolean; type: unknown };
  outputColorSpace: unknown;
  setPixelRatio(v: number): void;
  setClearColor(color: number, alpha?: number): void;
  setSize(w: number, h: number, updateStyle?: boolean): void;
  render(scene: ThreeSceneLike, camera: ThreeOrthographicCameraLike): void;
  getContext(): MinimalGlReadContext;
  dispose(): void;
}

export interface ThreeNamespace {
  Vector2: new (x?: number, y?: number) => ThreeVec2Like;
  Vector3: new (x?: number, y?: number, z?: number) => ThreeVec3Like;
  Box3: new () => ThreeBox3Like;
  Group: new () => ThreeObject3DLike;
  Scene: new () => ThreeSceneLike;
  Mesh: new (geometry: ThreeGeometryLike, material?: unknown) => ThreeObject3DLike;
  MeshStandardMaterial: new (params?: Record<string, unknown>) => unknown;
  MeshNormalMaterial: new (params?: Record<string, unknown>) => { dispose?(): void };
  OrthographicCamera: new (left: number, right: number, top: number, bottom: number, near: number, far: number) => ThreeOrthographicCameraLike;
  DirectionalLight: new (color?: number, intensity?: number) => ThreeDirectionalLightLike;
  HemisphereLight: new (skyColor?: number, groundColor?: number, intensity?: number) => ThreeObject3DLike;
  WebGLRenderer: new (params?: Record<string, unknown>) => ThreeWebGLRendererLike;
  BufferGeometry: new () => ThreeGeometryLike;
  Float32BufferAttribute: new (array: number[] | Float32Array, itemSize: number) => unknown;
  BoxGeometry: new (w?: number, h?: number, d?: number, ws?: number, hs?: number, ds?: number) => ThreeGeometryLike;
  CylinderGeometry: new (rt?: number, rb?: number, h?: number, rs?: number) => ThreeGeometryLike;
  ConeGeometry: new (r?: number, h?: number, rs?: number) => ThreeGeometryLike;
  SphereGeometry: new (r?: number, ws?: number, hs?: number, phiStart?: number, phiLength?: number, thetaStart?: number, thetaLength?: number) => ThreeGeometryLike;
  CapsuleGeometry: new (r?: number, len?: number, capSeg?: number, radSeg?: number) => ThreeGeometryLike;
  IcosahedronGeometry: new (r?: number, detail?: number) => ThreeGeometryLike;
  TorusGeometry: new (r?: number, tube?: number, radSeg?: number, tubSeg?: number, arc?: number) => ThreeGeometryLike;
  TubeGeometry: new (path: unknown, tubSeg?: number, r?: number, radSeg?: number, closed?: boolean) => ThreeGeometryLike;
  LatheGeometry: new (points: ThreeVec2Like[], seg?: number) => ThreeGeometryLike;
  ExtrudeGeometry: new (shapes: unknown, opts?: Record<string, unknown>) => ThreeGeometryLike;
  Shape: new () => { moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; closePath(): void };
  CatmullRomCurve3: new (points: ThreeVec3Like[]) => { getPointAt(t: number, target?: ThreeVec3Like): ThreeVec3Like; getTangentAt(t: number): ThreeVec3Like };
  PCFSoftShadowMap?: unknown;
  SRGBColorSpace?: unknown;
  LinearSRGBColorSpace?: unknown;
  NoColorSpace?: unknown;
  FrontSide?: unknown;
  DoubleSide?: unknown;
}

// ---- Public Baker & Atlas Contracts ----

export interface ThreeViewConfig {
  /** Orthographic camera yaw in radians (`Math.PI / 4` = 45° matching `Camera25D`). Default `Math.PI / 4`. */
  readonly yaw?: number;
  /** Orthographic camera pitch/elevation in radians (`Math.PI / 6` = 30° -> exact 2:1 isometric diamonds). Default `Math.PI / 6`. */
  readonly pitch?: number;
  /** Baked sprite pixels per world unit (`2` = 2x supersampled HiDPI sprites drawn at 0.5x in game). Default `2`. */
  readonly scale?: number;
  /** Empty world-unit margin around projected 3D bounds prior to render & outline. Default `6`. */
  readonly pad?: number;
  /** Dark ink silhouette outline radius in baked pixels (`0` disables outline). Default `2.2`. */
  readonly outlinePx?: number;
  /** Dark ink outline RGB `[r, g, b]` (`0..255`). Default `[36, 24, 18]`. */
  readonly outlineColor?: Rgb;
  /** Maximum opacity of the silhouette outline (`0..1`). Default `0.92`. */
  readonly outlineAlpha?: number;
  /** Tightly crop rendered sprites to their non-zero alpha silhouette while shifting `ax/ay` & `anchors` (`40-60%` smaller atlases!). Default `true`. */
  readonly trim?: boolean;
  /** Extra transparent pixel border retained around tight-trimmed silhouettes. Default `1`. */
  readonly trimPadPx?: number;
  /** Bake a companion camera-space normal map (`+X` right, `+Y` up, `+Z` out) for `@holtjs/stage/lighting`. Default `false`. */
  readonly bakeNormals?: boolean;
  /** Bake a companion self-lit emissive glow mask + `emissiveCenter` for night-time flames/lanterns. Default `false`. */
  readonly bakeEmissive?: boolean;
  /** Optional custom `WebGLRenderer` (e.g. headless-gl or shared context) or `{ canvas }` factory. */
  readonly renderer?: ThreeWebGLRendererLike;
  readonly canvas?: unknown;
}

/**
 * Projected 2D socket:
 * - `[x, y]` point
 * - `[x, y, angleRad, zBias]` oriented shaft (`zBias = +1` front of body, `-1` behind body)
 * - `[x, y, angleRad, zBias, ux, uy, vx, vy]` full 2x2 projected 3D->2D basis (`u` = foreshortened shaft, `v` = sheared blade/transverse axis)
 */
export type ThreeProjectedAnchor =
  | readonly [number, number]
  | readonly [number, number, number, number]
  | readonly [number, number, number, number, number, number, number, number];

/** 3D socket input: point `ThreeVec3Like` (`-> [x, y]`), oriented shaft `{ pos, tip, ref? }` (`-> 4-tuple`), or 2x2 basis `{ pos, tip, bladeTip, ref? }` (`-> 8-tuple`). */
export interface ThreeSocketInput {
  /** World-space socket origin (e.g. `rig.handR.getWorldPosition(...)`). */
  readonly pos: ThreeVec3Like;
  /** World-space point along the socket's grip/shaft axis (e.g. `local (0, 0, +10)` transformed by `handR.matrixWorld`). */
  readonly tip: ThreeVec3Like;
  /** Optional world-space point along the perpendicular blade/transverse axis (emits `[ux, uy, vx, vy]` for foreshortening + isometric shear!). */
  readonly bladeTip?: ThreeVec3Like;
  /** Optional world-space depth reference (e.g. `rig.hips` center; defaults to `(0, 0, 0)`). */
  readonly ref?: ThreeVec3Like;
}

export type ThreeAnchorInput = ThreeVec3Like | ThreeSocketInput;

export interface ThreeRenderSpriteOptions {
  readonly yaw?: number;
  readonly pitch?: number;
  readonly bounds?: { minX: number; minY: number; maxX: number; maxY: number } | null;
  readonly anchors?: Readonly<Record<string, ThreeAnchorInput>> | null;
  /** Optional 3D depth-holdout object(s) (e.g. character body when baking held equipment): writes exact 3D depth (`colorWrite: false, depthWrite: true`) so fingers/forearms/torso occlude the weapon per-pixel! */
  readonly holdout?: ThreeObject3DLike | readonly ThreeObject3DLike[] | null;
  /** Whether `holdout` meshes still cast 3D directional shadows onto `object` (`default = true`). */
  readonly holdoutCastShadow?: boolean;
  /** Optional per-render override of `view.outlinePx` (`0` disables silhouette ink outline). */
  readonly outlinePx?: number;
  readonly trim?: boolean;
  readonly bakeNormals?: boolean;
  readonly bakeEmissive?: boolean;
}

export interface ThreeRenderedSprite extends PixelSpriteLike {
  readonly width: number;
  readonly height: number;
  /** Alias matching `nightfall-baker` (`w === width`). */
  readonly w: number;
  /** Alias matching `nightfall-baker` (`h === height`). */
  readonly h: number;
  /** Projected model ground origin `(0, 0, 0)` in frame pixels `[ax, ay]` (automatically shifted when `trim: true`!). */
  readonly ax: readonly [number, number];
  /** Named projected 3D sockets (e.g. `hand`) as `[x, y]` or oriented `[x, y, angleRad, zBias]` (automatically shifted when `trim: true`!). */
  readonly anchors?: Readonly<Record<string, ThreeProjectedAnchor>>;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
  readonly emissiveRgba?: Uint8ClampedArray;
  /** Centroid `[x, y]` in frame pixels of self-lit emissive meshes (flames, lanterns, glowing runes) when `bakeEmissive: true`. */
  readonly emissiveCenter?: readonly [number, number];
  /** Relative self-lit glow intensity (`0..1`) when `bakeEmissive: true`. */
  readonly emissivePower?: number;
  /** Original untrimmed dimensions `[w, h]` before tight alpha silhouette crop. */
  readonly untrimmedSize: readonly [number, number];
  /** Crop offset `[dx, dy]` subtracted from `ax/ay` and `anchors`. */
  readonly trimOffset: readonly [number, number];
}

export interface ThreeStaticModelDef {
  readonly name: string;
  readonly build: () => ThreeObject3DLike;
  readonly yaw?: number;
  readonly trim?: boolean;
  readonly meta?: Readonly<Record<string, unknown>>;
}

export interface ThreeCharacterClipSpec {
  readonly frames: number;
  readonly loop?: boolean;
}

export interface ThreeCharacterModelDef<TRig = Record<string, unknown>> {
  readonly name: string;
  readonly build: () => {
    readonly root: ThreeObject3DLike;
    readonly rig: TRig;
    readonly anchors?: (rig: TRig) => Readonly<Record<string, ThreeAnchorInput>>;
  };
  readonly dirs: number;
  readonly motion?: number;
  readonly clips: Readonly<Record<string, ThreeCharacterClipSpec>>;
  readonly pose: (rig: TRig, clip: string, phase: number, frame: number) => void;
  readonly trim?: boolean;
  readonly meta?: Readonly<Record<string, unknown>>;
}

export type ThreeModelDef<TRig = any> = ThreeStaticModelDef | ThreeCharacterModelDef<TRig>;

export interface ThreeEquipmentToolSpec<TRig = any> {
  /** Frame prefix in the packed atlas (e.g. `'equip/axe'`, `'equip/spear'`, `'equip/torch'`). */
  readonly name: string;
  /** Build the 3D weapon/tool root in socket-local space (grip origin at `(0, 0, 0)`). */
  readonly build: () => ThreeObject3DLike;
  /** Optional socket selector on `rig` (defaults to `(rig) => rig.handR`). */
  readonly attachTo?: (rig: TRig) => ThreeObject3DLike;
  /**
   * Optional per-clip / per-frame grip pose callback invoked after `charDef.pose(rig, clip, phase, frame)`.
   * Allows per-action wrist/carry angles (e.g. spear carried at `38°` in `'walk'` vs leveled `0°` in `'thrust'`).
   */
  readonly grip?: (tool: ThreeObject3DLike, clip: string, phase: number, frame: number, rig: TRig) => void;
  readonly meta?: Readonly<Record<string, unknown>>;
}

export interface ThreeBakeEquipmentOptions {
  /** Extra world-unit frustum reach beyond character bounds for long weapons such as spears/halberds (`default = 18`). */
  readonly reach?: number;
  /** Whether the character body casts 3D directional shadows onto the held weapon (`default = true`). */
  readonly holdoutCastShadow?: boolean;
  /** Optional silhouette ink outline radius override (`default = view.outlinePx`). */
  readonly outlinePx?: number;
  readonly trim?: boolean;
  readonly bakeNormals?: boolean;
  readonly bakeEmissive?: boolean;
}

export interface ThreeBakedItem {
  readonly name: string;
  readonly sprite: ThreeRenderedSprite;
  readonly meta: Readonly<Record<string, unknown>>;
}

export interface ThreeAtlasFrame {
  /** 0-based atlas page index (`0..P-1`, emitted when `pages.length > 1` for `@holtjs/stage@>=0.13.0`). */
  readonly page?: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  readonly anchors?: Readonly<Record<string, ThreeProjectedAnchor>>;
  readonly emissiveCenter?: readonly [number, number];
  readonly emissivePower?: number;
  readonly char?: string;
  readonly clip?: string;
  readonly dir?: number;
  readonly frame?: number;
  readonly frames?: number;
  readonly loop?: boolean;
  readonly [key: string]: unknown;
}

export interface ThreeAtlasJson {
  readonly scale: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly size: readonly [number, number];
  /** Per-page `[width, height]` dimensions when packed across 1 or more texture pages. */
  readonly pageSizes?: ReadonlyArray<readonly [number, number]>;
  readonly frames: Readonly<Record<string, ThreeAtlasFrame>>;
}

export interface ThreePackedAtlasPage extends PixelSpriteLike {
  readonly page: number;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
  readonly emissiveRgba?: Uint8ClampedArray;
  toPng(): Uint8Array;
  toPng8(maxColors?: number): Uint8Array;
  toNormalPng(): Uint8Array | null;
  toEmissivePng(): Uint8Array | null;
}

export interface ThreePackedAtlas extends PixelSpriteLike {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
  readonly emissiveRgba?: Uint8ClampedArray;
  /** All packed texture pages (`pages.length >= 1`; `pages[0]` matches top-level `width`/`height`/`rgba`). */
  readonly pages: ReadonlyArray<ThreePackedAtlasPage>;
  readonly json: ThreeAtlasJson;
  /** Area savings ratio (`0..1`) achieved by tight silhouette cropping across all packed sprites. */
  readonly trimSavedRatio: number;
  toPng(): Uint8Array;
  toPng8(maxColors?: number): Uint8Array;
  toNormalPng(): Uint8Array | null;
  toEmissivePng(): Uint8Array | null;
}

export const THREE_DEFAULT_VIEW = {
  yaw: Math.PI / 4,
  pitch: Math.PI / 6,
  scale: 2,
  pad: 6,
  outlinePx: 2.2,
  outlineColor: [36, 24, 18] as Rgb,
  outlineAlpha: 0.92,
  trim: true,
  trimPadPx: 1,
} as const;

const round10 = (v: number): number => Math.round(v * 10) / 10;

// ---- Pure Zero-DOM RGBA Silhouette Outline & Tight Alpha Trimming ----

/**
 * Apply a smooth anti-aliased Euclidean dark ink silhouette outline around opaque pixels (`alpha > 40`)
 * directly on a `Uint8ClampedArray` RGBA buffer (zero `<canvas>` 2D required!).
 */
export function addSilhouetteOutlineRgba(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  opts: { outlinePx?: number; outlineColor?: Rgb; outlineAlpha?: number } = {},
): Uint8ClampedArray {
  const R = opts.outlinePx ?? THREE_DEFAULT_VIEW.outlinePx;
  if (R <= 0) return rgba;
  const r = Math.ceil(R);
  const [or, og, ob] = opts.outlineColor ?? THREE_DEFAULT_VIEW.outlineColor;
  const maxAlpha = opts.outlineAlpha ?? THREE_DEFAULT_VIEW.outlineAlpha;
  const src = new Uint8ClampedArray(rgba);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] > 40) continue;
      let best = Infinity;
      for (let dy = -r; dy <= r && best > R; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          if (src[(yy * w + xx) * 4 + 3] <= 40) continue;
          const dist = Math.hypot(dx, dy);
          if (dist < best) best = dist;
        }
      }
      if (best > R) continue;
      const k = best <= R - 1 ? 1 : R - best;
      const a = Math.min(1, k * 1.4) * maxAlpha * (1 - src[i + 3] / 255);
      if (a <= 0) continue;
      const under = src[i + 3] / 255;
      rgba[i] = Math.round(or * a + src[i] * under * (1 - a));
      rgba[i + 1] = Math.round(og * a + src[i + 1] * under * (1 - a));
      rgba[i + 2] = Math.round(ob * a + src[i + 2] * under * (1 - a));
      rgba[i + 3] = Math.round(Math.max(src[i + 3], a * 255));
    }
  }
  return rgba;
}

function cropRgbaRect(src: Uint8ClampedArray, w: number, x0: number, y0: number, cw: number, ch: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const sOff = ((y0 + y) * w + x0) * 4;
    out.set(src.subarray(sOff, sOff + cw * 4), y * cw * 4);
  }
  return out;
}

/**
 * Tightly crop a rendered sprite (plus optional normal/emissive buffers) to its non-zero alpha bounding box,
 * shifting `ax`, `ay`, `anchors`, and `emissiveCenter` by `(-x0, -y0)` so ground & hand sockets remain 100% exact!
 */
export function trimRenderedSprite(sprite: ThreeRenderedSprite, padPx = 1): ThreeRenderedSprite {
  const { width: w, height: h, rgba } = sprite;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (rgba[row + x * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  // Completely empty sprite -> keep minimal 1x1 cell
  if (maxX < minX || maxY < minY) {
    return {
      ...sprite,
      width: 1,
      height: 1,
      w: 1,
      h: 1,
      rgba: new Uint8ClampedArray(4),
      ...(sprite.normalRgba ? { normalRgba: new Uint8ClampedArray([128, 128, 255, 0]) } : {}),
      ...(sprite.emissiveRgba ? { emissiveRgba: new Uint8ClampedArray(4) } : {}),
      trimOffset: [0, 0],
    };
  }

  const p = Math.max(0, Math.floor(padPx));
  const x0 = Math.max(0, minX - p);
  const y0 = Math.max(0, minY - p);
  const x1 = Math.min(w - 1, maxX + p);
  const y1 = Math.min(h - 1, maxY + p);
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  if (cw === w && ch === h) return sprite;

  const shiftedAnchors: Record<string, ThreeProjectedAnchor> | undefined = sprite.anchors
    ? Object.fromEntries(
        Object.entries(sprite.anchors).map(([k, pt]) => [
          k,
          pt.length === 8
            ? ([round10(pt[0] - x0), round10(pt[1] - y0), pt[2], pt[3], pt[4], pt[5], pt[6], pt[7]] as const)
            : pt.length >= 4
              ? ([round10(pt[0] - x0), round10(pt[1] - y0), pt[2]!, pt[3]!] as const)
              : ([round10(pt[0] - x0), round10(pt[1] - y0)] as const),
        ]),
      )
    : undefined;

  return {
    width: cw,
    height: ch,
    w: cw,
    h: ch,
    ax: [round10(sprite.ax[0] - x0), round10(sprite.ax[1] - y0)],
    ...(shiftedAnchors ? { anchors: shiftedAnchors } : {}),
    rgba: cropRgbaRect(rgba, w, x0, y0, cw, ch),
    ...(sprite.normalRgba ? { normalRgba: cropRgbaRect(sprite.normalRgba, w, x0, y0, cw, ch) } : {}),
    ...(sprite.emissiveRgba ? { emissiveRgba: cropRgbaRect(sprite.emissiveRgba, w, x0, y0, cw, ch) } : {}),
    ...(sprite.emissiveCenter
      ? { emissiveCenter: [round10(sprite.emissiveCenter[0] - x0), round10(sprite.emissiveCenter[1] - y0)] as const }
      : {}),
    ...(sprite.emissivePower !== undefined ? { emissivePower: sprite.emissivePower } : {}),
    untrimmedSize: sprite.untrimmedSize,
    trimOffset: [sprite.trimOffset[0] + x0, sprite.trimOffset[1] + y0],
  };
}

/** Read WebGL framebuffer pixels top-down (`y = 0` at top) and un-premultiply if the GL context is premultiplied. */
function readGlPixelsTopDown(gl: MinimalGlReadContext, w: number, h: number): Uint8ClampedArray {
  const raw = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw);
  const out = new Uint8ClampedArray(w * h * 4);
  const premul = gl.getContextAttributes?.()?.premultipliedAlpha === true;
  const rowBytes = w * 4;

  for (let y = 0; y < h; y++) {
    const srcOff = (h - 1 - y) * rowBytes;
    const dstOff = y * rowBytes;
    if (!premul) {
      out.set(raw.subarray(srcOff, srcOff + rowBytes), dstOff);
    } else {
      for (let x = 0; x < rowBytes; x += 4) {
        const a = raw[srcOff + x + 3];
        if (a === 0) continue;
        if (a === 255) {
          out[dstOff + x] = raw[srcOff + x];
          out[dstOff + x + 1] = raw[srcOff + x + 1];
          out[dstOff + x + 2] = raw[srcOff + x + 2];
          out[dstOff + x + 3] = 255;
        } else {
          out[dstOff + x] = Math.min(255, Math.round((raw[srcOff + x] * 255) / a));
          out[dstOff + x + 1] = Math.min(255, Math.round((raw[srcOff + x + 1] * 255) / a));
          out[dstOff + x + 2] = Math.min(255, Math.round((raw[srcOff + x + 2] * 255) / a));
          out[dstOff + x + 3] = a;
        }
      }
    }
  }
  return out;
}

// ---- Core Three.js 2:1 Isometric Baker ----

export interface ThreeIsometricBaker {
  readonly view: Required<Omit<ThreeViewConfig, 'renderer' | 'canvas'>>;
  readonly renderer: ThreeWebGLRendererLike;
  readonly scene: ThreeSceneLike;
  readonly camera: ThreeOrthographicCameraLike;
  readonly sun: ThreeDirectionalLightLike;
  readonly hemi: ThreeObject3DLike;
  readonly fill: ThreeDirectionalLightLike;
  renderSprite(object: ThreeObject3DLike, opts?: ThreeRenderSpriteOptions): ThreeRenderedSprite;
  bakeDef(def: ThreeModelDef): ThreeBakedItem[];
  bakeEquipment<TRig = any>(
    charDef: ThreeCharacterModelDef<TRig>,
    tools: readonly ThreeEquipmentToolSpec<TRig>[],
    opts?: ThreeBakeEquipmentOptions,
  ): ThreeBakedItem[];
  bakeGroups(
    groups: Readonly<Record<string, readonly ThreeModelDef[]>>,
    opts?: { only?: readonly string[] | null; atlasWidth?: number; gap?: number },
  ): {
    readonly atlas: ThreePackedAtlas;
    readonly items: readonly ThreeBakedItem[];
    readonly byGroup: Readonly<Record<string, readonly ThreeBakedItem[]>>;
  };
  packAtlas(items: readonly ThreeBakedItem[], opts?: { width?: number; gap?: number }): ThreePackedAtlas;
  dispose(): void;
}

/**
 * Create a Three.js 2:1 isometric (`45°/30°`) sprite, character, normal-map & emissive-glow baker
 * matching `@holtjs/stage/projection` (`Camera25D`) 1:1.
 */
export function createThreeBaker(THREE: ThreeNamespace, config: ThreeViewConfig = {}): ThreeIsometricBaker {
  const view = {
    yaw: config.yaw ?? THREE_DEFAULT_VIEW.yaw,
    pitch: config.pitch ?? THREE_DEFAULT_VIEW.pitch,
    scale: config.scale ?? THREE_DEFAULT_VIEW.scale,
    pad: config.pad ?? THREE_DEFAULT_VIEW.pad,
    outlinePx: config.outlinePx ?? THREE_DEFAULT_VIEW.outlinePx,
    outlineColor: config.outlineColor ?? THREE_DEFAULT_VIEW.outlineColor,
    outlineAlpha: config.outlineAlpha ?? THREE_DEFAULT_VIEW.outlineAlpha,
    trim: config.trim ?? THREE_DEFAULT_VIEW.trim,
    trimPadPx: config.trimPadPx ?? THREE_DEFAULT_VIEW.trimPadPx,
    bakeNormals: config.bakeNormals ?? false,
    bakeEmissive: config.bakeEmissive ?? false,
  };

  const ownsRenderer = !config.renderer;
  const renderer = config.renderer ?? new THREE.WebGLRenderer({
    ...(config.canvas ? { canvas: config.canvas } : {}),
    antialias: true,
    alpha: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  if (THREE.PCFSoftShadowMap !== undefined) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (THREE.SRGBColorSpace !== undefined) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff0d2, 2.7);
  const hemi = new THREE.HemisphereLight(0xdcecff, 0xb09a66, 1.9);
  const fill = new THREE.DirectionalLight(0xc8d8ff, 0.9);
  scene.add(sun, sun.target, hemi, fill, fill.target);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
  const normalMat = new THREE.MeshNormalMaterial();
  const depthHoldoutMat = new THREE.MeshStandardMaterial({ colorWrite: false, depthWrite: true }) as {
    colorWrite?: boolean;
    depthWrite?: boolean;
    dispose?(): void;
  };
  depthHoldoutMat.colorWrite = false;
  depthHoldoutMat.depthWrite = true;
  const tmpV = new THREE.Vector3();
  const sunDirVec = new THREE.Vector3();

  function aim(yaw: number, pitch: number): void {
    camera.position
      .set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(2000);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);

    const right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const down = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
    const up = new THREE.Vector3(0, 1, 0);
    sunDirVec.copy(up).multiplyScalar(0.82).addScaledVector(right, -0.5).addScaledVector(down, 0.3).normalize();
    sun.target.position.set(0, 0, 0);
    sun.position.copy(sunDirVec);
    fill.target.position.set(0, 0, 0);
    fill.position.copy(up).multiplyScalar(0.35).addScaledVector(right, 0.8).addScaledVector(down, 0.45).normalize();
  }

  function projectBox(box: ThreeBox3Like): { minX: number; minY: number; maxX: number; maxY: number } {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < 8; i++) {
      tmpV
        .set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
        .applyMatrix4(camera.matrixWorldInverse);
      if (tmpV.x < minX) minX = tmpV.x;
      if (tmpV.x > maxX) maxX = tmpV.x;
      if (tmpV.y < minY) minY = tmpV.y;
      if (tmpV.y > maxY) maxY = tmpV.y;
    }
    return { minX, minY, maxX, maxY };
  }

  function unionBounds(
    a: { minX: number; minY: number; maxX: number; maxY: number } | null,
    b: { minX: number; minY: number; maxX: number; maxY: number },
  ) {
    if (!a) return b;
    return {
      minX: Math.min(a.minX, b.minX),
      minY: Math.min(a.minY, b.minY),
      maxX: Math.max(a.maxX, b.maxX),
      maxY: Math.max(a.maxY, b.maxY),
    };
  }

  function renderSprite(object: ThreeObject3DLike, opts: ThreeRenderSpriteOptions = {}): ThreeRenderedSprite {
    const yaw = opts.yaw ?? view.yaw;
    const pitch = opts.pitch ?? view.pitch;
    const doNormals = opts.bakeNormals ?? view.bakeNormals;
    const doEmissive = opts.bakeEmissive ?? view.bakeEmissive;
    const doTrim = opts.trim ?? view.trim;
    const outlineRadius = opts.outlinePx ?? view.outlinePx;

    let topRoot: ThreeObject3DLike = object;
    while (topRoot.parent && topRoot.parent !== scene) topRoot = topRoot.parent;
    const addedRoots: ThreeObject3DLike[] = [];
    if (topRoot.parent !== scene) {
      scene.add(topRoot);
      addedRoots.push(topRoot);
    }

    const rawHoldouts: readonly ThreeObject3DLike[] = opts.holdout
      ? (Array.isArray(opts.holdout) ? opts.holdout : [opts.holdout])
      : [];
    for (const hr of rawHoldouts) {
      let hTop: ThreeObject3DLike = hr;
      while (hTop.parent && hTop.parent !== scene) hTop = hTop.parent;
      if (hTop.parent !== scene && !addedRoots.includes(hTop)) {
        scene.add(hTop);
        addedRoots.push(hTop);
      }
    }

    for (const r of addedRoots) r.updateMatrixWorld(true);
    object.updateMatrixWorld(true);
    aim(yaw, pitch);

    const targetMeshes = new Set<ThreeObject3DLike>();
    object.traverse((m) => {
      if (m.isMesh) targetMeshes.add(m);
    });

    const savedHoldouts: Array<{
      mesh: ThreeObject3DLike;
      material: unknown;
      renderOrder: number | undefined;
      castShadow: boolean | undefined;
    }> = [];
    if (rawHoldouts.length > 0 || topRoot !== object) {
      const seenHoldout = new Set<ThreeObject3DLike>();
      const collectHoldouts = (rootNode: ThreeObject3DLike) => {
        rootNode.traverse((m) => {
          if (!m.isMesh || targetMeshes.has(m) || seenHoldout.has(m)) return;
          seenHoldout.add(m);
          savedHoldouts.push({
            mesh: m,
            material: m.material,
            renderOrder: m.renderOrder,
            castShadow: m.castShadow,
          });
          m.material = depthHoldoutMat;
          m.renderOrder = -10;
          if (opts.holdoutCastShadow === false) m.castShadow = false;
        });
      };
      if (topRoot !== object) collectHoldouts(topRoot);
      for (const hr of rawHoldouts) collectHoldouts(hr);
    }

    const b = opts.bounds ?? projectBox(new THREE.Box3().setFromObject(object));
    const S = view.scale;
    const left = b.minX - view.pad;
    const right = b.maxX + view.pad;
    const bottom = b.minY - view.pad;
    const top = b.maxY + view.pad;
    const w = Math.max(1, Math.ceil((right - left) * S));
    const h = Math.max(1, Math.ceil((top - bottom) * S));

    camera.left = left;
    camera.right = right;
    camera.top = top;
    camera.bottom = bottom;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);

    // Self-shadowing frustum around object (including shadow-casting body holdout when present)
    const shadowRoot = savedHoldouts.length > 0 && opts.holdoutCastShadow !== false ? topRoot : object;
    const box = new THREE.Box3().setFromObject(shadowRoot);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    const extent = Math.max(size.x, size.y, size.z) * 0.75 + 4;
    sun.target.position.copy(centre);
    sun.position.copy(centre);
    sun.position.addScaledVector(sunDirVec, extent * 4);
    sun.updateMatrixWorld(true);
    sun.target.updateMatrixWorld(true);
    const sc = sun.shadow.camera;
    sc.left = -extent; sc.right = extent; sc.top = extent; sc.bottom = -extent;
    sc.near = 1; sc.far = extent * 8;
    sc.updateProjectionMatrix();
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.6;

    const gl = renderer.getContext();

    // 1. Primary lit sRGB color pass + smooth Euclidean dark ink silhouette outline
    if (THREE.SRGBColorSpace !== undefined) renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.render(scene, camera);
    const rgba = readGlPixelsTopDown(gl, w, h);
    addSilhouetteOutlineRgba(rgba, w, h, {
      outlinePx: outlineRadius,
      outlineColor: view.outlineColor,
      outlineAlpha: view.outlineAlpha,
    });

    // 2. Optional camera-space normal map pass (`+X` right, `+Y` up, `+Z` toward viewer)
    let normalRgba: Uint8ClampedArray | undefined;
    if (doNormals) {
      const prevColorSpace = renderer.outputColorSpace;
      const prevShadow = renderer.shadowMap.enabled;
      if (THREE.LinearSRGBColorSpace !== undefined) renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      renderer.shadowMap.enabled = false;
      let rawNorm: Uint8ClampedArray;
      if (savedHoldouts.length > 0) {
        const savedTargets = [...targetMeshes].map((m) => ({ mesh: m, material: m.material }));
        for (const t of savedTargets) t.mesh.material = normalMat;
        renderer.render(scene, camera);
        rawNorm = readGlPixelsTopDown(gl, w, h);
        for (const t of savedTargets) t.mesh.material = t.material;
      } else {
        scene.overrideMaterial = normalMat;
        renderer.render(scene, camera);
        rawNorm = readGlPixelsTopDown(gl, w, h);
        scene.overrideMaterial = null;
      }
      renderer.shadowMap.enabled = prevShadow;
      renderer.outputColorSpace = prevColorSpace;

      normalRgba = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < normalRgba.length; i += 4) {
        const ca = rgba[i + 3];
        if (ca === 0) {
          normalRgba[i] = 128; normalRgba[i + 1] = 128; normalRgba[i + 2] = 255; normalRgba[i + 3] = 0;
        } else if (rawNorm[i + 3] > 20) {
          normalRgba[i] = rawNorm[i];
          normalRgba[i + 1] = rawNorm[i + 1];
          normalRgba[i + 2] = Math.max(128, rawNorm[i + 2]);
          normalRgba[i + 3] = ca;
        } else {
          // Outer dark ink border pixel -> flat camera-facing normal
          normalRgba[i] = 128; normalRgba[i + 1] = 128; normalRgba[i + 2] = 255; normalRgba[i + 3] = ca;
        }
      }
    }

    // 3. Optional self-lit emissive pass (isolates flames, lanterns, glowing eyes/runes with lights off!)
    let emissiveRgba: Uint8ClampedArray | undefined;
    let emissiveCenter: readonly [number, number] | undefined;
    let emissivePower: number | undefined;
    if (doEmissive) {
      sun.visible = false;
      hemi.visible = false;
      fill.visible = false;
      renderer.render(scene, camera);
      const rawEm = readGlPixelsTopDown(gl, w, h);
      sun.visible = true;
      hemi.visible = true;
      fill.visible = true;

      emissiveRgba = new Uint8ClampedArray(w * h * 4);
      let sumW = 0, sumX = 0, sumY = 0, peakLum = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (rawEm[i + 3] === 0) continue;
          const lum = Math.max(rawEm[i], rawEm[i + 1], rawEm[i + 2]);
          if (lum <= 8) continue;
          emissiveRgba[i] = rawEm[i];
          emissiveRgba[i + 1] = rawEm[i + 1];
          emissiveRgba[i + 2] = rawEm[i + 2];
          emissiveRgba[i + 3] = Math.min(255, Math.round((lum * rawEm[i + 3]) / 255));
          const wt = lum / 255;
          sumW += wt;
          sumX += (x + 0.5) * wt;
          sumY += (y + 0.5) * wt;
          if (wt > peakLum) peakLum = wt;
        }
      }
      if (sumW > 1.5) {
        emissiveCenter = [round10(sumX / sumW), round10(sumY / sumW)];
        emissivePower = round10(Math.min(1, peakLum));
      }
    }

    for (const hState of savedHoldouts) {
      hState.mesh.material = hState.material;
      hState.mesh.renderOrder = hState.renderOrder ?? 0;
      if (hState.castShadow !== undefined) hState.mesh.castShadow = hState.castShadow;
    }
    for (const r of addedRoots) scene.remove(r);

    const round1000 = (n: number): number => Math.round(n * 1000) / 1000;
    const projectCam = (v: ThreeVec3Like): readonly [number, number, number] => {
      tmpV.copy(v).applyMatrix4(camera.matrixWorldInverse);
      return [(tmpV.x - left) * S, (top - tmpV.y) * S, tmpV.z];
    };
    const originProj = projectCam(new THREE.Vector3(0, 0, 0));
    const originAx: readonly [number, number] = [round10(originProj[0]), round10(originProj[1])];

    const projectAnchor = (v: ThreeAnchorInput): ThreeProjectedAnchor => {
      if ('pos' in v && 'tip' in v) {
        const p0 = projectCam(v.pos);
        const p1 = projectCam(v.tip);
        const refZ = v.ref ? projectCam(v.ref)[2] : originProj[2];
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        const angleRad = Math.hypot(dx, dy) > 1e-5 ? round1000(Math.atan2(dy, dx)) : -1.571;
        const zBias = p0[2] >= refZ ? 1 : -1;
        if (v.bladeTip) {
          const spanU = Math.max(1e-6, tmpV.copy(v.tip).sub(v.pos).length() * S);
          const p2 = projectCam(v.bladeTip);
          const spanV = Math.max(1e-6, tmpV.copy(v.bladeTip).sub(v.pos).length() * S);
          const ux = round1000(dx / spanU);
          const uy = round1000(dy / spanU);
          const vx = round1000((p2[0] - p0[0]) / spanV);
          const vy = round1000((p2[1] - p0[1]) / spanV);
          return [round10(p0[0]), round10(p0[1]), angleRad, zBias, ux, uy, vx, vy] as const;
        }
        return [round10(p0[0]), round10(p0[1]), angleRad, zBias] as const;
      }
      const p = projectCam(v);
      return [round10(p[0]), round10(p[1])] as const;
    };

    const anchorsOut: Record<string, ThreeProjectedAnchor> | undefined = opts.anchors
      ? Object.fromEntries(Object.entries(opts.anchors).map(([k, v]) => [k, projectAnchor(v)]))
      : undefined;

    const rawSprite: ThreeRenderedSprite = {
      width: w,
      height: h,
      w,
      h,
      ax: originAx,
      ...(anchorsOut ? { anchors: anchorsOut } : {}),
      rgba,
      ...(normalRgba ? { normalRgba } : {}),
      ...(emissiveRgba ? { emissiveRgba } : {}),
      ...(emissiveCenter ? { emissiveCenter } : {}),
      ...(emissivePower !== undefined ? { emissivePower } : {}),
      untrimmedSize: [w, h],
      trimOffset: [0, 0],
    };

    return doTrim ? trimRenderedSprite(rawSprite, view.trimPadPx) : rawSprite;
  }

  function characterBounds(object: ThreeObject3DLike, yaws: readonly number[]) {
    aim(view.yaw, view.pitch);
    let b: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
    for (const y of yaws) {
      object.rotation.y = y;
      object.updateMatrixWorld(true);
      b = unionBounds(b, projectBox(new THREE.Box3().setFromObject(object)));
    }
    object.rotation.y = 0;
    return b ?? { minX: -16, minY: -16, maxX: 16, maxY: 16 };
  }

  function bakeDef(def: ThreeModelDef): ThreeBakedItem[] {
    const out: ThreeBakedItem[] = [];
    if (!('clips' in def)) {
      const obj = def.build();
      const sprite = renderSprite(obj, { yaw: def.yaw ?? view.yaw, trim: def.trim });
      out.push({ name: def.name, sprite, meta: def.meta ?? {} });
      return out;
    }

    const { root, rig, anchors } = def.build();
    const step = (Math.PI * 2) / def.dirs;
    const yaws = Array.from({ length: def.dirs }, (_, d) => Math.PI / 2 - d * step);
    const restB = characterBounds(root, yaws);
    const grow = def.motion ?? 10;
    const bounds = {
      minX: restB.minX - grow,
      minY: restB.minY - grow,
      maxX: restB.maxX + grow,
      maxY: restB.maxY + grow,
    };

    for (const [clip, spec] of Object.entries(def.clips)) {
      const frames = spec.frames;
      for (let d = 0; d < def.dirs; d++) {
        for (let f = 0; f < frames; f++) {
          root.rotation.y = 0;
          def.pose(rig, clip, frames > 1 ? f / frames : 0, f);
          root.rotation.y = yaws[d];
          root.updateMatrixWorld(true);
          const sprite = renderSprite(root, {
            yaw: view.yaw,
            bounds,
            anchors: anchors ? anchors(rig) : null,
            trim: def.trim,
          });
          out.push({
            name: `${def.name}/${clip}/d${d}/f${f}`,
            sprite,
            meta: {
              char: def.name,
              clip,
              dir: d,
              frame: f,
              frames,
              loop: spec.loop ?? true,
              ...(def.meta ?? {}),
            },
          });
        }
      }
    }
    root.rotation.y = 0;
    return out;
  }

  function bakeEquipment<TRig = any>(
    charDef: ThreeCharacterModelDef<TRig>,
    tools: readonly ThreeEquipmentToolSpec<TRig>[],
    opts: ThreeBakeEquipmentOptions = {},
  ): ThreeBakedItem[] {
    const out: ThreeBakedItem[] = [];
    if (!tools.length) return out;

    const { root, rig } = charDef.build();
    const step = (Math.PI * 2) / charDef.dirs;
    const yaws = Array.from({ length: charDef.dirs }, (_, d) => Math.PI / 2 - d * step);
    const restB = characterBounds(root, yaws);
    const grow = (charDef.motion ?? 10) + (opts.reach ?? 18);
    const bounds = {
      minX: restB.minX - grow,
      minY: restB.minY - grow,
      maxX: restB.maxX + grow,
      maxY: restB.maxY + grow,
    };

    for (const toolSpec of tools) {
      const socket = toolSpec.attachTo ? toolSpec.attachTo(rig) : ((rig as Record<string, any>).handR as ThreeObject3DLike);
      if (!socket) {
        throw new Error(`bakeEquipment("${toolSpec.name}"): character rig has no handR socket and attachTo() was not provided`);
      }
      const toolRoot = toolSpec.build();
      const basePx = toolRoot.position.x, basePy = toolRoot.position.y, basePz = toolRoot.position.z;
      const baseRx = toolRoot.rotation.x, baseRy = toolRoot.rotation.y, baseRz = toolRoot.rotation.z;
      const baseSx = toolRoot.scale.x, baseSy = toolRoot.scale.y, baseSz = toolRoot.scale.z;
      socket.add(toolRoot);

      for (const [clip, spec] of Object.entries(charDef.clips)) {
        const frames = spec.frames;
        for (let d = 0; d < charDef.dirs; d++) {
          for (let f = 0; f < frames; f++) {
            const phase = frames > 1 ? f / frames : 0;
            root.rotation.y = 0;
            toolRoot.position.set(basePx, basePy, basePz);
            toolRoot.rotation.set(baseRx, baseRy, baseRz);
            toolRoot.scale.set(baseSx, baseSy, baseSz);
            charDef.pose(rig, clip, phase, f);
            toolSpec.grip?.(toolRoot, clip, phase, f, rig);
            root.rotation.y = yaws[d];
            root.updateMatrixWorld(true);

            const sprite = renderSprite(toolRoot, {
              yaw: view.yaw,
              bounds,
              holdout: root,
              holdoutCastShadow: opts.holdoutCastShadow,
              outlinePx: opts.outlinePx,
              trim: opts.trim ?? charDef.trim,
              bakeNormals: opts.bakeNormals,
              bakeEmissive: opts.bakeEmissive,
            });
            out.push({
              name: `${toolSpec.name}/${clip}/d${d}/f${f}`,
              sprite,
              meta: {
                char: toolSpec.name,
                baseChar: charDef.name,
                clip,
                dir: d,
                frame: f,
                frames,
                loop: spec.loop ?? true,
                ...(toolSpec.meta ?? {}),
              },
            });
          }
        }
      }
      socket.remove(toolRoot);
    }
    root.rotation.y = 0;
    return out;
  }

  function packAtlas(
    items: readonly ThreeBakedItem[],
    opts: { width?: number; maxHeight?: number; gap?: number } = {},
  ): ThreePackedAtlas {
    const maxW = Math.max(64, opts.width ?? 2048);
    const maxH = opts.maxHeight !== undefined ? Math.max(64, opts.maxHeight) : Infinity;
    const gap = Math.max(1, opts.gap ?? 2);
    const order = [...items].sort((a, b) => b.sprite.h - a.sprite.h || a.name.localeCompare(b.name));

    const pageBins: Array<{
      placed: Array<{ item: ThreeBakedItem; x: number; y: number }>;
      usedRight: number;
      height: number;
    }> = [];

    let curPlaced: Array<{ item: ThreeBakedItem; x: number; y: number }> = [];
    let x = gap, y = gap, rowH = 0, usedRight = 64;
    let untrimmedArea = 0;
    let trimmedArea = 0;

    const flushBin = () => {
      if (curPlaced.length === 0 && pageBins.length > 0) return;
      pageBins.push({
        placed: curPlaced,
        usedRight,
        height: Math.max(1, y + rowH + gap),
      });
      curPlaced = [];
      x = gap;
      y = gap;
      rowH = 0;
      usedRight = 64;
    };

    for (const item of order) {
      const sw = item.sprite.w, sh = item.sprite.h;
      untrimmedArea += item.sprite.untrimmedSize[0] * item.sprite.untrimmedSize[1];
      trimmedArea += sw * sh;
      if (x + sw + gap > maxW && x > gap) {
        x = gap;
        y += rowH + gap;
        rowH = 0;
      }
      if (y + sh + gap > maxH && curPlaced.length > 0) {
        flushBin();
      }
      curPlaced.push({ item, x, y });
      x += sw + gap;
      if (x > usedRight) usedRight = x;
      if (sh > rowH) rowH = sh;
    }
    flushBin();

    const hasNormals = items.some((it) => Boolean(it.sprite.normalRgba));
    const hasEmissive = items.some((it) => Boolean(it.sprite.emissiveRgba));
    const isMultiPage = pageBins.length > 1;
    const frames: Record<string, ThreeAtlasFrame> = {};

    const pages: ThreePackedAtlasPage[] = pageBins.map((bin, pageIdx) => {
      const width = opts.width ?? Math.min(maxW, bin.usedRight);
      const height = bin.height;
      const rgba = new Uint8ClampedArray(width * height * 4);
      const normalRgba = hasNormals ? new Uint8ClampedArray(width * height * 4) : undefined;
      const emissiveRgba = hasEmissive ? new Uint8ClampedArray(width * height * 4) : undefined;

      if (normalRgba) {
        for (let i = 0; i < normalRgba.length; i += 4) {
          normalRgba[i] = 128; normalRgba[i + 1] = 128; normalRgba[i + 2] = 255; normalRgba[i + 3] = 0;
        }
      }

      for (const { item, x: px, y: py } of bin.placed) {
        const sp = item.sprite;
        for (let r = 0; r < sp.h; r++) {
          const sOff = r * sp.w * 4;
          const dOff = ((py + r) * width + px) * 4;
          rgba.set(sp.rgba.subarray(sOff, sOff + sp.w * 4), dOff);
          if (normalRgba && sp.normalRgba) {
            normalRgba.set(sp.normalRgba.subarray(sOff, sOff + sp.w * 4), dOff);
          }
          if (emissiveRgba && sp.emissiveRgba) {
            emissiveRgba.set(sp.emissiveRgba.subarray(sOff, sOff + sp.w * 4), dOff);
          }
        }
        frames[item.name] = {
          ...(isMultiPage ? { page: pageIdx } : {}),
          x: px,
          y: py,
          w: sp.w,
          h: sp.h,
          ax: sp.ax[0],
          ay: sp.ax[1],
          ...(sp.anchors ? { anchors: sp.anchors } : {}),
          ...(sp.emissiveCenter ? { emissiveCenter: sp.emissiveCenter } : {}),
          ...(sp.emissivePower !== undefined ? { emissivePower: sp.emissivePower } : {}),
          ...item.meta,
        };
      }

      return {
        page: pageIdx,
        width,
        height,
        rgba,
        ...(normalRgba ? { normalRgba } : {}),
        ...(emissiveRgba ? { emissiveRgba } : {}),
        toPng: () => encodePngRgba(width, height, rgba),
        toPng8: (maxColors = 256) => encodePng8Rgba(width, height, rgba, maxColors),
        toNormalPng: () => (normalRgba ? encodePngRgba(width, height, normalRgba) : null),
        toEmissivePng: () => (emissiveRgba ? encodePngRgba(width, height, emissiveRgba) : null),
      };
    });

    const p0 = pages[0];
    const trimSavedRatio = untrimmedArea > 0 ? round10(Math.max(0, 1 - trimmedArea / untrimmedArea) * 100) / 100 : 0;
    const json: ThreeAtlasJson = {
      scale: view.scale,
      yaw: view.yaw,
      pitch: view.pitch,
      size: [p0.width, p0.height],
      ...(isMultiPage ? { pageSizes: pages.map((pg) => [pg.width, pg.height] as const) } : {}),
      frames,
    };

    return {
      width: p0.width,
      height: p0.height,
      rgba: p0.rgba,
      ...(p0.normalRgba ? { normalRgba: p0.normalRgba } : {}),
      ...(p0.emissiveRgba ? { emissiveRgba: p0.emissiveRgba } : {}),
      pages,
      json,
      trimSavedRatio,
      toPng: p0.toPng,
      toPng8: p0.toPng8,
      toNormalPng: p0.toNormalPng,
      toEmissivePng: p0.toEmissivePng,
    };
  }

  function bakeGroups(
    groups: Readonly<Record<string, readonly ThreeModelDef[]>>,
    opts: { only?: readonly string[] | null; atlasWidth?: number; maxAtlasHeight?: number; gap?: number } = {},
  ) {
    const byGroup: Record<string, ThreeBakedItem[]> = {};
    const items: ThreeBakedItem[] = [];
    const only = opts.only ?? null;

    for (const [groupName, defs] of Object.entries(groups)) {
      const list: ThreeBakedItem[] = [];
      for (const def of defs) {
        if (only && !only.some((o) => o === groupName || def.name === o || def.name.startsWith(`${o}/`) || def.name.startsWith(`${o}:`))) {
          continue;
        }
        for (const it of bakeDef(def)) {
          list.push(it);
          items.push(it);
        }
      }
      if (list.length) byGroup[groupName] = list;
    }

    return {
      atlas: packAtlas(items, { width: opts.atlasWidth, maxHeight: opts.maxAtlasHeight, gap: opts.gap }),
      items,
      byGroup,
    };
  }

  return {
    view,
    renderer,
    scene,
    camera,
    sun,
    hemi,
    fill,
    renderSprite,
    bakeDef,
    bakeEquipment,
    bakeGroups,
    packAtlas,
    dispose() {
      normalMat.dispose?.();
      depthHoldoutMat.dispose?.();
      if (ownsRenderer) renderer.dispose();
    },
  };
}

/**
 * Register a `ThreePackedAtlas` (plus optional `${textureKey}_normal` and `${textureKey}_emissive` textures)
 * directly on a `@holtjs/stage` `Scene` with all named sub-frames!
 */
export interface RegisterThreeAtlasOptions {
  /** Automatically invoke `scene.anims.createFromAtlas(textureKey, ...)` when `@holtjs/stage@>=0.7.0` is present! */
  readonly createAnims?: boolean;
  readonly defaultFrameRate?: number;
  readonly defaultRepeat?: number;
  readonly clips?: Readonly<Record<string, unknown>>;
}

function toStageFrameMeta(r: ThreeAtlasFrame): StageFrameMetaInput {
  return {
    ax: r.ax,
    ay: r.ay,
    anchors: r.anchors,
    emissiveCenter: r.emissiveCenter,
    emissivePower: r.emissivePower,
    char: typeof r.char === 'string' ? r.char : undefined,
    actor: typeof r.actor === 'string' ? r.actor : undefined,
    clip: typeof r.clip === 'string' ? r.clip : undefined,
    dir: typeof r.dir === 'number' || typeof r.dir === 'string' ? r.dir : undefined,
    frame: typeof r.frame === 'number' ? r.frame : undefined,
    frames: typeof r.frames === 'number' ? r.frames : undefined,
    loop: typeof r.loop === 'boolean' ? r.loop : undefined,
  };
}

export function registerThreeAtlasOnStage(
  scene: StageSceneTextureHost,
  textureKey: string,
  atlas: ThreePackedAtlas,
  createCanvas: (w: number, h: number) => MinimalCanvas2D,
  options?: RegisterThreeAtlasOptions,
): void {
  if (!scene.textures.exists(textureKey)) {
    const tex = scene.textures.addCanvas(textureKey, writeRgbaToCanvas(atlas, createCanvas));
    if (tex) {
      for (let p = 1; p < atlas.pages.length; p++) {
        tex.addSource?.(writeRgbaToCanvas(atlas.pages[p], createCanvas));
      }
      tex.atlasYaw = atlas.json.yaw;
      tex.atlasPitch = atlas.json.pitch;
      tex.atlasScale = atlas.json.scale;
      for (const [name, r] of Object.entries(atlas.json.frames)) {
        tex.add(name, r.page ?? 0, r.x, r.y, r.w, r.h, toStageFrameMeta(r));
      }
    }
  }
  const normalKey = `${textureKey}_normal`;
  if (atlas.normalRgba && !scene.textures.exists(normalKey)) {
    const nTex = scene.textures.addCanvas(
      normalKey,
      writeRgbaToCanvas({ width: atlas.width, height: atlas.height, rgba: atlas.normalRgba }, createCanvas),
    );
    if (nTex) {
      for (let p = 1; p < atlas.pages.length; p++) {
        const pg = atlas.pages[p];
        if (pg.normalRgba) {
          nTex.addSource?.(writeRgbaToCanvas({ width: pg.width, height: pg.height, rgba: pg.normalRgba }, createCanvas));
        }
      }
      nTex.atlasYaw = atlas.json.yaw;
      nTex.atlasPitch = atlas.json.pitch;
      nTex.atlasScale = atlas.json.scale;
      for (const [name, r] of Object.entries(atlas.json.frames)) {
        nTex.add(name, r.page ?? 0, r.x, r.y, r.w, r.h, toStageFrameMeta(r));
      }
    }
  }
  const emissiveKey = `${textureKey}_emissive`;
  if (atlas.emissiveRgba && !scene.textures.exists(emissiveKey)) {
    const eTex = scene.textures.addCanvas(
      emissiveKey,
      writeRgbaToCanvas({ width: atlas.width, height: atlas.height, rgba: atlas.emissiveRgba }, createCanvas),
    );
    if (eTex) {
      for (let p = 1; p < atlas.pages.length; p++) {
        const pg = atlas.pages[p];
        if (pg.emissiveRgba) {
          eTex.addSource?.(writeRgbaToCanvas({ width: pg.width, height: pg.height, rgba: pg.emissiveRgba }, createCanvas));
        }
      }
      eTex.atlasYaw = atlas.json.yaw;
      eTex.atlasPitch = atlas.json.pitch;
      eTex.atlasScale = atlas.json.scale;
      for (const [name, r] of Object.entries(atlas.json.frames)) {
        eTex.add(name, r.page ?? 0, r.x, r.y, r.w, r.h, toStageFrameMeta(r));
      }
    }
  }
  if (options?.createAnims && typeof scene.anims?.createFromAtlas === 'function') {
    scene.anims.createFromAtlas(textureKey, {
      defaultFrameRate: options.defaultFrameRate,
      defaultRepeat: options.defaultRepeat,
      clips: options.clips,
    });
  }
}

// ---- Reusable Three.js Modelling Kit (`createThreeKit`) & Character Rig Kit (`createThreeCharKit`) ----

/** Saturated Krafteers-inspired material color palette (warm woods, lush greens, cool stones, glowing fire/gold). */
export const THREE_CRAFT_PALETTE = {
  wood: 0xa56c3c, woodDark: 0x74482a, woodDeep: 0x4c2f1c, woodLight: 0xc89256, woodPale: 0xe6c084,
  bark: 0x8a5c3a, barkDark: 0x60402a, barkGrey: 0x8d7b66, barkGreyDark: 0x6c5d4e,
  palmTrunk: 0xb07d4c, palmRing: 0x80583a, dry: 0xc09a62, dryDark: 0x94704a,
  leaf: 0x56a63a, leafLight: 0x88c84a, leafDark: 0x398030,
  pine: 0x3c9052, pineLight: 0x5cb462, pineDark: 0x2a7044,
  palm: 0x4ea63a, palmLight: 0x7ec446, palmDark: 0x34802e,
  grass: 0x6cb83a, grassLight: 0x98d24c, grassDark: 0x47942e,
  stone: 0x9a9da2, stoneDark: 0x70747a, stoneLight: 0xbfc3c8,
  slate: 0x5e5c64, slateDark: 0x46444c, slateLight: 0x807e88,
  iron: 0x7f8894, ironDark: 0x4f5660, ironLight: 0xbcc4ce,
  ore: 0xd8752a, oreLight: 0xf09a3c, oreDark: 0xa9521f,
  rope: 0xd0ac6c, ropeDark: 0xa5824e,
  clay: 0xb86a42, clayDark: 0x8e4c30,
  berry: 0xe2262e, berryDark: 0xa8161f,
  fireRed: 0xf2501c, fireOrange: 0xff9a1e, fireYellow: 0xffe04a, ember: 0xff6a1a,
  ash: 0x3b3532, char: 0x4a3a30,
  gold: 0xf0c23a, goldDark: 0xb8862a,
  blueprint: 0x3f7cd0, paper: 0xf0e8d2,
  glass: 0xffdc6a, venom: 0x7be04a, cloth: 0x2f6a3c, bone: 0xece4d0,
} as const;

/** Zero-addon vertex welding for smooth subdivided blobs (`sblob`), eliminating `three/addons` import! */
function weldGeometryVertices(THREE: ThreeNamespace, geo: ThreeGeometryLike, tolerance = 1e-4): ThreeGeometryLike {
  const pos = geo.attributes.position;
  const inv = 1 / tolerance;
  const map = new Map<string, number>();
  const uniquePos: number[] = [];
  const indices: number[] = [];

  const getIndex = (i: number): number => {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.round(x * inv)},${Math.round(y * inv)},${Math.round(z * inv)}`;
    let idx = map.get(key);
    if (idx === undefined) {
      idx = uniquePos.length / 3;
      uniquePos.push(x, y, z);
      map.set(key, idx);
    }
    return idx;
  };

  if (geo.index) {
    const arr = geo.index.array;
    for (let i = 0; i < geo.index.count; i++) indices.push(getIndex(arr[i]));
  } else {
    for (let i = 0; i < pos.count; i++) indices.push(getIndex(i));
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(uniquePos, 3));
  out.setIndex(indices);
  out.computeVertexNormals();
  return out;
}

export interface ThreeMatOptions {
  readonly flat?: boolean;
  readonly rough?: number;
  readonly emissive?: number;
  readonly emissiveIntensity?: number;
  readonly side?: unknown;
}

/**
 * Create the complete procedural 3D modelling kit (`box`, `cyl`, `cone`, `ball`, `limb`, `blob`, `sblob`,
 * `tube`, `stick`, `blade`, `frond`, `starCone`, `flame`, `log`, `torus`, `prism`, `beam`, `bar`, `face`, `icon`, ...).
 * Note: `at(obj, x, y, z)` preserves `obj.rotation` when `rx/ry/rz` are omitted (eliminating the rotation-wipe pitfall!).
 */
export function createThreeKit(THREE: ThreeNamespace) {
  const TAU = Math.PI * 2;
  const UP = new THREE.Vector3(0, 1, 0);
  const CAM_RIGHT = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);
  const CAM_UP = new THREE.Vector3(0.3536, 0.866, -0.3536);

  function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mat(color: number, opts: ThreeMatOptions = {}): unknown {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.86,
      metalness: 0,
      flatShading: opts.flat ?? false,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 1,
      ...(opts.side !== undefined ? { side: opts.side } : THREE.FrontSide !== undefined ? { side: THREE.FrontSide } : {}),
    });
  }

  function mk(geo: ThreeGeometryLike, colorOrMat: number | unknown, opts?: ThreeMatOptions): ThreeObject3DLike {
    const m = new THREE.Mesh(geo, typeof colorOrMat === 'number' ? mat(colorOrMat, opts) : colorOrMat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function group(...children: Array<ThreeObject3DLike | null | undefined>): ThreeObject3DLike {
    const g = new THREE.Group();
    for (const c of children) if (c) g.add(c);
    return g;
  }

  /** Set `obj.position` and (only when `rx/ry/rz` are passed!) `obj.rotation`. */
  function at(obj: ThreeObject3DLike, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number): ThreeObject3DLike {
    obj.position.set(x, y, z);
    if (rx !== undefined || ry !== undefined || rz !== undefined) {
      obj.rotation.set(rx ?? 0, ry ?? 0, rz ?? 0);
    }
    return obj;
  }

  function box(w: number, h: number, d: number, color: number | unknown, opts?: ThreeMatOptions): ThreeObject3DLike {
    return mk(new THREE.BoxGeometry(w, h, d), color, opts);
  }

  function cyl(rTop: number, rBottom: number, h: number, color: number | unknown, opts: ThreeMatOptions & { seg?: number } = {}): ThreeObject3DLike {
    return mk(new THREE.CylinderGeometry(rTop, rBottom, h, opts.seg ?? 10), color, opts);
  }

  function cone(r: number, h: number, color: number | unknown, opts: ThreeMatOptions & { seg?: number } = {}): ThreeObject3DLike {
    return mk(new THREE.ConeGeometry(r, h, opts.seg ?? 10), color, opts);
  }

  function ball(r: number, color: number | unknown, opts: ThreeMatOptions & { sx?: number; sy?: number; sz?: number; seg?: number } = {}): ThreeObject3DLike {
    const seg = opts.seg ?? 14;
    const m = mk(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))), color, opts);
    m.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
    return m;
  }

  function limb(r: number, len: number, color: number | unknown, opts?: ThreeMatOptions): ThreeObject3DLike {
    const g = new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 10);
    g.translate(0, -len / 2, 0);
    return mk(g, color, opts);
  }

  function blob(
    r: number,
    color: number | unknown,
    opts: ThreeMatOptions & { detail?: number; bump?: number; seed?: number; sx?: number; sy?: number; sz?: number } = {},
  ): ThreeObject3DLike {
    const g = new THREE.IcosahedronGeometry(r, opts.detail ?? 2);
    const rand = rng(opts.seed ?? 1);
    const bump = opts.bump ?? 0.22;
    const p = g.attributes.position;
    const seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      let k = seen.get(key);
      if (k === undefined) {
        k = 1 + (rand() - 0.5) * 2 * bump;
        seen.set(key, k);
      }
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    const m = mk(g, color, opts);
    m.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
    return m;
  }

  function sblob(
    r: number,
    color: number | unknown,
    opts: ThreeMatOptions & { detail?: number; bump?: number; seed?: number; sx?: number; sy?: number; sz?: number } = {},
  ): ThreeObject3DLike {
    let g = new THREE.IcosahedronGeometry(r, opts.detail ?? 2);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = weldGeometryVertices(THREE, g, 1e-4);
    const rand = rng(opts.seed ?? 1);
    const bump = opts.bump ?? 0.2;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (rand() - 0.5) * 2 * bump;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    const m = mk(g, color, opts);
    m.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
    return m;
  }

  function tube(
    points: ReadonlyArray<readonly [number, number, number]>,
    r0: number,
    r1: number,
    color: number | unknown,
    opts: ThreeMatOptions & { seg?: number } = {},
  ): ThreeObject3DLike {
    const seg = opts.seg ?? 8;
    const curve = new THREE.CatmullRomCurve3(points.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2])));
    const tubSeg = Math.max(6, points.length * 4);
    const g = new THREE.TubeGeometry(curve, tubSeg, 1, seg, false);
    const p = g.attributes.position;
    const c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.floor(i / (seg + 1)) / Math.max(1, tubSeg));
      curve.getPointAt(t, c);
      const r = r0 + (r1 - r0) * t;
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r);
    }
    g.computeVertexNormals();
    return mk(g, color, opts);
  }

  function blade(
    len: number,
    width: number,
    thick: number,
    color: number | unknown,
    opts: ThreeMatOptions & { droop?: number; seg?: number } = {},
  ): ThreeObject3DLike {
    const droop = opts.droop ?? 0.5;
    const g = new THREE.BoxGeometry(width, thick, len, 1, 1, opts.seg ?? 5);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i) + len / 2;
      const t = z / len;
      p.setZ(i, z);
      p.setY(i, p.getY(i) - droop * len * t * t);
      p.setX(i, p.getX(i) * (1 - 0.75 * t * t));
    }
    g.computeVertexNormals();
    return mk(g, color, opts);
  }

  function frond(
    len: number,
    width: number,
    color: number | unknown,
    opts: ThreeMatOptions & { droop?: number; fold?: number; seg?: number; serrate?: number } = {},
  ): ThreeObject3DLike {
    const droop = opts.droop ?? 0.55;
    const fold = opts.fold ?? 0.22;
    const seg = opts.seg ?? 9;
    const serrate = opts.serrate ?? 0;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      const z = len * t * (1 - 0.22 * droop * t);
      const y = -droop * len * t * t;
      let w = (width / 2) * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.75);
      if (serrate && i % 2 === 1 && i < seg) w *= 1 - serrate;
      pos.push(-w, y + fold * w, z, 0, y, z, w, y + fold * w, z);
    }
    for (let i = 0; i < seg; i++) {
      const a = i * 3, b = a + 3;
      idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return mk(g, color, { side: THREE.DoubleSide, ...opts });
  }

  function flame(
    h: number,
    r: number,
    color: number,
    opts: ThreeMatOptions & { bend?: number; bendZ?: number; seg?: number; glow?: number } = {},
  ): ThreeObject3DLike {
    const seg = opts.seg ?? 12;
    const bend = opts.bend ?? 0;
    const bendZ = opts.bendZ ?? 0;
    const pts: ThreeVec2Like[] = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      pts.push(new THREE.Vector2(Math.max(0.001, r * Math.sin(Math.PI * Math.pow(t, 0.62)) * (1 - 0.3 * t)), h * t));
    }
    const g = new THREE.LatheGeometry(pts, 12);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = Math.pow(p.getY(i) / h, 2);
      p.setX(i, p.getX(i) + bend * k);
      p.setZ(i, p.getZ(i) + bendZ * k);
    }
    g.computeVertexNormals();
    return mk(g, color, { emissive: color, emissiveIntensity: opts.glow ?? 0.7, rough: 1, ...opts });
  }

  function log(
    r: number,
    len: number,
    color: number = THREE_CRAFT_PALETTE.bark,
    opts: { cap?: number; heart?: number; seg?: number; caps?: boolean } = {},
  ): ThreeObject3DLike {
    const seg = opts.seg ?? 10;
    const g = group(cyl(r, r, len, color, { seg }));
    if (opts.caps !== false) {
      const capCol = opts.cap ?? THREE_CRAFT_PALETTE.woodPale;
      const heartCol = opts.heart ?? THREE_CRAFT_PALETTE.woodLight;
      for (const s of [-1, 1]) {
        g.add(at(cyl(r * 0.93, r * 0.93, 0.6, capCol, { seg }), 0, s * (len / 2 + 0.1), 0));
        g.add(at(cyl(r * 0.5, r * 0.5, 0.6, heartCol, { seg }), 0, s * (len / 2 + 0.3), 0));
      }
    }
    return g;
  }

  function torus(
    R: number,
    r: number,
    color: number | unknown,
    opts: ThreeMatOptions & { seg?: number; tube?: number; arc?: number } = {},
  ): ThreeObject3DLike {
    const geo = new THREE.TorusGeometry(R, r, opts.tube ?? 8, opts.seg ?? 20, opts.arc ?? TAU);
    geo.rotateX(Math.PI / 2);
    return mk(geo, color, opts);
  }

  function prism(
    pts: ReadonlyArray<readonly [number, number]>,
    depth: number,
    color: number | unknown,
    opts: ThreeMatOptions & { warp?: ((x: number, y: number, z: number) => readonly [number, number, number]) | null } = {},
  ): ThreeObject3DLike {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 });
    g.translate(0, 0, -depth / 2);
    if (opts.warp) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [nx, ny, nz] = opts.warp(p.getX(i), p.getY(i), p.getZ(i));
        p.setXYZ(i, nx, ny, nz);
      }
    }
    g.computeVertexNormals();
    return mk(g, color, { flat: true, ...opts });
  }

  function span(obj: ThreeObject3DLike, a: readonly [number, number, number], b: readonly [number, number, number]): ThreeObject3DLike {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const d = new THREE.Vector3(b[0], b[1], b[2]).sub(va);
    obj.position.copy(va);
    obj.position.addScaledVector(d, 0.5);
    obj.quaternion.setFromUnitVectors(UP, d.clone().normalize());
    return obj;
  }

  function beam(a: readonly [number, number, number], b: readonly [number, number, number], r: number, color: number | unknown, opts: ThreeMatOptions = {}): ThreeObject3DLike {
    const len = new THREE.Vector3(b[0], b[1], b[2]).sub(new THREE.Vector3(a[0], a[1], a[2])).length();
    return span(cyl(r, r, len, color, { seg: 7, ...opts }), a, b);
  }

  function bar(a: readonly [number, number, number], b: readonly [number, number, number], w: number, color: number | unknown, opts: ThreeMatOptions = {}): ThreeObject3DLike {
    const len = new THREE.Vector3(b[0], b[1], b[2]).sub(new THREE.Vector3(a[0], a[1], a[2])).length();
    return span(box(w, len, w, color, opts), a, b);
  }

  function logBetween(a: readonly [number, number, number], b: readonly [number, number, number], r: number, color: number = THREE_CRAFT_PALETTE.bark): ThreeObject3DLike {
    const len = new THREE.Vector3(b[0], b[1], b[2]).sub(new THREE.Vector3(a[0], a[1], a[2])).length();
    return span(log(r, len, color), a, b);
  }

  function frameBox(w: number, h: number, d: number, y = h / 2): ThreeObject3DLike {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
    m.visible = false;
    m.position.y = y;
    return m;
  }

  function face(obj: ThreeObject3DLike, yaw = 0): ThreeObject3DLike {
    obj.rotation.y = -Math.PI / 4 + yaw;
    return obj;
  }

  function centre(obj: ThreeObject3DLike): ThreeObject3DLike {
    const v = new THREE.Vector3();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        const sx = v.dot(CAM_RIGHT), sy = v.dot(CAM_UP);
        if (sx < x0) x0 = sx;
        if (sx > x1) x1 = sx;
        if (sy < y0) y0 = sy;
        if (sy > y1) y1 = sy;
      }
    });
    if (Number.isFinite(x0)) {
      obj.position.addScaledVector(CAM_RIGHT, -(x0 + x1) / 2);
      obj.position.addScaledVector(CAM_UP, -(y0 + y1) / 2);
      obj.updateMatrixWorld(true);
    }
    return obj;
  }

  function icon(obj: ThreeObject3DLike, opts: { scale?: number; tilt?: number; yaw?: number } = {}): ThreeObject3DLike {
    const g = new THREE.Group();
    obj.rotation.z = opts.tilt ?? 0;
    obj.scale.setScalar(opts.scale ?? 1);
    g.add(obj);
    g.rotation.y = -Math.PI / 4 + (opts.yaw ?? 0);
    return centre(g);
  }

  return {
    C: THREE_CRAFT_PALETTE,
    TAU,
    rng,
    mat,
    mk,
    group,
    at,
    box,
    cyl,
    cone,
    ball,
    limb,
    blob,
    sblob,
    tube,
    blade,
    frond,
    flame,
    log,
    torus,
    prism,
    span,
    beam,
    bar,
    logBetween,
    frameBox,
    face,
    centre,
    icon,
  };
}

// ---- Jointed Chibi Humanoid Rig & Procedural Gait / Two-Bone Leg IK Kit ----

export interface ThreeHumanoidSpec {
  readonly hipY: number;
  readonly pelvisY: number;
  readonly pelvisR: number;
  readonly pelvisH: number;
  readonly hipW: number;
  readonly thigh: number;
  readonly shin: number;
  readonly sole: number;
  readonly legR: number;
  readonly shinR: number;
  readonly waist: number;
  readonly torsoH: number;
  readonly chestR: number;
  readonly waistR: number;
  readonly depth: number;
  readonly belt?: number;
  readonly beltH?: number;
  readonly shoulderY: number;
  readonly shoulderW: number;
  readonly upper: number;
  readonly fore: number;
  readonly armR: number;
  readonly foreR: number;
  readonly handR: number;
  readonly headY: number;
  readonly colors: {
    readonly skin: number;
    readonly shirt: number;
    readonly sleeve?: number;
    readonly sleeveL?: number;
    readonly sleeveR?: number;
    readonly fore?: number;
    readonly hand?: number;
    readonly pants: number;
    readonly thigh?: number;
    readonly shin?: number;
    readonly boot?: number;
  };
}

export interface ThreeHumanoidRig {
  readonly root: ThreeObject3DLike;
  readonly hips: ThreeObject3DLike;
  readonly torso: ThreeObject3DLike;
  readonly head: ThreeObject3DLike;
  readonly armL: ThreeObject3DLike;
  readonly foreL: ThreeObject3DLike;
  readonly handL: ThreeObject3DLike;
  readonly armR: ThreeObject3DLike;
  readonly foreR: ThreeObject3DLike;
  readonly handR: ThreeObject3DLike;
  readonly legL: ThreeObject3DLike;
  readonly shinL: ThreeObject3DLike;
  readonly footL: ThreeObject3DLike;
  readonly legR: ThreeObject3DLike;
  readonly shinR: ThreeObject3DLike;
  readonly footR: ThreeObject3DLike;
  tail?: ThreeObject3DLike;
  readonly dim: ThreeHumanoidSpec;
}

export interface ThreeHumanoidPose {
  hips?: [number, number, number, number, number, number];
  torso?: [number, number, number];
  head?: [number, number, number];
  armL?: [number, number, number];
  foreL?: [number];
  armR?: [number, number, number];
  foreR?: [number];
  legL?: [number, number, number];
  shinL?: [number];
  footL?: [number];
  legR?: [number, number, number];
  shinR?: [number];
  footR?: [number];
  stepL?: [number, number];
  stepR?: [number, number];
  tail?: [number, number];
}

export interface ThreeGaitOptions {
  readonly stride: number;
  readonly strideL?: number;
  readonly strideR?: number;
  readonly lift: number;
  readonly liftL?: number;
  readonly liftR?: number;
  readonly bob?: number;
  readonly sway?: number;
  readonly lean?: number;
  readonly twist?: number;
  readonly roll?: number;
  readonly hipRx?: number;
  readonly hipRy?: number;
  readonly headRx?: number;
  readonly headRz?: number;
  readonly armL?: number;
  readonly armR?: number;
  readonly armL0?: number;
  readonly armR0?: number;
  readonly armLz?: number;
  readonly armRz?: number;
  readonly elbow?: number;
  readonly elbowR?: number;
}

export function createThreeCharKit(THREE: ThreeNamespace) {
  const kit = createThreeKit(THREE);
  const { TAU, at, ball, box, cyl, group, limb, mk } = kit;
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

  function cap(r: number, color: number | unknown, opts: ThreeMatOptions & { theta?: number; sy?: number; seg?: number } = {}) {
    const m = mk(new THREE.SphereGeometry(r, opts.seg ?? 16, 8, 0, TAU, 0, Math.PI * (opts.theta ?? 0.55)), color, opts);
    m.scale.y = opts.sy ?? 1;
    return m;
  }

  function ring(R: number, tubeR: number, color: number | unknown, opts: ThreeMatOptions & { tilt?: number } = {}) {
    const m = mk(new THREE.TorusGeometry(R, tubeR, 8, 22), color, opts);
    m.rotation.x = Math.PI / 2 - (opts.tilt ?? 0);
    return m;
  }

  function rag(w: number, len: number, thick: number, color: number | unknown, opts: ThreeMatOptions & { taper?: number } = {}) {
    const taper = opts.taper ?? 0.35;
    const g = new THREE.BoxGeometry(w, len, thick, 1, 3, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = 0.5 - p.getY(i) / len;
      p.setX(i, p.getX(i) * (1 - taper * t));
      p.setZ(i, p.getZ(i) + Math.sin(t * 2.4) * thick * 0.6);
    }
    g.translate(0, -len / 2, 0);
    g.computeVertexNormals();
    return mk(g, color, opts);
  }

  function spike(r: number, h: number, color: number | unknown, opts?: ThreeMatOptions) {
    const g = new THREE.ConeGeometry(r, h, 6);
    g.translate(0, h / 2, 0);
    return mk(g, color, opts);
  }

  function solveLeg(d: ThreeHumanoidSpec, hips: readonly number[], [dz = 0, lift = 0]: readonly [number?, number?]): [number, number] {
    const h = Math.max(1, d.thigh + d.shin + d.sole + hips[1] - lift);
    const dist = Math.min(Math.hypot(h, dz), d.thigh + d.shin - 0.02);
    const knee = Math.acos(clamp((d.thigh ** 2 + d.shin ** 2 - dist ** 2) / (2 * d.thigh * d.shin), -1, 1));
    const a = Math.atan2(dz, h);
    const b = Math.acos(clamp((d.thigh ** 2 + dist ** 2 - d.shin ** 2) / (2 * d.thigh * dist), -1, 1));
    return [-(a + b), Math.PI - knee];
  }

  function humanoid(s: ThreeHumanoidSpec): { root: ThreeObject3DLike; rig: ThreeHumanoidRig } {
    const root = new THREE.Group();
    const hips = new THREE.Group();
    hips.position.y = s.hipY;
    const torso = new THREE.Group();
    torso.position.y = s.waist;
    const head = new THREE.Group();
    head.position.y = s.headY;
    const c = s.colors;

    const side = (sgn: 1 | -1) => {
      const arm = new THREE.Group();
      arm.position.set(sgn * s.shoulderW, s.shoulderY, 0);
      const fore = new THREE.Group();
      fore.position.y = -s.upper;
      const hand = new THREE.Group();
      hand.position.y = -s.fore;
      arm.add(fore);
      fore.add(hand);
      const sleeve = (sgn > 0 ? c.sleeveL : c.sleeveR) ?? c.sleeve ?? c.skin;
      arm.add(ball(s.armR * 1.16, sleeve));
      arm.add(at(limb(s.armR, s.upper + 2 * s.armR, sleeve), 0, s.armR, 0));
      fore.add(at(limb(s.foreR, s.fore + 2 * s.foreR, c.fore ?? c.skin), 0, s.foreR, 0));
      hand.add(ball(s.handR, c.hand ?? c.skin));

      const leg = new THREE.Group();
      leg.position.set(sgn * s.hipW, s.pelvisY, 0);
      const shin = new THREE.Group();
      shin.position.y = -s.thigh;
      const foot = new THREE.Group();
      foot.position.y = -s.shin;
      leg.add(shin);
      shin.add(foot);
      leg.add(at(limb(s.legR, s.thigh + 2 * s.legR, c.thigh ?? c.pants), 0, s.legR, 0));
      shin.add(at(limb(s.shinR, s.shin - 2 + 2 * s.shinR, c.shin ?? c.pants), 0, s.shinR, 0));
      return { arm, fore, hand, leg, shin, foot };
    };

    const L = side(1), R = side(-1);
    torso.add(head, L.arm, R.arm);
    hips.add(torso, L.leg, R.leg);
    root.add(hips);

    const pelvis = at(cyl(s.pelvisR, s.pelvisR * 0.9, s.pelvisH, c.pants), 0, s.pelvisY + s.pelvisH * 0.32, 0);
    pelvis.scale.z = s.depth * 1.04;
    hips.add(pelvis);

    const chest = at(cyl(s.chestR, s.waistR, s.torsoH, c.shirt), 0, s.torsoH / 2, 0);
    chest.scale.z = s.depth;
    torso.add(chest);

    if (s.belt !== undefined) {
      const bh = s.beltH ?? 2;
      const belt = at(cyl(s.waistR + 0.45, s.waistR + 0.45, bh, s.belt), 0, bh / 2, 0);
      belt.scale.z = s.depth * 1.04;
      torso.add(belt);
    }

    const rig: ThreeHumanoidRig = {
      root, hips, torso, head,
      armL: L.arm, foreL: L.fore, handL: L.hand,
      armR: R.arm, foreR: R.fore, handR: R.hand,
      legL: L.leg, shinL: L.shin, footL: L.foot,
      legR: R.leg, shinR: R.shin, footR: R.foot,
      dim: s,
    };
    return { root, rig };
  }

  const REST: Required<Omit<ThreeHumanoidPose, 'stepL' | 'stepR'>> = {
    hips: [0, 0, 0, 0, 0, 0],
    torso: [0, 0, 0],
    head: [0, 0, 0],
    armL: [0, 0, 0.14],
    foreL: [-0.12],
    armR: [0, 0, -0.14],
    foreR: [-0.12],
    legL: [0, 0, 0],
    shinL: [0],
    footL: [0],
    legR: [0, 0, 0],
    shinR: [0],
    footR: [0],
    tail: [0, 0],
  };

  function apply(rig: ThreeHumanoidRig, pose: ThreeHumanoidPose): void {
    const p = { ...REST, ...pose };
    const d = rig.dim;
    rig.hips.position.set(p.hips[0], d.hipY + p.hips[1], p.hips[2]);
    rig.hips.rotation.set(p.hips[3], p.hips[4], p.hips[5]);
    rig.torso.rotation.set(p.torso[0], p.torso[1], p.torso[2]);
    rig.head.rotation.set(p.head[0], p.head[1], p.head[2]);
    if (rig.tail) rig.tail.rotation.set(p.tail[0], 0, p.tail[1]);

    for (const s of ['L', 'R'] as const) {
      const arm = p[`arm${s}`];
      const fore = p[`fore${s}`];
      let leg = p[`leg${s}`];
      let shin = p[`shin${s}`];
      let foot = p[`foot${s}`][0];
      const step = p[`step${s}`];
      if (step) {
        const [tx, sx] = solveLeg(d, p.hips, step);
        leg = [tx, leg[1], leg[2]];
        shin = [sx];
        foot = -(tx + sx) + Math.min(0.5, step[1] * 0.16);
      }
      rig[`arm${s}`].rotation.set(arm[0], arm[1], arm[2]);
      rig[`fore${s}`].rotation.set(fore[0], 0, 0);
      rig[`leg${s}`].rotation.set(leg[0], leg[1], leg[2]);
      rig[`shin${s}`].rotation.set(shin[0], 0, 0);
      rig[`foot${s}`].rotation.set(foot, 0, 0);
    }
  }

  function gait(phase: number, o: ThreeGaitOptions): ThreeHumanoidPose {
    const a = phase * TAU, c = Math.cos(a), s = Math.sin(a);
    const sl = o.strideL ?? o.stride, sr = o.strideR ?? o.stride;
    const ll = o.liftL ?? o.lift, lr = o.liftR ?? o.lift;
    const roll = o.roll ?? 0, twist = o.twist ?? 0, lean = o.lean ?? 0;
    const elbow = o.elbow ?? 0.3;
    return {
      hips: [(o.sway ?? 0) * s, -(o.bob ?? 1) * (0.5 + 0.5 * Math.cos(2 * a)), 0, o.hipRx ?? 0, (o.hipRy ?? 0) * c, roll * s],
      torso: [lean, twist * c, -roll * s * 0.6],
      head: [o.headRx ?? -lean * 0.6, -twist * c * 0.5, (o.headRz ?? 0) * s],
      stepL: [sl * c, ll * Math.max(0, -s)],
      stepR: [-sr * c, lr * Math.max(0, s)],
      armL: [(o.armL ?? 0.5) * c + (o.armL0 ?? 0), 0, o.armLz ?? 0.14],
      armR: [-(o.armR ?? 0.5) * c + (o.armR0 ?? 0), 0, o.armRz ?? -0.14],
      foreL: [-(elbow + 0.3 * Math.max(0, -c))],
      foreR: [-(o.elbowR ?? elbow + 0.3 * Math.max(0, c))],
    };
  }

  function handAnchor(rig: ThreeHumanoidRig): Record<string, ThreeVec3Like> {
    return { hand: rig.handR.getWorldPosition(new THREE.Vector3()) };
  }

  /**
   * Oriented 3D->2D hand socket (`[x, y, angleRad, zBias]`): projects `handR`'s grip origin, local tool-shaft axis
   * (default `[0, 0, 1]` = anatomical thumb/tool shaft axis), and front/back occlusion relative to `hips`!
   */
  function handSocket(
    rig: ThreeHumanoidRig,
    localAxis: readonly [number, number, number] = [0, 0, 1],
  ): Record<string, ThreeSocketInput> {
    rig.handR.updateMatrixWorld(true);
    rig.hips.updateMatrixWorld(true);
    const pos = rig.handR.getWorldPosition(new THREE.Vector3());
    const tip = new THREE.Vector3(localAxis[0] * 10, localAxis[1] * 10, localAxis[2] * 10).applyMatrix4(
      rig.handR.matrixWorld,
    );
    const ref = rig.hips.getWorldPosition(new THREE.Vector3());
    return { hand: { pos, tip, ref } };
  }

  /**
   * Full 2x2 projected 3D->2D hand basis socket (`[x, y, angleRad, zBias, ux, uy, vx, vy]`):
   * projects both the 3D tool-shaft unit vector (`localShaftAxis`, default `[0, 0, 1]`) and orthogonalized
   * blade/transverse unit vector (`localBladeAxis`, default `[0, -1, 0]`) so `@holtjs/stage@>=0.10.0`
   * `syncAttachment` solves exact perspective foreshortening + 45°/30° isometric shear + per-clip wrist angles!
   */
  function handBasisSocket(
    rig: ThreeHumanoidRig,
    localShaftAxis: readonly [number, number, number] = [0, 0, 1],
    localBladeAxis: readonly [number, number, number] = [0, -1, 0],
  ): Record<string, ThreeSocketInput> {
    rig.handR.updateMatrixWorld(true);
    rig.hips.updateMatrixWorld(true);
    const u = new THREE.Vector3(localShaftAxis[0], localShaftAxis[1], localShaftAxis[2]).normalize();
    const rawV = new THREE.Vector3(localBladeAxis[0], localBladeAxis[1], localBladeAxis[2]);
    rawV.addScaledVector(u, -rawV.dot(u));
    if (rawV.length() < 1e-5) {
      rawV.set(Math.abs(u.y) < 0.9 ? 0 : 1, Math.abs(u.y) < 0.9 ? -1 : 0, 0);
      rawV.addScaledVector(u, -rawV.dot(u));
    }
    rawV.normalize();
    const pos = rig.handR.getWorldPosition(new THREE.Vector3());
    const tip = u.clone().multiplyScalar(10).applyMatrix4(rig.handR.matrixWorld);
    const bladeTip = rawV.clone().multiplyScalar(10).applyMatrix4(rig.handR.matrixWorld);
    const ref = rig.hips.getWorldPosition(new THREE.Vector3());
    return { hand: { pos, tip, bladeTip, ref } };
  }

  function boot(d: { w: number; h: number; d: number; z: number; sole: number }, color: number | unknown) {
    return group(at(box(d.w, d.h, d.d, color), 0, -d.sole + d.h / 2, d.z));
  }

  return {
    ...kit,
    cap,
    ring,
    rag,
    spike,
    solveLeg,
    humanoid,
    REST,
    apply,
    gait,
    handAnchor,
    handSocket,
    handBasisSocket,
    boot,
  };
}
