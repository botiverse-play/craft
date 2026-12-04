// Analytical Zero-Three.js 3D -> 2D Pixel Character, Humanoid, Monster & Oblique Prop Baker (`@holtjs/craft/rig3d`).
// Pure zero-DOM TypeScript (~0.4 ms/frame CPU analytical raycaster + 4-shade crescent ramps + 9 projected sockets).

import {
  BUILTIN_ANIM_FRAMES,
  compileCustomBodySpec,
  evaluateBuiltinPose,
  evaluateRigClip,
  projectAllSockets2D,
  rigClipFrameCount,
  type ProjectedSocket2D,
  type RigBodyKey,
  type RigBodySpec,
  type RigClip,
  type RigCosmeticSpec,
  type RigCustomBodySpec,
  type RigDecorPropSpec,
  type RigSocketName,
} from './rig3d/rig.ts';
import {
  DEFAULT_RIG_COLORS,
  parseHexRgb,
  renderRigPose,
  type RigLookColors,
} from './rig3d/rig-render.ts';
import { bakeNormalMapRgba } from './tilemap.ts';

export * from './rig3d/rig.ts';
export * from './rig3d/rig-render.ts';

export interface DirectionalSheetRowSpec {
  /** Clip name (`'idle'`, `'walk'`, `'run'`, etc.) or a custom declarative `RigClip`. */
  readonly clip: string | RigClip;
  /** Row identifier in output metadata (defaults to clip string or `clip.id`). */
  readonly name?: string;
}

export interface BakeCharacterSheetOptions {
  readonly cellSize?: number; // default 32
  readonly ss?: number; // supersampling factor, default 2
  /** Directions to bake: `4` = `[S(0), E(4), N(8), W(12)]`, `8` = `0,2,4,6,8,10,12,14`. Default `4`. */
  readonly dirs?: 4 | 8;
  readonly rows?: readonly DirectionalSheetRowSpec[];
  readonly colors?: RigLookColors;
  readonly cosmetics?: readonly RigCosmeticSpec[];
  readonly bakeNormals?: boolean;
}

export interface CharacterFrameMeta {
  readonly key: string;
  readonly clip: string;
  readonly dirIndex: number;
  readonly dir16: number;
  readonly frame: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly sockets: Readonly<Record<RigSocketName, ProjectedSocket2D>>;
}

export interface BakedCharacterSheet {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly columns: number;
  readonly rowCount: number;
  readonly rgba: Uint8ClampedArray;
  readonly normalRgba?: Uint8ClampedArray;
  readonly frames: readonly CharacterFrameMeta[];
}

/**
 * Bake a complete multi-direction (`4-dir` S/E/N/W or `8-dir`) × multi-animation pixel-art character spritesheet
 * with per-frame projected 2D socket coordinates (`handR`, `handL`, `headTop`, `back`, ...) and optional Sobel normal map.
 */
export function bakeDirectionalCharacterSheet(
  bodyOrCustom: RigBodyKey | RigBodySpec | RigCustomBodySpec,
  opts: BakeCharacterSheetOptions = {},
): BakedCharacterSheet {
  const isCustomSpec = typeof bodyOrCustom === 'object' && 'base' in bodyOrCustom;
  const body: RigBodyKey | RigBodySpec = isCustomSpec
    ? compileCustomBodySpec(bodyOrCustom)
    : bodyOrCustom;

  const resolvedColors: RigLookColors = opts.colors ?? (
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

  const cellSize = opts.cellSize ?? 32;
  const ss = opts.ss ?? 2;
  const dirsCount = opts.dirs ?? 4;
  const dir16List = dirsCount === 8 ? [0, 2, 4, 6, 8, 10, 12, 14] : [0, 4, 8, 12];
  const rowSpecs: readonly DirectionalSheetRowSpec[] = opts.rows ?? [
    { clip: 'idle', name: 'idle' },
    { clip: 'walk', name: 'walk' },
  ];

  // Determine max frame columns across all requested clips
  let maxFrames = 1;
  const resolvedRows = rowSpecs.map((r) => {
    const frameCount = typeof r.clip === 'string'
      ? (BUILTIN_ANIM_FRAMES[r.clip]?.frames ?? 4)
      : rigClipFrameCount(r.clip);
    if (frameCount > maxFrames) maxFrames = frameCount;
    const name = r.name ?? (typeof r.clip === 'string' ? r.clip : r.clip.id);
    return { clip: r.clip, name, frameCount };
  });

  const totalRows = resolvedRows.length * dir16List.length;
  const width = maxFrames * cellSize;
  const height = totalRows * cellSize;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const frames: CharacterFrameMeta[] = [];

  let rowCursor = 0;
  for (const row of resolvedRows) {
    for (let dIdx = 0; dIdx < dir16List.length; dIdx++) {
      const dir16 = dir16List[dIdx];
      for (let f = 0; f < row.frameCount; f++) {
        const pose = typeof row.clip === 'string'
          ? evaluateBuiltinPose(body, row.clip, f, dir16)
          : evaluateRigClip(
              body,
              row.clip,
              row.clip.loop ? f / row.frameCount : row.frameCount > 1 ? f / (row.frameCount - 1) : 0,
              dir16,
            );
        const cell = renderRigPose(pose, {
          cellSize,
          ss,
          colors: resolvedColors,
          cosmetics: opts.cosmetics,
        });

        const ox = f * cellSize;
        const oy = rowCursor * cellSize;
        for (let y = 0; y < cellSize; y++) {
          const srcOff = y * cellSize * 4;
          const dstOff = ((oy + y) * width + ox) * 4;
          rgba.set(cell.rgba.subarray(srcOff, srcOff + cellSize * 4), dstOff);
        }

        frames.push({
          key: `${row.name}_d${dIdx}_f${f}`,
          clip: row.name,
          dirIndex: dIdx,
          dir16,
          frame: f,
          x: ox,
          y: oy,
          w: cellSize,
          h: cellSize,
          sockets: projectAllSockets2D(pose),
        });
      }
      rowCursor++;
    }
  }

  const normalRgba = opts.bakeNormals !== false
    ? bakeNormalMapRgba(rgba, width, height, { strength: 2.5 })
    : undefined;

  return {
    width,
    height,
    cellSize,
    columns: maxFrames,
    rowCount: totalRows,
    rgba,
    ...(normalRgba ? { normalRgba } : {}),
    frames,
  };
}

// ---- Ready-to-Use Graveyard Keeper / Dark-Fantasy Pixel-Art Presets ----

const KEEPER_BODY_SPEC: RigCustomBodySpec = {
  id: 'craft:graveyard:keeper',
  name: 'Graveyard Keeper',
  base: 'A',
  category: 'character',
  head: { c: [0, 6.9, 0.3], r: [8.8, 7.6, 8.0], sq: 2.5 },
  torso: { c: [0, 7.4, -0.1], r: [6.8, 6.2, 5.8], sq: 2.6 },
  belly: { c: [0, 6.5, 2.5], r: [4.8, 4.6, 3.8] },
  muzzle: { c: [0, -2.6, 6.8], r: [4.2, 2.5, 2.2] },
  nose: [0, -0.9, 8.6],
  ear: { hidden: true },
  blush: { hidden: true },
  tail: { hidden: true },
  eye: { x: 3.4, y: 1.2, style: 'dot' },
  colors: {
    head: '#f1c69e',
    muzzle: '#5c3a24', // full bearded lower face!
    nose: '#d99b72',
    torso: '#2f4562',  // slate-indigo keeper tunic
    belly: '#7c5333',  // tanned leather apron
    arm: '#3a5475',
    feet: '#2b211b',
  },
  defaultColors: {
    scarf: '#7c2d12', // weathered dark-russet cloak collar
  },
  extras: [
    {
      bone: 'head',
      primitives: [
        // Medieval cloth cowl / hood framing head
        { shape: 'ellipsoid', pos: [0, 2.2, -1.2], size: [9.4, 7.2, 8.6], color: '#24354d' },
        { shape: 'cone', pos: [0, 6.8, -3.2], size: [5.2, 6.5, 5.2], rot: [-0.55, 0, 0], color: '#24354d' },
      ],
    },
    {
      bone: 'hips',
      primitives: [
        // Brass-buckled belt
        { shape: 'cylinder', pos: [0, 4.8, 0.2], size: [6.9, 1.8, 6.0], color: '#3b2618' },
        { shape: 'box', pos: [0, 4.8, 5.9], size: [1.5, 1.2, 0.7], color: '#eab308' },
      ],
    },
  ],
};

const ZOMBIE_BODY_SPEC: RigCustomBodySpec = {
  id: 'craft:graveyard:zombie',
  name: 'Risen Zombie',
  base: 'A',
  category: 'character',
  head: { c: [0, 6.4, 1.1], r: [8.6, 7.4, 7.8], sq: 2.6 },
  torso: { c: [0, 7.0, 0.2], r: [6.5, 5.9, 5.5], sq: 2.5 },
  belly: { c: [0, 6.4, 2.3], r: [4.5, 4.2, 3.6] },
  muzzle: { c: [0, -2.8, 6.5], r: [3.2, 1.8, 1.8] },
  nose: null,
  ear: { hidden: true },
  blush: { hidden: true },
  tail: { hidden: true },
  eye: { x: 3.5, y: 0.9, style: 'dot' },
  colors: {
    head: '#6b8e67',
    muzzle: '#476146',
    eye: '#f59e0b',   // eerie amber-glow eyes
    torso: '#3f3b4d', // tattered plum-charcoal coat
    belly: '#565264',
    arm: '#6b8e67',
    feet: '#292524',
  },
  defaultColors: {
    scarf: null, // zombies wear no scarf!
  },
};

const IRON_AXE_COSMETIC: RigCosmeticSpec = {
  id: 'craft:tool:iron-axe',
  name: 'Iron Woodcutter Axe',
  socket: 'handR',
  slot: 'hand',
  primitives: [
    { shape: 'cylinder', pos: [0, 3.2, 0], size: [0.85, 11.5, 0.85], color: '#854d0e' },
    { shape: 'box', pos: [0, 7.2, 2.0], size: [1.1, 2.6, 2.8], color: '#94a3b8' },
    { shape: 'box', pos: [0, 7.2, 4.1], size: [0.7, 3.2, 0.9], color: '#e2e8f0' },
  ],
};

const BLAZING_TORCH_COSMETIC: RigCosmeticSpec = {
  id: 'craft:tool:torch',
  name: 'Watchman Torch',
  socket: 'handL',
  slot: 'hand',
  primitives: [
    { shape: 'cylinder', pos: [0, 3.0, 0], size: [0.9, 9.5, 0.9], color: '#78350f' },
    { shape: 'cylinder', pos: [0, 7.2, 0], size: [1.5, 2.2, 1.5], color: '#451a03' },
    { shape: 'cone', pos: [0, 10.2, 0], size: [2.3, 5.2, 2.3], color: '#f97316' },
    { shape: 'ellipsoid', pos: [0, 9.2, 0], size: [1.5, 2.0, 1.5], color: '#fde047', shade: 'flat', outline: false },
  ],
};

const CHOP_CLIP: RigClip = {
  id: 'craft:anim:chop',
  name: 'Overhead Chop',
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

const SHAMBLE_CLIP: RigClip = {
  id: 'craft:anim:shamble',
  name: 'Zombie Shamble',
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

const TOMBSTONE_PROP: RigDecorPropSpec = {
  id: 'craft:prop:tombstone',
  name: 'Carved Stone Tombstone',
  group: 'decor',
  tilesW: 1,
  tilesD: 1,
  frameW: 32,
  frameH: 40,
  dirs: 4,
  baseY: 36,
  solidMask: 1,
  primitives: [
    { shape: 'box', pos: [0, 2.0, 0], size: [9.2, 2.0, 5.6], color: '#64748b' },
    { shape: 'box', pos: [0, 9.5, 0], size: [7.2, 7.5, 3.2], color: '#94a3b8' },
    { shape: 'cylinder', pos: [0, 16.5, 0], size: [7.2, 6.4, 3.2], rot: [Math.PI * 0.5, 0, 0], color: '#94a3b8' },
    // Carved stone cross relief on front face
    { shape: 'box', pos: [0, 12.5, 3.3], size: [1.1, 4.8, 0.7], color: '#cbd5e1' },
    { shape: 'box', pos: [0, 14.0, 3.3], size: [3.2, 1.1, 0.7], color: '#cbd5e1' },
    // Moss tuft at base
    { shape: 'ellipsoid', pos: [-5.6, 2.2, 3.6], size: [3.2, 1.8, 2.2], color: '#4d7c0f' },
  ],
};

const WOODEN_CHEST_PROP: RigDecorPropSpec = {
  id: 'craft:prop:wooden-chest',
  name: 'Iron-Banded Storage Chest',
  group: 'decor',
  tilesW: 1,
  tilesD: 1,
  frameW: 32,
  frameH: 36,
  dirs: 4,
  baseY: 32,
  solidMask: 1,
  primitives: [
    { shape: 'box', pos: [0, 5.2, 0], size: [9.5, 5.2, 6.8], color: '#92400e' },
    { shape: 'cylinder', pos: [0, 10.4, 0], size: [6.8, 19.0, 4.2], rot: [0, 0, Math.PI * 0.5], color: '#b45309' },
    { shape: 'box', pos: [-5.8, 6.4, 0], size: [1.1, 6.4, 7.2], color: '#475569' },
    { shape: 'box', pos: [5.8, 6.4, 0], size: [1.1, 6.4, 7.2], color: '#475569' },
    { shape: 'box', pos: [0, 6.6, 7.0], size: [1.8, 2.2, 0.9], color: '#eab308' },
  ],
};

const STONE_FURNACE_PROP: RigDecorPropSpec = {
  id: 'craft:prop:stone-furnace',
  name: 'Stone Smelting Furnace',
  group: 'decor',
  tilesW: 2,
  tilesD: 2,
  frameW: 44,
  frameH: 52,
  dirs: 4,
  baseY: 46,
  solidMask: 15,
  light: { tone: 'warm', r: 3.5, flicker: true },
  primitives: [
    { shape: 'box', pos: [0, 2.4, 0], size: [13.5, 2.4, 11.5], color: '#475569' },
    { shape: 'cylinder', pos: [0, 12.0, -1.0], size: [11.5, 16.0, 10.5], color: '#64748b' },
    { shape: 'cylinder', pos: [0, 25.0, -2.5], size: [5.8, 14.0, 5.8], color: '#475569' },
    // Glowing ember mouth
    { shape: 'box', pos: [0, 7.5, 8.8], size: [5.2, 4.4, 2.2], color: '#ea580c' },
    { shape: 'ellipsoid', pos: [0, 6.8, 9.8], size: [3.6, 2.5, 1.4], color: '#fde047', shade: 'flat', outline: false },
  ],
};

const ARROW_TOWER_PROP: RigDecorPropSpec = {
  id: 'craft:prop:arrow-tower',
  name: 'Graveyard Watch Arrow Tower',
  group: 'game',
  tilesW: 2,
  tilesD: 2,
  frameW: 44,
  frameH: 60,
  dirs: 1,
  baseY: 54,
  solidMask: 15,
  primitives: [
    // Heavy stone foundation
    { shape: 'box', pos: [0, 6.0, 0], size: [12.5, 6.0, 11.5], color: '#64748b' },
    // Timber watchtower shaft
    { shape: 'box', pos: [0, 19.5, 0], size: [9.5, 10.5, 9.0], color: '#78350f' },
    // Battlement platform & corner merlons
    { shape: 'box', pos: [0, 31.0, 0], size: [12.0, 2.4, 11.2], color: '#92400e' },
    { shape: 'box', pos: [-8.5, 35.0, 7.8], size: [3.2, 2.6, 3.0], color: '#475569' },
    { shape: 'box', pos: [8.5, 35.0, 7.8], size: [3.2, 2.6, 3.0], color: '#475569' },
    { shape: 'cone', pos: [0, 42.5, 0], size: [12.8, 12.0, 12.0], color: '#1e3a8a' },
  ],
};

const ANCIENT_PINE_PROP: RigDecorPropSpec = {
  id: 'craft:prop:ancient-pine',
  name: 'Darkwood Pine Tree',
  group: 'nature',
  tilesW: 1,
  tilesD: 1,
  frameW: 44,
  frameH: 58,
  dirs: 1,
  baseY: 52,
  solidMask: 1,
  primitives: [
    { shape: 'cylinder', pos: [0, 7.0, 0], size: [3.4, 14.0, 3.4], color: '#78350f' },
    { shape: 'cone', pos: [0, 19.0, 0], size: [14.0, 16.0, 13.0], color: '#166534' },
    { shape: 'cone', pos: [0, 29.5, 0], size: [11.2, 15.0, 10.5], color: '#15803d' },
    { shape: 'cone', pos: [0, 39.0, 0], size: [7.8, 13.0, 7.5], color: '#22c55e' },
  ],
};

export const GRAVEYARD_PRESETS = {
  keeperBody: KEEPER_BODY_SPEC,
  zombieBody: ZOMBIE_BODY_SPEC,
  cosmetics: {
    ironAxe: IRON_AXE_COSMETIC,
    blazingTorch: BLAZING_TORCH_COSMETIC,
  },
  clips: {
    chop: CHOP_CLIP,
    shamble: SHAMBLE_CLIP,
  },
  props: {
    tombstone: TOMBSTONE_PROP,
    woodenChest: WOODEN_CHEST_PROP,
    stoneFurnace: STONE_FURNACE_PROP,
    arrowTower: ARROW_TOWER_PROP,
    ancientPine: ANCIENT_PINE_PROP,
  },
} as const;
