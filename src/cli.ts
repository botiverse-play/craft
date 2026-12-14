// Zero-Dependency `craft` Command-Line Engine (`@holtjs/craft/cli`).
// Pure ES2022 TypeScript (`0` static `node:*` imports) — pairs with `bin/craft.mjs` & `skills/craft/SKILL.md`.

import {
  STYLE_PRESETS_3D,
  createCozyChibiVillagerGlb,
  createStylizedQuadrupedGlb,
  createTripo3DClient,
  inspectGlbBytes3D,
  normalizeGlbBytes3D,
  runStylizedCharacterPipeline3D,
  type CozyVillagerHeadwear3D,
  type Stylized3DPresetId,
} from './ai3d.ts';
import {
  HD_ISO_PRESETS,
  bakeHdCharacterSheet,
  bakeHdDualGridSheet,
  renderHdPropSheet,
} from './hd3d.ts';
import { renderContactSheet } from './inspect.ts';
import { encodePngRgba } from './pixel.ts';
import {
  NATIVE_ALPHA_NOISE_FLOOR_25D,
  PORTRAIT_EXTENDED_LAYERS_25D,
  PORTRAIT_LAYERS_25D,
  PORTRAIT_PRESETS_25D,
  PORTRAIT_VOWELS_25D,
  applyPortraitLayoutTweaks25D,
  assembleInteractionsLayers25D,
  createMultimodalPortraitDecomposer25D,
  decodeImageRgbaAsync25D,
  decomposeCompositeSheetsToLayers25D,
  encodeJpegRgba25D,
  normalizeReferencePortrait25D,
  packPortraitBundle25D,
  parsePortraitDeformTune25D,
  parsePortraitLayerTweaks25D,
  renderPortraitQaSheet25D,
  runPortraitAutoRigPipeline25D,
  serializePortraitBundleJson25D,
  verifyPortraitBundle25D,
  type ChromaKeyOptions25D,
  type NativeAuxiliarySpriteRgba25D,
  type PortraitApiMode25D,
  type PortraitDeformTune25D,
  type PortraitLayerId25D,
  type PortraitLayerTweakSpec25D,
  type PortraitLayoutFile25D,
  type PortraitPresetId25D,
  type RawPortraitLayerRgba25D,
} from './portrait25d.ts';
import {
  PIXEL_FANTASY_PRESETS,
  RIG_BODY_KEYS,
  bakeDirectionalCharacterSheet,
  renderDecorPropSheet,
  type RigBodyKey,
} from './rig3d.ts';
import { bakePixelBlob47Sheet, bakePixelDualGridSheet, type TerrainTextureStyle } from './tilemap.ts';
import { encodeApngRgba, renderWashPreview, washPixelSheet, type WashOptions } from './wash.ts';

export const CRAFT_CLI_VERSION = '0.13.0';

export interface CraftCliIo {
  writeStdout(text: string): void;
  writeStderr(text: string): void;
  writeFile(filePath: string, bytes: Uint8Array): void | Promise<void>;
  readFile(filePath: string): Uint8Array | Promise<Uint8Array>;
  mkdirp(dirPath: string): void | Promise<void>;
  joinPath(...segments: string[]): string;
  dirname(filePath: string): string;
  getEnv?(varName: string): string | undefined;
  readStdin?(): Uint8Array | Promise<Uint8Array>;
}

export interface ParsedCraftCliArgs {
  readonly command: string;
  readonly positionals: readonly string[];
  readonly flags: Readonly<Record<string, string | boolean>>;
}

export function parseCraftCliArgs(argv: readonly string[]): ParsedCraftCliArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  let i = 0;
  while (i < argv.length) {
    const arg = argv[i]!;
    if (arg === '--') {
      for (let j = i + 1; j < argv.length; j++) positionals.push(argv[j]!);
      break;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq > 2) {
        const rawKey = arg.slice(2, eq);
        const rawVal = arg.slice(eq + 1);
        if (rawKey.startsWith('no-') && rawKey.length > 3) {
          flags[rawKey.slice(3)] = rawVal === 'false' || rawVal === '0';
        } else {
          flags[rawKey] = rawVal;
        }
      } else {
        const key = arg.slice(2);
        if (key.startsWith('no-') && key.length > 3) {
          flags[key.slice(3)] = false;
        } else {
          const next = argv[i + 1];
          if (next !== undefined && !next.startsWith('-')) {
            flags[key] = next;
            i++;
          } else {
            flags[key] = true;
          }
        }
      }
    } else if (arg === '-h') {
      flags.help = true;
    } else if (arg === '-v') {
      flags.version = true;
    } else {
      positionals.push(arg);
    }
    i++;
  }
  const command = positionals[0] ?? '';
  return {
    command,
    positionals: command ? positionals.slice(1) : [],
    flags,
  };
}

const HELP_TEXT = `Holt Craft CLI (@holtjs/craft v${CRAFT_CLI_VERSION})
Zero-dependency 2:1 isometric HD 3D & pixel sprite baker, autotiler, contact-sheet QA & stylized 3D .glb pipeline.

Usage:
  craft <command> [options]

Commands:
  presets                         List built-in HD 3D, pixel-art, tileset & stylized 3D .glb presets
  bake-hd                         Bake smooth 2:1 isometric 3x3 SSAA HD 3D character, prop or Dual-Grid terrain PNGs
  bake-pixel                      Bake crisp pixel-art directional character sheets, props or Dual-Grid/Blob47 tilesets
  ai3d                            Generate & ground-normalize a rigged stylized chibi villager or quadruped 3D .glb
  rig-25d                         Auto-rig a single 2D portrait into a 17-layer 2.5D deformable character bundle + 6-pose QA sheet
  wash <picture.png|jpg>          Wash an AI-drawn blocky "pixel art" picture into clean true-pixel frames on one ground line
  inspect-glb <file.glb>          Inspect (and optionally ground-normalize) a binary glTF 2.0 .glb asset

Examples:
  craft presets --json
  craft bake-hd --preset explorerBody --normals --contact-sheet --out-dir ./assets/explorer
  craft bake-hd --kind terrain --base-color "#22c55e" --tile-size 64 --out-dir ./assets/turf
  craft bake-pixel --preset keeperBody --dirs 4 --contact-sheet --out-dir ./assets/keeper
  craft bake-pixel --tileset blob47 --base-color "#94a3b8" --style stone_wall --out-dir ./assets/walls
  craft ai3d --name Clover --headwear leaf-sprout --outfit "#6ab089" --out ./assets/clover.glb
  craft rig-25d --in ./portrait.png --api-key "<token>" --model gemini-nano-banana-3 --out-dir ./assets/hero25d
  craft rig-25d --preset scholar-mage --name Lyra --contact-sheet --out-dir ./assets/lyra25d
  craft wash ./walk-sheet.png --layout 2x4 --out-dir ./assets/courier-walk
  craft inspect-glb ./raw.glb --normalize --height 1.35 --out ./normalized.glb --json

Run "craft <command> --help" (e.g. "craft rig-25d --help") for command-specific flags.
`;

const WASH_HELP_TEXT = `craft wash (@holtjs/craft v${CRAFT_CLI_VERSION})
Wash a picture that an image model drew as big blocky "pixel art" (any size, PNG or JPEG) into clean
true-pixel sprite frames: the block size is measured from the picture, each block becomes one pixel,
the key-colour background (and its fringe and specks) is removed, and every frame is placed in one
cell size on one ground line, centred on the body.

Usage:
  craft wash <picture.png|jpg> --out-dir <dir> [options]

Writes: strip.png (1x frames, transparent), preview.png and anim.png (zoomed strip and looping APNG on a flat
        backdrop, for looking at), report.json

Options:
  --in <path>              Input picture (also accepted as first positional arg)
  --out-dir <dir>          Required output directory
  --layout <RxC>           Known sheet layout, rows x columns (e.g. 2x4); default: find sprites freely
  --block <n|x,y>          Known block size in source pixels; default: measured from colour edges
  --grid <CxR>             Known block count across the whole picture (columns x rows)
  --key <auto|none|#HEX>   Background key colour (default: auto = dominant border colour)
  --key-tolerance <n>      RGB distance that still counts as the key colour (default: 72)
  --no-despill             Keep key-tinted pixels enclosed inside a sprite
  --speck <n>              Remove detached parts of at most n pixels (default: 2; 0 keeps them)
  --merge-gap <n>          Parts closer than n blocks are one character (default: 3)
  --cell <n|WxH>           Output cell size in true pixels (default: fits the largest frame)
  --padding <n>            Margin around the largest frame when the cell is fitted (default: 1)
  --ground <frame|row>     frame (default): all frames on one ground line; row: keep vertical motion per sheet row
  --anchor <body|box>      Horizontal centring: body mass (default) or bounding box
  --columns <n>            Frames per row in strip.png (default: all in one row)
  --frames                 Also write frames/00.png, frames/01.png, ...
  --preview-scale <n>      Zoom of preview.png and anim.png (default: 4)
  --preview-bg <#HEX>      Backdrop of preview.png and anim.png (default: #5c8a4e)
  --fps <n>                Speed of anim.png (default: 8)
  --json                   Print machine-readable JSON summary (or { ok: false, error } on failure) to stdout

Examples:
  npx @holtjs/craft wash ./walk-sheet.png --layout 2x4 --out-dir ./out/courier-walk --json
  npx @holtjs/craft wash ./character.png --cell 64 --out-dir ./out/courier
`;

function parsePairFlag(raw: string, name: string): [number, number] {
  const parts = raw.split(/[x,]/i).map((p) => Number(p.trim()));
  if (parts.length === 1 && Number.isFinite(parts[0]!) && parts[0]! > 0) return [parts[0]!, parts[0]!];
  if (parts.length !== 2 || !parts.every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error(`--${name} expects a positive number or pair like 2x4, got "${raw}"`);
  }
  return [parts[0]!, parts[1]!];
}

const RIG_25D_HELP_TEXT = `craft rig-25d (@holtjs/craft v${CRAFT_CLI_VERSION})
Auto-rig a single 2D character portrait (PNG or JPEG) into a 17..19-layer native-alpha RGBA
deformable 2.5D character bundle (atlas.png + portrait25d.json), editable layer workspace
(layers/*.png + raw/* + rig-layout.json), and 384x384 6-pose extreme-angle QA contact sheet.
Defaults to Gemini Nano Banana 3 native Interactions API (POST /v1beta/interactions, Api-Revision: 2026-05-20)
returning 10 full-canvas 2K RGBA body layers + 10 zoomed 1K RGBA facial layers with 0-pixel-offset registration.

Usage:
  craft rig-25d --in <portrait.png|jpg> --api-key-file <path> --out-dir <dir> [options]
  craft rig-25d --out-dir <dir> --repack [--tweak "<layer>:dx=...,dy=...,scale=..."]
  craft rig-25d --out-dir <dir> --only-pass <body|head> --api-key-file <path> [--hint "..."]
  craft rig-25d --preset <scholar-mage|island-ranger|cyber-idol> --out-dir <dir> [options]

Options:
  --in <path>                 Input 2D character portrait image (PNG or JPEG; also accepted as first positional arg)
  --out-dir <dir>             Required output directory for atlas.png, portrait25d.json, layers/*.png, rig-layout.json & contact-sheet.png
  --api-key-file <path>       Read API token from a local file (recommended; avoids shell history exposure)
  --api-key-env <VAR>         Read API token from the named environment variable
  --api-key-stdin             Read API token from standard input
  --api-key <token>           Pass API token directly (x-goog-api-key)
  --api-mode <mode>           API protocol: interactions (default, native 10-layer RGBA PNG) | generate-content (legacy sprite sheet)
  --model <id>                Multimodal image model ID (default: gemini-nano-banana-3)
  --endpoint <url>            Base v1beta endpoint URL (default: https://generativelanguage.googleapis.com/v1beta)
  --timeout-ms <ms>           Per-request HTTP timeout in milliseconds (default: 360000 for interactions, 75000 for generate-content)
  --retries <n>               Automatic HTTP retry count on timeout, 429, or 5xx (default: 1 for interactions, 2 for generate-content)
  --name <name>               Character bundle identifier (default: input filename stem, or AstralScholar)
  --hint <text>               Optional short character description hint for occluded-layer inpainting
  --preset <id>               Procedural archetype (scholar-mage | island-ranger | cyber-idol)
  --offline                   Skip remote API decomposition and synthesize offline procedural layers
  --repack                    Zero-API local rebuild from <out-dir>/layers/*.png + rig-layout.json (or cached raw/* layers when --rekey is set)
  --rekey                     With --repack: re-assemble from cached <out-dir>/raw/* locally (0 API calls, 0 registration shift)
  --tweak <expr>              Idempotent per-layer offset/scale/visibility tweaks (dx > 0 = right, dy > 0 = up; supports all 19 layer IDs incl. ears & nose), e.g. "collar_ribbon:dy=0.03,scale=1.15;ears:dx=-0.01;cloak_back:visible=false"
  --tune <expr>               Idempotent 2.5D deformer fine-tuning multipliers (0..3, default 1.0; persisted in rig-layout.json & portrait25d.json), keys: turnScale, nodScale, rollScale, depthParallax, cheekProfile, jawDrop, mouthOpenScale, mouthWidthScale, eyeGazeScale, browScale, hairSway, bodyFollow (e.g. "jawDrop=0.6,depthParallax=1.15,turnScale=0.95,hairSway=1.2")
  --despill <0..2>            2D-EDT 5px boundary chroma-spill suppression strength for generate-content sheets (default: 1.15)
  --chroma-tolerance <0.4..2> Background chroma-key distance tolerance multiplier for generate-content sheets (default: 1.0)
  --alpha-trim <0..3>         Alpha noise/fringe trim multiplier (default: 0.85)
  --chroma-key <#HEX>         Explicit chroma backdrop hex override for generate-content mode (#00FF00 | #0048FF | #00FFFF | #FF00FF)
  --only-pass <body|head>     Re-run only 1 API pass (body OR head) and reuse cached raw layers for the other pass
  --head-crop <x0,y0,x1,y1>   Normalized [0..1] crop box override for zoomed head pass
  --cell-size <px>            Per-pose cell resolution in contact-sheet.png (default: 384, 2x supersampled)
  --no-contact-sheet          Skip rendering contact-sheet.png (enabled by default)
  --json                      Print machine-readable JSON summary (or { ok: false, error } on failure) to stdout

Examples:
  npx @holtjs/craft rig-25d --in ./character.jpg --api-key-file ./token.txt --out-dir ./out/hero25d --json
  npx @holtjs/craft rig-25d --out-dir ./out/hero25d --repack --tweak "collar_ribbon:dy=0.03,scale=1.12;nose:dy=0.005"
  npx @holtjs/craft rig-25d --out-dir ./out/hero25d --only-pass head --api-key-file ./token.txt --hint "clean oval face without bangs"
  npx @holtjs/craft rig-25d --preset scholar-mage --name Lyra --out-dir ./out/lyra25d
`;

function defaultJoinPath(...parts: string[]): string {
  return parts
    .filter((p) => p.length > 0)
    .join('/')
    .replace(/\/+/g, '/');
}

function defaultDirname(filePath: string): string {
  const norm = filePath.replace(/\\/g, '/');
  const idx = norm.lastIndexOf('/');
  return idx <= 0 ? '.' : norm.slice(0, idx);
}

function encodeUtf8Bytes(text: string): Uint8Array {
  const G = globalThis as unknown as { TextEncoder?: new () => { encode(s: string): Uint8Array } };
  if (G.TextEncoder) {
    return new G.TextEncoder().encode(text);
  }
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

function strFlag(flags: Readonly<Record<string, string | boolean>>, key: string, fallback = ''): string {
  const v = flags[key];
  return typeof v === 'string' ? v : fallback;
}

function numFlag(flags: Readonly<Record<string, string | boolean>>, key: string, fallback: number): number {
  const v = flags[key];
  if (typeof v !== 'string') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function boolFlag(flags: Readonly<Record<string, string | boolean>>, key: string, fallback = false): boolean {
  const v = flags[key];
  if (v === undefined) return fallback;
  if (typeof v === 'boolean') return v;
  return v !== 'false' && v !== '0';
}

function emitError(io: CraftCliIo, asJson: boolean, command: string, message: string): number {
  const clean = message.trim();
  io.writeStderr(`${clean}\n`);
  if (asJson) {
    io.writeStdout(
      JSON.stringify(
        {
          ok: false,
          command: command || null,
          error: clean,
        },
        null,
        2,
      ) + '\n',
    );
  }
  return 1;
}

function decodeUtf8Bytes(bytes: Uint8Array): string {
  const G = globalThis as unknown as { TextDecoder?: new () => { decode(b: Uint8Array): string } };
  return G.TextDecoder
    ? new G.TextDecoder().decode(bytes)
    : Array.from(bytes, (b) => String.fromCharCode(b)).join('');
}

async function tryReadFileOptional(io: CraftCliIo, filePath: string): Promise<Uint8Array | undefined> {
  try {
    return await io.readFile(filePath);
  } catch {
    return undefined;
  }
}
function emitOutput(io: CraftCliIo, asJson: boolean, payload: Record<string, unknown>, humanSummary: string): void {
  if (asJson) {
    io.writeStdout(JSON.stringify(payload, null, 2) + '\n');
  } else {
    io.writeStdout(humanSummary + '\n');
  }
}

export async function runCraftCli(argv: readonly string[], io: CraftCliIo): Promise<number> {
  const parsed = parseCraftCliArgs(argv);
  const { command, positionals, flags } = parsed;
  const asJson = boolFlag(flags, 'json', false);

  if (boolFlag(flags, 'version')) {
    io.writeStdout(`${CRAFT_CLI_VERSION}\n`);
    return 0;
  }

  if (!command || command === 'help' || boolFlag(flags, 'help')) {
    const helpTopic = command === 'help' ? (positionals[0] ?? '') : command;
    io.writeStdout(helpTopic === 'rig-25d' ? RIG_25D_HELP_TEXT : helpTopic === 'wash' ? WASH_HELP_TEXT : HELP_TEXT);
    return 0;
  }

  try {
    if (command === 'presets') {
      const data = {
        version: CRAFT_CLI_VERSION,
        hd3d: {
          characters: ['explorerBody', 'tombMummyBody', ...RIG_BODY_KEYS],
          props: Object.keys(HD_ISO_PRESETS.props),
          cosmetics: Object.keys(HD_ISO_PRESETS.cosmetics),
          terrainStyles: ['grass', 'sand', 'stone_brick', 'cobble', 'dirt', 'water'],
        },
        pixel: {
          characters: ['keeperBody', 'zombieBody', ...RIG_BODY_KEYS],
          props: Object.keys(PIXEL_FANTASY_PRESETS.props),
          tilesets: ['dual-grid', 'blob47'],
          blob47Styles: ['stone_wall', 'iron_fence', 'wood_fence'],
        },
        ai3d: {
          stylePresets: Object.keys(STYLE_PRESETS_3D),
          headwear: ['straw-hat', 'beret', 'leaf-sprout', 'bob-hair', 'cat-ears'],
          providers: ['procedural', 'tripo', 'auto'],
        },
        portrait25d: {
          presets: Object.keys(PORTRAIT_PRESETS_25D),
          layers: PORTRAIT_LAYERS_25D.map((l) => l.id),
          vowels: [...PORTRAIT_VOWELS_25D],
        },
      };
      emitOutput(
        io,
        asJson,
        data,
        [
          `Holt Craft Presets (v${CRAFT_CLI_VERSION})`,
          `  hd3d characters : ${data.hd3d.characters.slice(0, 6).join(', ')} (+${Math.max(0, data.hd3d.characters.length - 6)} body keys)`,
          `  hd3d props      : ${data.hd3d.props.join(', ')}`,
          `  pixel characters: ${data.pixel.characters.slice(0, 6).join(', ')} (+${Math.max(0, data.pixel.characters.length - 6)} body keys)`,
          `  pixel props     : ${data.pixel.props.join(', ')}`,
          `  pixel tilesets  : ${data.pixel.tilesets.join(', ')}`,
          `  ai3d presets    : ${data.ai3d.stylePresets.join(', ')}`,
          `  ai3d headwear   : ${data.ai3d.headwear.join(', ')}`,
          `  portrait25d     : ${data.portrait25d.presets.join(', ')} (17 layers, A/I/U/E/O vowels)`,
        ].join('\n'),
      );
      return 0;
    }

    if (command === 'bake-hd') {
      const outDir = strFlag(flags, 'out-dir', strFlag(flags, 'out', ''));
      if (!outDir) {
        io.writeStderr('craft bake-hd: missing required --out-dir <directory>\n');
        return 1;
      }
      await io.mkdirp(outDir);

      const presetName = strFlag(flags, 'preset', 'explorerBody');
      const kindFlag = strFlag(flags, 'kind', 'auto');
      const bakeNormals = boolFlag(flags, 'normals', true);
      const wantContact = boolFlag(flags, 'contact-sheet', true);
      const ss = (numFlag(flags, 'ss', 3) >= 2 ? (numFlag(flags, 'ss', 3) >= 3 ? 3 : 2) : 1) as 1 | 2 | 3;

      const isPropPreset = presetName in HD_ISO_PRESETS.props;
      const kind =
        kindFlag !== 'auto'
          ? kindFlag
          : presetName === 'turf' || presetName === 'terrain'
            ? 'terrain'
            : isPropPreset
              ? 'prop'
              : 'character';

      const writtenFiles: string[] = [];
      let width = 0;
      let height = 0;
      let cellW = 0;
      let cellH = 0;

      if (kind === 'terrain') {
        const tileSize = numFlag(flags, 'tile-size', 64);
        const baseColor = strFlag(flags, 'base-color', '#22c55e');
        const style = strFlag(flags, 'style', 'grass') as TerrainTextureStyle;
        const sheet = bakeHdDualGridSheet({
          id: presetName,
          tileSize,
          baseColor,
          style,
          bakeNormals,
        });
        width = sheet.width;
        height = sheet.height;
        cellW = sheet.tileSize;
        cellH = sheet.tileSize;

        const pngPath = io.joinPath(outDir, 'tileset.png');
        await io.writeFile(pngPath, encodePngRgba(sheet.width, sheet.height, sheet.rgba));
        writtenFiles.push(pngPath);

        if (sheet.normalRgba) {
          const normPath = io.joinPath(outDir, 'tileset_normal.png');
          await io.writeFile(normPath, encodePngRgba(sheet.width, sheet.height, sheet.normalRgba));
          writtenFiles.push(normPath);
        }
        if (wantContact) {
          const cs = renderContactSheet(
            [{ label: `HD-TERRAIN:${presetName}`, sprite: sheet, cellW: sheet.tileSize, cellH: sheet.tileSize }],
            { scale: 1, columns: 1 },
          );
          const csPath = io.joinPath(outDir, 'contact-sheet.png');
          await io.writeFile(csPath, cs.png);
          writtenFiles.push(csPath);
        }
      } else if (kind === 'prop') {
        const propSpec =
          (HD_ISO_PRESETS.props as Record<string, (typeof HD_ISO_PRESETS.props)['pharaohObelisk']>)[presetName];
        if (!propSpec) {
          io.writeStderr(
            `craft bake-hd: unknown HD prop preset "${presetName}". Available: ${Object.keys(HD_ISO_PRESETS.props).join(', ')}\n`,
          );
          return 1;
        }
        const sheet = renderHdPropSheet(propSpec, {
          resolutionScale: numFlag(flags, 'scale', 2.25),
          ss,
        });
        width = sheet.width;
        height = sheet.height;
        cellW = sheet.frameW;
        cellH = sheet.frameH;

        const pngPath = io.joinPath(outDir, 'sprite.png');
        await io.writeFile(pngPath, encodePngRgba(sheet.width, sheet.height, sheet.rgba));
        writtenFiles.push(pngPath);

        if (bakeNormals) {
          const normPath = io.joinPath(outDir, 'sprite_normal.png');
          await io.writeFile(normPath, encodePngRgba(sheet.width, sheet.height, sheet.normalRgba));
          writtenFiles.push(normPath);
        }
        if (wantContact) {
          const cs = renderContactSheet(
            [{ label: `HD-PROP:${presetName}`, sprite: sheet, cellW: sheet.frameW, cellH: sheet.frameH }],
            { scale: 1, columns: 1 },
          );
          const csPath = io.joinPath(outDir, 'contact-sheet.png');
          await io.writeFile(csPath, cs.png);
          writtenFiles.push(csPath);
        }
      } else {
        const bodySpec =
          presetName === 'explorerBody'
            ? HD_ISO_PRESETS.explorerBody
            : presetName === 'tombMummyBody'
              ? HD_ISO_PRESETS.tombMummyBody
              : (RIG_BODY_KEYS as readonly string[]).includes(presetName)
                ? (presetName as RigBodyKey)
                : null;
        if (!bodySpec) {
          io.writeStderr(
            `craft bake-hd: unknown HD character preset "${presetName}". Try explorerBody, tombMummyBody, or a RigBodyKey (${RIG_BODY_KEYS.slice(0, 5).join(', ')}...)\n`,
          );
          return 1;
        }
        const cellSize = numFlag(flags, 'cell-size', 96);
        const dirs = (numFlag(flags, 'dirs', 4) === 8 ? 8 : 4) as 4 | 8;
        const sheet = bakeHdCharacterSheet(bodySpec, {
          cellSize,
          dirs,
          ss,
          bakeNormals,
        });
        width = sheet.width;
        height = sheet.height;
        cellW = sheet.cellSize;
        cellH = sheet.cellSize;

        const pngPath = io.joinPath(outDir, 'spritesheet.png');
        await io.writeFile(pngPath, encodePngRgba(sheet.width, sheet.height, sheet.rgba));
        writtenFiles.push(pngPath);

        if (sheet.normalRgba) {
          const normPath = io.joinPath(outDir, 'spritesheet_normal.png');
          await io.writeFile(normPath, encodePngRgba(sheet.width, sheet.height, sheet.normalRgba));
          writtenFiles.push(normPath);
        }
        const metaPath = io.joinPath(outDir, 'spritesheet.json');
        await io.writeFile(
          metaPath,
          encodeUtf8Bytes(
            JSON.stringify(
              {
                preset: presetName,
                kind: 'hd-character',
                width: sheet.width,
                height: sheet.height,
                cellSize: sheet.cellSize,
                columns: sheet.columns,
                rowCount: sheet.rowCount,
              },
              null,
              2,
            ) + '\n',
          ),
        );
        writtenFiles.push(metaPath);

        if (wantContact) {
          const cs = renderContactSheet(
            [{ label: `HD-CHAR:${presetName}`, sprite: sheet, cellW: sheet.cellSize, cellH: sheet.cellSize }],
            { scale: 1, columns: 1 },
          );
          const csPath = io.joinPath(outDir, 'contact-sheet.png');
          await io.writeFile(csPath, cs.png);
          writtenFiles.push(csPath);
        }
      }

      const payload = {
        ok: true,
        command: 'bake-hd',
        kind,
        preset: presetName,
        width,
        height,
        cellW,
        cellH,
        files: writtenFiles,
      };
      emitOutput(
        io,
        asJson,
        payload,
        `Baked HD 3D ${kind} "${presetName}" (${width}x${height}px) -> ${writtenFiles.join(', ')}`,
      );
      return 0;
    }

    if (command === 'bake-pixel') {
      const outDir = strFlag(flags, 'out-dir', strFlag(flags, 'out', ''));
      if (!outDir) {
        io.writeStderr('craft bake-pixel: missing required --out-dir <directory>\n');
        return 1;
      }
      await io.mkdirp(outDir);

      const tilesetMode = strFlag(flags, 'tileset', '');
      const presetName = strFlag(flags, 'preset', 'keeperBody');
      const bakeNormals = boolFlag(flags, 'normals', true);
      const wantContact = boolFlag(flags, 'contact-sheet', true);
      const writtenFiles: string[] = [];
      let width = 0;
      let height = 0;
      let kind = 'character';

      if (tilesetMode === 'dual-grid' || tilesetMode === 'blob47') {
        kind = tilesetMode;
        const tileSize = numFlag(flags, 'tile-size', 32);
        const baseColor = strFlag(flags, 'base-color', tilesetMode === 'blob47' ? '#94a3b8' : '#22c55e');
        const sheet =
          tilesetMode === 'blob47'
            ? bakePixelBlob47Sheet({
                id: presetName,
                tileSize,
                capColor: baseColor,
                style: strFlag(flags, 'style', 'stone_wall') as 'stone_wall' | 'iron_fence' | 'wood_fence',
                bakeNormals,
              })
            : bakePixelDualGridSheet({
                id: presetName,
                tileSize,
                baseColor,
                style: strFlag(flags, 'style', 'grass') as TerrainTextureStyle,
                bakeNormals,
              });
        width = sheet.width;
        height = sheet.height;
        const pngPath = io.joinPath(outDir, 'tileset.png');
        await io.writeFile(pngPath, encodePngRgba(sheet.width, sheet.height, sheet.rgba));
        writtenFiles.push(pngPath);
        if (sheet.normalRgba) {
          const normPath = io.joinPath(outDir, 'tileset_normal.png');
          await io.writeFile(normPath, encodePngRgba(sheet.width, sheet.height, sheet.normalRgba));
          writtenFiles.push(normPath);
        }
        if (wantContact) {
          const cs = renderContactSheet(
            [{ label: `PX-${tilesetMode.toUpperCase()}`, sprite: sheet, cellW: tileSize, cellH: tileSize }],
            { scale: 3, columns: 1 },
          );
          const csPath = io.joinPath(outDir, 'contact-sheet.png');
          await io.writeFile(csPath, cs.png);
          writtenFiles.push(csPath);
        }
      } else if (presetName in PIXEL_FANTASY_PRESETS.props) {
        kind = 'prop';
        const propSpec =
          (PIXEL_FANTASY_PRESETS.props as Record<string, (typeof PIXEL_FANTASY_PRESETS.props)['tombstone']>)[presetName]!;
        const sheet = renderDecorPropSheet(propSpec);
        width = sheet.width;
        height = sheet.height;
        const pngPath = io.joinPath(outDir, 'prop.png');
        await io.writeFile(pngPath, encodePngRgba(sheet.width, sheet.height, sheet.rgba));
        writtenFiles.push(pngPath);
        if (wantContact) {
          const cs = renderContactSheet(
            [{ label: `PX-PROP:${presetName}`, sprite: sheet, cellW: propSpec.frameW, cellH: propSpec.frameH }],
            { scale: 4, columns: 1 },
          );
          const csPath = io.joinPath(outDir, 'contact-sheet.png');
          await io.writeFile(csPath, cs.png);
          writtenFiles.push(csPath);
        }
      } else {
        const bodySpec =
          presetName === 'keeperBody'
            ? PIXEL_FANTASY_PRESETS.keeperBody
            : presetName === 'zombieBody'
              ? PIXEL_FANTASY_PRESETS.zombieBody
              : (RIG_BODY_KEYS as readonly string[]).includes(presetName)
                ? (presetName as RigBodyKey)
                : null;
        if (!bodySpec) {
          io.writeStderr(
            `craft bake-pixel: unknown pixel preset "${presetName}". Try keeperBody, zombieBody, ${Object.keys(PIXEL_FANTASY_PRESETS.props).join(', ')}, or --tileset dual-grid|blob47\n`,
          );
          return 1;
        }
        const cellSize = numFlag(flags, 'cell-size', 32);
        const dirs = (numFlag(flags, 'dirs', 4) === 8 ? 8 : 4) as 4 | 8;
        const sheet = bakeDirectionalCharacterSheet(bodySpec, {
          cellSize,
          dirs,
          bakeNormals,
        });
        width = sheet.width;
        height = sheet.height;

        const pngPath = io.joinPath(outDir, 'spritesheet.png');
        await io.writeFile(pngPath, encodePngRgba(sheet.width, sheet.height, sheet.rgba));
        writtenFiles.push(pngPath);
        if (sheet.normalRgba) {
          const normPath = io.joinPath(outDir, 'spritesheet_normal.png');
          await io.writeFile(normPath, encodePngRgba(sheet.width, sheet.height, sheet.normalRgba));
          writtenFiles.push(normPath);
        }
        const metaPath = io.joinPath(outDir, 'spritesheet.json');
        await io.writeFile(
          metaPath,
          encodeUtf8Bytes(
            JSON.stringify(
              {
                preset: presetName,
                width: sheet.width,
                height: sheet.height,
                cellSize: sheet.cellSize,
                columns: sheet.columns,
                rowCount: sheet.rowCount,
                frames: sheet.frames,
              },
              null,
              2,
            ) + '\n',
          ),
        );
        writtenFiles.push(metaPath);

        if (wantContact) {
          const cs = renderContactSheet(
            [{ label: `PX-CHAR:${presetName}`, sprite: sheet, cellW: sheet.cellSize, cellH: sheet.cellSize }],
            { scale: 4, columns: 1 },
          );
          const csPath = io.joinPath(outDir, 'contact-sheet.png');
          await io.writeFile(csPath, cs.png);
          writtenFiles.push(csPath);
        }
      }

      const payload = {
        ok: true,
        command: 'bake-pixel',
        kind,
        preset: tilesetMode || presetName,
        width,
        height,
        files: writtenFiles,
      };
      emitOutput(
        io,
        asJson,
        payload,
        `Baked Pixel ${kind} "${tilesetMode || presetName}" (${width}x${height}px) -> ${writtenFiles.join(', ')}`,
      );
      return 0;
    }

    if (command === 'ai3d') {
      const outPath = strFlag(flags, 'out', positionals[0] ?? '');
      if (!outPath) {
        io.writeStderr('craft ai3d: missing required --out <file.glb>\n');
        return 1;
      }
      const presetId = strFlag(flags, 'preset', 'cozy-island-chibi') as Stylized3DPresetId;
      if (!(presetId in STYLE_PRESETS_3D)) {
        io.writeStderr(
          `craft ai3d: unknown --preset "${presetId}". Available: ${Object.keys(STYLE_PRESETS_3D).join(', ')}\n`,
        );
        return 1;
      }
      const name = strFlag(flags, 'name', presetId === 'stylized-quadruped-companion' ? 'QuadrupedCompanion' : 'CozyVillager');
      const subject = strFlag(flags, 'subject', 'friendly cozy island villager');
      const headwear = strFlag(flags, 'headwear', 'straw-hat') as CozyVillagerHeadwear3D;
      const providerReq = strFlag(flags, 'provider', 'auto') as 'auto' | 'procedural' | 'tripo';
      const apiKey = strFlag(flags, 'api-key', '');
      const heightOpt = flags.height !== undefined ? numFlag(flags, 'height', STYLE_PRESETS_3D[presetId].targetHeightMeters) : undefined;

      const skinHex = strFlag(flags, 'skin', '');
      const hairHex = strFlag(flags, 'hair', '');
      const outfitHex = strFlag(flags, 'outfit', '');
      const accentHex = strFlag(flags, 'accent', '');
      const hasCustomColors = Boolean(skinHex || hairHex || outfitHex || accentHex);

      let glb: Uint8Array;
      let providerUsed: 'procedural' | 'tripo' = 'procedural';

      if (providerReq === 'tripo' || (providerReq === 'auto' && apiKey)) {
        const tripoClient = createTripo3DClient({ apiKey });
        const res = await runStylizedCharacterPipeline3D({
          name,
          subject,
          stylePreset: presetId,
          headwear,
          provider: 'tripo',
          tripoClient,
          targetHeightMeters: heightOpt,
        });
        glb = res.glb;
        providerUsed = res.providerUsed;
      } else if (presetId === 'stylized-quadruped-companion') {
        glb = createStylizedQuadrupedGlb({
          name,
          coatHex: outfitHex || skinHex || undefined,
          bellyHex: hairHex || undefined,
          accentHex: accentHex || undefined,
          targetHeightMeters: heightOpt,
        });
      } else if (hasCustomColors) {
        glb = createCozyChibiVillagerGlb({
          name,
          headwear,
          skinHex: skinHex || undefined,
          hairHex: hairHex || undefined,
          outfitHex: outfitHex || undefined,
          accentHex: accentHex || undefined,
          targetHeightMeters: heightOpt,
        });
      } else {
        const res = await runStylizedCharacterPipeline3D({
          name,
          subject,
          stylePreset: presetId,
          headwear,
          provider: 'procedural',
          targetHeightMeters: heightOpt,
        });
        glb = res.glb;
        providerUsed = res.providerUsed;
      }

      const report = inspectGlbBytes3D(glb);
      await io.mkdirp(io.dirname(outPath));
      await io.writeFile(outPath, glb);

      const payload = {
        ok: true,
        command: 'ai3d',
        name,
        preset: presetId,
        providerUsed,
        outputPath: outPath,
        byteLength: report.byteLength,
        triangleCount: report.triangleCount,
        vertexCount: report.vertexCount,
        jointCount: report.jointNames.length,
        animations: report.animationNames,
        heightMeters: +report.size[1].toFixed(3),
        groundedMinY: +report.boundsMin[1].toFixed(4),
      };
      emitOutput(
        io,
        asJson,
        payload,
        `Generated 3D .glb "${name}" (${presetId}, ${providerUsed}: ${report.triangleCount} tris, ${report.jointNames.length} joints, h=${report.size[1].toFixed(2)}m, minY=${report.boundsMin[1].toFixed(4)}) -> ${outPath}`,
      );
      return 0;
    }

    if (command === 'rig-25d') {
      const outDir = strFlag(flags, 'out-dir', strFlag(flags, 'out', ''));
      if (!outDir) {
        return emitError(io, asJson, 'rig-25d', 'craft rig-25d: missing required --out-dir <directory>');
      }

      const repack = boolFlag(flags, 'repack', false);
      const onlyPassRaw = strFlag(flags, 'only-pass', '').trim().toLowerCase();
      if (onlyPassRaw && onlyPassRaw !== 'body' && onlyPassRaw !== 'head') {
        return emitError(io, asJson, 'rig-25d', `craft rig-25d: invalid --only-pass "${onlyPassRaw}" (expected "body" or "head")`);
      }
      const onlyPass = (onlyPassRaw || undefined) as 'body' | 'head' | undefined;

      const hasExplicitPreset = flags.preset !== undefined;
      const rawPreset = strFlag(flags, 'preset', 'scholar-mage');
      const validPreset: PortraitPresetId25D =
        rawPreset in PORTRAIT_PRESETS_25D ? (rawPreset as PortraitPresetId25D) : 'scholar-mage';
      const inPath = positionals[0] ?? strFlag(flags, 'in', strFlag(flags, 'input', ''));

      const layoutPath = io.joinPath(outDir, 'rig-layout.json');
      const existingLayoutBytes = await tryReadFileOptional(io, layoutPath);
      const existingLayout: PortraitLayoutFile25D | undefined = existingLayoutBytes
        ? (JSON.parse(decodeUtf8Bytes(existingLayoutBytes)) as PortraitLayoutFile25D)
        : undefined;

      const stemFromPath = inPath
        ? inPath
            .replace(/\\/g, '/')
            .split('/')
            .pop()!
            .replace(/\.[^.]+$/, '') || 'Portrait25D'
        : existingLayout?.name || 'AstralScholar';
      const name = strFlag(flags, 'name', stemFromPath);
      const presetForMeta: PortraitPresetId25D | 'custom' = hasExplicitPreset
        ? validPreset
        : inPath || repack || onlyPass
          ? (existingLayout?.preset === 'scholar-mage' || existingLayout?.preset === 'island-ranger' || existingLayout?.preset === 'cyber-idol'
              ? existingLayout.preset
              : 'custom')
          : validPreset;

      // Resolve API token from --api-key, --api-key-file, --api-key-env, or --api-key-stdin
      let apiKey = strFlag(flags, 'api-key', '').trim();
      const apiKeyFile = strFlag(flags, 'api-key-file', '');
      const apiKeyEnv = strFlag(flags, 'api-key-env', '');
      const apiKeyStdin = boolFlag(flags, 'api-key-stdin', false);
      if (!apiKey && apiKeyFile) {
        apiKey = decodeUtf8Bytes(await io.readFile(apiKeyFile)).trim();
      }
      if (!apiKey && apiKeyEnv) {
        apiKey = (io.getEnv?.(apiKeyEnv) ?? '').trim();
      }
      if (!apiKey && apiKeyStdin && io.readStdin) {
        apiKey = decodeUtf8Bytes(await io.readStdin()).trim();
      }

      const offline = boolFlag(flags, 'offline', false);
      if ((inPath || onlyPass) && !repack && !apiKey && !offline) {
        return emitError(
          io,
          asJson,
          'rig-25d',
          'craft rig-25d: --in <portrait> requires an API token (--api-key-file <path>, --api-key-env <VAR>, --api-key-stdin, or --api-key <token>) for multimodal decomposition, or pass --offline for procedural fallback.',
        );
      }

      const tweakFlag = strFlag(flags, 'tweak', '');
      const cliTweaks = tweakFlag ? parsePortraitLayerTweaks25D(tweakFlag) : undefined;
      const tuneFlag = strFlag(flags, 'tune', '').trim();
      const cliTune = tuneFlag ? parsePortraitDeformTune25D(tuneFlag) : undefined;
      const effectiveTune: PortraitDeformTune25D | undefined =
        existingLayout?.tune || cliTune
          ? { ...(existingLayout?.tune ?? {}), ...(cliTune ?? {}) }
          : undefined;

      const hasChromaFlags =
        flags.despill !== undefined ||
        flags['chroma-tolerance'] !== undefined ||
        flags['alpha-trim'] !== undefined ||
        flags['chroma-key'] !== undefined;
      const chromaKeyHexFlag = strFlag(flags, 'chroma-key', '').trim() || undefined;
      const chromaOptions: ChromaKeyOptions25D = {
        chromaTolerance: numFlag(flags, 'chroma-tolerance', existingLayout?.chromaOptions?.chromaTolerance ?? 1.0),
        despillStrength: numFlag(flags, 'despill', existingLayout?.chromaOptions?.despillStrength ?? 1.15),
        alphaTrimPx: numFlag(flags, 'alpha-trim', existingLayout?.chromaOptions?.alphaTrimPx ?? 0.85),
        ...(chromaKeyHexFlag ? { chromaKeyHex: chromaKeyHexFlag } : {}),
      };

      let headCropBoxNorm: readonly [number, number, number, number] | undefined = existingLayout?.headCropBoxNorm;
      const headCropStr = strFlag(flags, 'head-crop', '').trim();
      if (headCropStr) {
        const nums = headCropStr.split(',').map(Number);
        if (nums.length !== 4 || !nums.every(Number.isFinite)) {
          return emitError(io, asJson, 'rig-25d', `craft rig-25d: invalid --head-crop "${headCropStr}" (expected "x0,y0,x1,y1" in 0..1)`);
        }
        headCropBoxNorm = [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
      }

      const wantContact = boolFlag(flags, 'contact-sheet', true);
      const cellSize = Math.max(128, Math.min(512, numFlag(flags, 'cell-size', 384)));
      const layersDir = io.joinPath(outDir, 'layers');
      const rawDir = io.joinPath(outDir, 'raw');
      await io.mkdirp(outDir);
      await io.mkdirp(layersDir);
      await io.mkdirp(rawDir);

      const findCachedRaw = async (stem: string): Promise<Uint8Array | undefined> => {
        return (
          (await tryReadFileOptional(io, io.joinPath(rawDir, `${stem}.jpg`))) ??
          (await tryReadFileOptional(io, io.joinPath(rawDir, `${stem}.png`)))
        );
      };

      let referenceImage: { width: number; height: number; rgba: Uint8ClampedArray } | undefined;
      if (inPath) {
        const refBytes = await io.readFile(inPath);
        referenceImage = await decodeImageRgbaAsync25D(refBytes);
        const normRef = normalizeReferencePortrait25D(referenceImage, 1024);
        await io.writeFile(
          io.joinPath(rawDir, 'reference.jpg'),
          encodeJpegRgba25D(normRef.width, normRef.height, normRef.rgba, { quality: 92 }),
        );
      } else {
        const cachedRef = await findCachedRaw('reference');
        if (cachedRef) {
          referenceImage = await decodeImageRgbaAsync25D(cachedRef);
        }
      }

      const findCachedInteractionsPass = async (pass: 'body' | 'head'): Promise<Uint8Array[] | undefined> => {
        const list: Uint8Array[] = [];
        for (let idx = 0; idx < 10; idx++) {
          const two = String(idx).padStart(2, '0');
          const b = await tryReadFileOptional(io, io.joinPath(rawDir, `interactions-${pass}-${two}.png`));
          if (!b) return undefined;
          list.push(b);
        }
        return list;
      };

      // Mode A: Zero-API Instant Local `--repack` (from layers/*.png + rig-layout.json, OR re-assembled from cached raw/*)
      if (repack) {
        const t0 = Date.now();
        const wantRekey = boolFlag(flags, 'rekey', false) || hasChromaFlags;
        const cachedInterBody = await findCachedInteractionsPass('body');
        const cachedInterFace = await findCachedInteractionsPass('head');
        const cachedBodyBytes = await findCachedRaw('body-sheet');
        const cachedHeadBytes = await findCachedRaw('head-sheet');

        let rawLayers: RawPortraitLayerRgba25D[];
        let repackSource: 'local-rekey' | 'local-repack' = 'local-repack';

        if (wantRekey && cachedInterBody && cachedInterFace) {
          const alphaFloor = Math.max(
            4,
            Math.min(96, Math.round(NATIVE_ALPHA_NOISE_FLOOR_25D * Math.max(0.25, (chromaOptions.alphaTrimPx ?? 0.85) / 0.85))),
          );
          io.writeStderr(
            `[craft rig-25d] re-assembling native RGBA layers locally from ${rawDir} (alphaFloor=${alphaFloor}, 0 API calls, 0px registration drift)...\n`,
          );
          const bodyDecoded = await Promise.all(cachedInterBody.map((b) => decodeImageRgbaAsync25D(b)));
          const faceDecoded = await Promise.all(cachedInterFace.map((b) => decodeImageRgbaAsync25D(b)));
          rawLayers = assembleInteractionsLayers25D({
            bodyLayers: bodyDecoded,
            faceLayers: faceDecoded,
            headBox: existingLayout?.interactionsHeadBox,
            alphaFloor,
          });
          repackSource = 'local-rekey';
        } else if (wantRekey && cachedBodyBytes && cachedHeadBytes) {
          io.writeStderr(`[craft rig-25d] re-keying 17 layers locally from ${rawDir} (despill=${chromaOptions.despillStrength}, tol=${chromaOptions.chromaTolerance}, trim=${chromaOptions.alphaTrimPx}, 0 API calls)...\n`);
          const bodySheet = await decodeImageRgbaAsync25D(cachedBodyBytes);
          const headSheet = await decodeImageRgbaAsync25D(cachedHeadBytes);
          const normRef = referenceImage ? normalizeReferencePortrait25D(referenceImage, 1024) : undefined;
          rawLayers = decomposeCompositeSheetsToLayers25D({
            bodySheet,
            headSheet,
            normRef,
            headCropBoxNorm,
            chromaOptions,
            preserveLayout: existingLayout,
          });
          repackSource = 'local-rekey';
        } else {
          if (!existingLayout) {
            return emitError(io, asJson, 'rig-25d', `craft rig-25d --repack: no existing rig-layout.json found in "${outDir}"`);
          }
          io.writeStderr(`[craft rig-25d] repacking layers locally from ${layoutPath} (0 API calls)...\n`);
          const isNativeWs = existingLayout.apiMode === 'interactions';
          let nativeUpperLashes: NativeAuxiliarySpriteRgba25D | undefined;
          let nativeLowerLashes: NativeAuxiliarySpriteRgba25D | undefined;
          if (existingLayout.auxiliaryLayers?.upper_lashes) {
            const upBytes = await tryReadFileOptional(io, io.joinPath(outDir, existingLayout.auxiliaryLayers.upper_lashes.file));
            if (upBytes) {
              const dec = await decodeImageRgbaAsync25D(upBytes);
              nativeUpperLashes = {
                width: dec.width,
                height: dec.height,
                rgba: dec.rgba,
                placementBoxNorm: existingLayout.auxiliaryLayers.upper_lashes.placementBoxNorm,
              };
            }
          }
          if (existingLayout.auxiliaryLayers?.lower_lashes) {
            const lowBytes = await tryReadFileOptional(io, io.joinPath(outDir, existingLayout.auxiliaryLayers.lower_lashes.file));
            if (lowBytes) {
              const dec = await decodeImageRgbaAsync25D(lowBytes);
              nativeLowerLashes = {
                width: dec.width,
                height: dec.height,
                rgba: dec.rgba,
                placementBoxNorm: existingLayout.auxiliaryLayers.lower_lashes.placementBoxNorm,
              };
            }
          }

          rawLayers = [];
          for (const spec of PORTRAIT_EXTENDED_LAYERS_25D) {
            const entry = existingLayout.layers[spec.id];
            if ((spec.id === 'ears' || spec.id === 'nose') && !entry) continue;
            const relFile = entry?.file || `layers/${spec.id}.png`;
            const layerBytes = await tryReadFileOptional(io, io.joinPath(outDir, relFile));
            const decoded = layerBytes
              ? await decodeImageRgbaAsync25D(layerBytes)
              : { width: 8, height: 8, rgba: new Uint8ClampedArray(8 * 8 * 4) };
            rawLayers.push({
              id: spec.id,
              width: decoded.width,
              height: decoded.height,
              rgba: decoded.rgba,
              placementBoxNorm: entry?.placementBoxNorm ?? [0, 0, 1, 1],
              ...(entry?.inFrameBoxNorm ? { inFrameBoxNorm: entry.inFrameBoxNorm } : {}),
              ...(isNativeWs ? { isNativeDecomposed: true } : {}),
              ...(spec.id === 'eye_catchlight' && nativeUpperLashes ? { nativeUpperLashes } : {}),
              ...(spec.id === 'eye_catchlight' && nativeLowerLashes ? { nativeLowerLashes } : {}),
            });
          }
        }

        // Merge saved rig-layout.json tweaks (offset/scale/visible) + new CLI `--tweak` overrides idempotently across all 19 extended layer IDs!
        const effectiveTweaks: Partial<Record<PortraitLayerId25D, PortraitLayerTweakSpec25D>> = {};
        for (const spec of PORTRAIT_EXTENDED_LAYERS_25D) {
          const prevEntry = existingLayout?.layers[spec.id];
          const cliTw = cliTweaks?.[spec.id];
          if (cliTw) {
            effectiveTweaks[spec.id] = {
              offset: cliTw.offset ?? prevEntry?.offset ?? [0, 0],
              scale: cliTw.scale ?? prevEntry?.scale ?? [1, 1],
              visible: cliTw.visible ?? prevEntry?.visible ?? true,
              ...(cliTw.placementBoxNorm ? { placementBoxNorm: cliTw.placementBoxNorm } : {}),
            };
          } else if (prevEntry) {
            effectiveTweaks[spec.id] = {
              offset: prevEntry.offset ?? [0, 0],
              scale: prevEntry.scale ?? [1, 1],
              visible: prevEntry.visible ?? true,
            };
          }
        }

        if (repackSource === 'local-rekey') {
          for (const l of rawLayers) {
            await io.writeFile(io.joinPath(layersDir, `${l.id}.png`), encodePngRgba(l.width, l.height, l.rgba));
            if (l.id === 'eye_catchlight') {
              if (l.nativeUpperLashes) {
                await io.writeFile(
                  io.joinPath(layersDir, 'upper_lashes.png'),
                  encodePngRgba(l.nativeUpperLashes.width, l.nativeUpperLashes.height, l.nativeUpperLashes.rgba),
                );
              }
              if (l.nativeLowerLashes) {
                await io.writeFile(
                  io.joinPath(layersDir, 'lower_lashes.png'),
                  encodePngRgba(l.nativeLowerLashes.width, l.nativeLowerLashes.height, l.nativeLowerLashes.rgba),
                );
              }
            }
          }
        }

        const tweakedLayers = applyPortraitLayoutTweaks25D(rawLayers, effectiveTweaks);

        const bundle = packPortraitBundle25D(tweakedLayers, {
          name,
          preset: presetForMeta,
          ...(effectiveTune ? { tune: effectiveTune } : {}),
        });
        const verification = verifyPortraitBundle25D(bundle, { referenceImage });
        const atlasPng = encodePngRgba(bundle.atlasWidth, bundle.atlasHeight, bundle.atlasRgba);
        const metadataJson = serializePortraitBundleJson25D(bundle, verification);

        const atlasPath = io.joinPath(outDir, 'atlas.png');
        const jsonPath = io.joinPath(outDir, 'portrait25d.json');
        await io.writeFile(atlasPath, atlasPng);
        await io.writeFile(jsonPath, encodeUtf8Bytes(JSON.stringify(metadataJson, null, 2) + '\n'));

        const round4 = (v: number) => Math.round(v * 10000) / 10000;
        const catchBase = rawLayers.find((l) => l.id === 'eye_catchlight');
        const auxToSave: {
          upper_lashes?: { readonly file: string; readonly placementBoxNorm: readonly [number, number, number, number] };
          lower_lashes?: { readonly file: string; readonly placementBoxNorm: readonly [number, number, number, number] };
        } = {};
        if (catchBase?.nativeUpperLashes) {
          auxToSave.upper_lashes = {
            file: 'layers/upper_lashes.png',
            placementBoxNorm: catchBase.nativeUpperLashes.placementBoxNorm.map(round4) as unknown as readonly [number, number, number, number],
          };
        } else if (existingLayout?.auxiliaryLayers?.upper_lashes) {
          auxToSave.upper_lashes = existingLayout.auxiliaryLayers.upper_lashes;
        }
        if (catchBase?.nativeLowerLashes) {
          auxToSave.lower_lashes = {
            file: 'layers/lower_lashes.png',
            placementBoxNorm: catchBase.nativeLowerLashes.placementBoxNorm.map(round4) as unknown as readonly [number, number, number, number],
          };
        } else if (existingLayout?.auxiliaryLayers?.lower_lashes) {
          auxToSave.lower_lashes = existingLayout.auxiliaryLayers.lower_lashes;
        }

        const updatedLayout: PortraitLayoutFile25D = {
          format: 'holt.portrait25d.layout.v1',
          name,
          preset: presetForMeta,
          ...(existingLayout?.apiMode ? { apiMode: existingLayout.apiMode } : {}),
          ...(effectiveTune && Object.keys(effectiveTune).length > 0 ? { tune: effectiveTune } : {}),
          ...(existingLayout?.interactionsHeadBox ? { interactionsHeadBox: existingLayout.interactionsHeadBox } : {}),
          ...(existingLayout?.interactionsCanvasSize ? { interactionsCanvasSize: existingLayout.interactionsCanvasSize } : {}),
          ...(Object.keys(auxToSave).length > 0 ? { auxiliaryLayers: auxToSave } : {}),
          chromaKeyHex: chromaKeyHexFlag ?? existingLayout?.chromaKeyHex,
          headCropBoxNorm,
          chromaOptions,
          layers: Object.fromEntries(
            rawLayers.map((baseLayer) => {
              const tw = effectiveTweaks[baseLayer.id];
              const baseBox = tw?.placementBoxNorm ?? baseLayer.placementBoxNorm ?? [0, 0, 1, 1];
              const hasOpaque = baseLayer.rgba.some((v, idx) => idx % 4 === 3 && v > 10);
              return [
                baseLayer.id,
                {
                  file: `layers/${baseLayer.id}.png`,
                  placementBoxNorm: baseBox.map(round4) as unknown as readonly [number, number, number, number],
                  ...(baseLayer.inFrameBoxNorm
                    ? {
                        inFrameBoxNorm: baseLayer.inFrameBoxNorm.map(round4) as unknown as readonly [number, number, number, number],
                      }
                    : existingLayout?.layers[baseLayer.id]?.inFrameBoxNorm
                      ? { inFrameBoxNorm: existingLayout.layers[baseLayer.id]!.inFrameBoxNorm }
                      : {}),
                  offset: [round4(tw?.offset?.[0] ?? 0), round4(tw?.offset?.[1] ?? 0)] as const,
                  scale: [round4(tw?.scale?.[0] ?? 1), round4(tw?.scale?.[1] ?? 1)] as const,
                  visible: tw?.visible !== undefined ? Boolean(tw.visible && hasOpaque) : hasOpaque,
                },
              ];
            }),
          ) as PortraitLayoutFile25D['layers'],
        };
        await io.writeFile(layoutPath, encodeUtf8Bytes(JSON.stringify(updatedLayout, null, 2) + '\n'));

        let qaSheetPath: string | null = null;
        if (wantContact) {
          const qa = renderPortraitQaSheet25D(bundle, cellSize);
          qaSheetPath = io.joinPath(outDir, 'contact-sheet.png');
          await io.writeFile(qaSheetPath, qa.png);
        }

        const elapsedMs = Date.now() - t0;
        io.writeStderr(`[craft rig-25d] ${repackSource} finished in ${elapsedMs}ms (QA ${verification.passedCount}/${verification.totalGates})\n`);

        const totalTriangles = bundle.layers.reduce((acc, l) => acc + l.indices.length / 3, 0);
        const totalVertices = bundle.layers.reduce((acc, l) => acc + l.vertexCount, 0);
        const payload = {
          ok: verification.passed,
          command: 'rig-25d',
          name,
          preset: presetForMeta,
          source: repackSource,
          atlasPath,
          jsonPath,
          layoutPath,
          ...(qaSheetPath ? { contactSheetPath: qaSheetPath } : {}),
          atlasWidth: bundle.atlasWidth,
          atlasHeight: bundle.atlasHeight,
          layerCount: bundle.layers.length,
          vertexCount: totalVertices,
          triangleCount: totalTriangles,
          qaPassed: verification.passed,
          qaGatesPassed: verification.passedCount,
          qaGatesTotal: verification.totalGates,
          failedGates: verification.gates.filter((g) => !g.passed),
        };
        emitOutput(
          io,
          asJson,
          payload,
          `Repacked 2.5D portrait "${name}" (${repackSource} in ${elapsedMs}ms: ${bundle.layers.length} layers, ${totalVertices} verts, ${totalTriangles} tris, QA=${verification.passedCount}/${verification.totalGates}) -> ${outDir}`,
        );
        return verification.passed ? 0 : 1;
      }

      // Mode B: Full 2-Pass Multimodal Decomposition, Single-Pass `--only-pass body|head`, or Procedural Preset
      const endpoint = strFlag(flags, 'endpoint', '');
      const rawApiMode = strFlag(flags, 'api-mode', '').trim().toLowerCase();
      if (rawApiMode && rawApiMode !== 'interactions' && rawApiMode !== 'generate-content') {
        return emitError(
          io,
          asJson,
          'rig-25d',
          `craft rig-25d: invalid --api-mode "${rawApiMode}" (expected "interactions" or "generate-content")`,
        );
      }
      const inferredApiMode: PortraitApiMode25D =
        rawApiMode === 'interactions' || rawApiMode === 'generate-content'
          ? rawApiMode
          : endpoint.includes('openrouter') || endpoint.includes(':generateContent')
            ? 'generate-content'
            : onlyPass && existingLayout?.apiMode
              ? existingLayout.apiMode
              : 'interactions';
      const model = strFlag(flags, 'model', 'gemini-nano-banana-3');
      const characterHint = strFlag(flags, 'hint', strFlag(flags, 'prompt', '')) || undefined;
      const resolutionPx = numFlag(flags, 'size', 384);
      const timeoutMs = numFlag(flags, 'timeout-ms', inferredApiMode === 'interactions' ? 360_000 : 75_000);
      const maxHttpRetries = numFlag(flags, 'retries', inferredApiMode === 'interactions' ? 1 : 2);

      let cachedBodySheetBytes: Uint8Array | undefined;
      let cachedHeadSheetBytes: Uint8Array | undefined;
      let cachedBodyInteractionsPngs: Uint8Array[] | undefined;
      let cachedFaceInteractionsPngs: Uint8Array[] | undefined;
      let effectiveApiMode: PortraitApiMode25D = inferredApiMode;

      if (onlyPass === 'head') {
        cachedBodyInteractionsPngs = await findCachedInteractionsPass('body');
        if (!cachedBodyInteractionsPngs) {
          cachedBodySheetBytes = await findCachedRaw('body-sheet');
          if (!cachedBodySheetBytes) {
            return emitError(
              io,
              asJson,
              'rig-25d',
              `craft rig-25d --only-pass head: missing cached raw/interactions-body-*.png or raw/body-sheet.* in "${outDir}"`,
            );
          }
          if (!rawApiMode) effectiveApiMode = 'generate-content';
        } else if (!rawApiMode) {
          effectiveApiMode = 'interactions';
        }
      } else if (onlyPass === 'body') {
        cachedFaceInteractionsPngs = await findCachedInteractionsPass('head');
        if (!cachedFaceInteractionsPngs) {
          cachedHeadSheetBytes = await findCachedRaw('head-sheet');
          if (!cachedHeadSheetBytes) {
            return emitError(
              io,
              asJson,
              'rig-25d',
              `craft rig-25d --only-pass body: missing cached raw/interactions-head-*.png or raw/head-sheet.* in "${outDir}"`,
            );
          }
          if (!rawApiMode) effectiveApiMode = 'generate-content';
        } else if (!rawApiMode) {
          effectiveApiMode = 'interactions';
        }
      }

      let recordedHeadBox: readonly [number, number, number] | undefined = existingLayout?.interactionsHeadBox;
      let recordedCanvasSize: readonly [number, number] | undefined = existingLayout?.interactionsCanvasSize;

      const tStart = Date.now();
      const decomposer =
        apiKey && !offline
          ? createMultimodalPortraitDecomposer25D({
              apiKey,
              model,
              apiMode: effectiveApiMode,
              timeoutMs,
              maxHttpRetries,
              chromaOptions,
              onProgress: (msg) => io.writeStderr(`[craft rig-25d] ${msg}\n`),
              onRawSheet: async (pass, bytes, mimeType) => {
                const ext = mimeType.includes('png') ? 'png' : 'jpg';
                await io.writeFile(io.joinPath(rawDir, `${pass}-sheet.${ext}`), bytes);
              },
              onRawInteractionsLayers: async (pass, pngList, meta) => {
                if (meta?.headBox) recordedHeadBox = meta.headBox;
                if (meta?.canvasSize) recordedCanvasSize = meta.canvasSize;
                for (let idx = 0; idx < pngList.length; idx++) {
                  const two = String(idx).padStart(2, '0');
                  await io.writeFile(io.joinPath(rawDir, `interactions-${pass}-${two}.png`), pngList[idx]!);
                }
              },
              ...(onlyPass
                ? {
                    partialRedo: {
                      onlyPass,
                      cachedBodySheetBytes,
                      cachedHeadSheetBytes,
                      cachedBodyInteractionsPngs,
                      cachedFaceInteractionsPngs,
                      cachedInteractionsHeadBox: existingLayout?.interactionsHeadBox,
                    },
                  }
                : {}),
              ...(endpoint ? { endpoint } : {}),
            })
          : null;

      const result = await runPortraitAutoRigPipeline25D({
        name,
        preset: presetForMeta,
        characterHint,
        chromaKeyHex: chromaKeyHexFlag,
        headCropBoxNorm,
        layerTweaks: cliTweaks,
        ...(effectiveTune ? { tune: effectiveTune } : {}),
        resolutionPx,
        referenceImage,
        decomposer,
        skinColor: strFlag(flags, 'skin', '') || undefined,
        hairColor: strFlag(flags, 'hair', '') || undefined,
        eyeColor: strFlag(flags, 'eye', '') || undefined,
        outfitColor: strFlag(flags, 'outfit', '') || undefined,
        accentColor: strFlag(flags, 'accent', '') || undefined,
        cloakColor: strFlag(flags, 'cloak', '') || undefined,
      });

      // Persist editable workspace (`layers/<id>.png` + auxiliary lashes + `rig-layout.json`) alongside `atlas.png` & `portrait25d.json`
      const round4 = (v: number) => Math.round(v * 10000) / 10000;
      const auxSaved: {
        upper_lashes?: { readonly file: string; readonly placementBoxNorm: readonly [number, number, number, number] };
        lower_lashes?: { readonly file: string; readonly placementBoxNorm: readonly [number, number, number, number] };
      } = {};
      for (const l of result.rawLayers) {
        await io.writeFile(io.joinPath(layersDir, `${l.id}.png`), encodePngRgba(l.width, l.height, l.rgba));
        if (l.id === 'eye_catchlight') {
          if (l.nativeUpperLashes) {
            await io.writeFile(
              io.joinPath(layersDir, 'upper_lashes.png'),
              encodePngRgba(l.nativeUpperLashes.width, l.nativeUpperLashes.height, l.nativeUpperLashes.rgba),
            );
            auxSaved.upper_lashes = {
              file: 'layers/upper_lashes.png',
              placementBoxNorm: l.nativeUpperLashes.placementBoxNorm.map(round4) as unknown as readonly [number, number, number, number],
            };
          }
          if (l.nativeLowerLashes) {
            await io.writeFile(
              io.joinPath(layersDir, 'lower_lashes.png'),
              encodePngRgba(l.nativeLowerLashes.width, l.nativeLowerLashes.height, l.nativeLowerLashes.rgba),
            );
            auxSaved.lower_lashes = {
              file: 'layers/lower_lashes.png',
              placementBoxNorm: l.nativeLowerLashes.placementBoxNorm.map(round4) as unknown as readonly [number, number, number, number],
            };
          }
        }
      }
      const layoutJson: PortraitLayoutFile25D = {
        format: 'holt.portrait25d.layout.v1',
        name,
        preset: presetForMeta,
        ...(decomposer ? { apiMode: effectiveApiMode } : {}),
        ...(effectiveTune && Object.keys(effectiveTune).length > 0 ? { tune: effectiveTune } : {}),
        ...(recordedHeadBox ? { interactionsHeadBox: recordedHeadBox } : {}),
        ...(recordedCanvasSize ? { interactionsCanvasSize: recordedCanvasSize } : {}),
        ...(Object.keys(auxSaved).length > 0 ? { auxiliaryLayers: auxSaved } : {}),
        chromaKeyHex: result.prompts.chromaKeyHex,
        headCropBoxNorm: result.prompts.headCropBoxNorm,
        chromaOptions,
        layers: Object.fromEntries(
          result.rawLayers.map((l) => [
            l.id,
            {
              file: `layers/${l.id}.png`,
              placementBoxNorm: (l.placementBoxNorm ?? [0, 0, 1, 1]).map(round4) as unknown as readonly [number, number, number, number],
              ...(l.inFrameBoxNorm
                ? {
                    inFrameBoxNorm: l.inFrameBoxNorm.map(round4) as unknown as readonly [number, number, number, number],
                  }
                : {}),
              offset: [0, 0] as const,
              scale: [1, 1] as const,
              visible: l.rgba.some((v, idx) => idx % 4 === 3 && v > 10),
            },
          ]),
        ) as PortraitLayoutFile25D['layers'],
      };
      await io.writeFile(layoutPath, encodeUtf8Bytes(JSON.stringify(layoutJson, null, 2) + '\n'));

      const atlasPath = io.joinPath(outDir, 'atlas.png');
      const jsonPath = io.joinPath(outDir, 'portrait25d.json');
      await io.writeFile(atlasPath, result.atlasPng);
      await io.writeFile(jsonPath, encodeUtf8Bytes(JSON.stringify(result.metadataJson, null, 2) + '\n'));

      let qaSheetPath: string | null = null;
      if (wantContact) {
        const qa = renderPortraitQaSheet25D(result.bundle, cellSize);
        qaSheetPath = io.joinPath(outDir, 'contact-sheet.png');
        await io.writeFile(qaSheetPath, qa.png);
      }

      if (decomposer) {
        const totalSec = ((Date.now() - tStart) / 1000).toFixed(1);
        io.writeStderr(
          `[craft rig-25d] done in ${totalSec}s (QA ${result.verification.passedCount}/${result.verification.totalGates} ${result.verification.passed ? 'passed' : 'WARN'})\n`,
        );
      }

      const totalTriangles = result.bundle.layers.reduce((acc, l) => acc + l.indices.length / 3, 0);
      const totalVertices = result.bundle.layers.reduce((acc, l) => acc + l.vertexCount, 0);
      const payload = {
        ok: result.verification.passed,
        command: 'rig-25d',
        name,
        preset: presetForMeta,
        source: result.source,
        ...(apiKey && !offline ? { model } : {}),
        ...(onlyPass ? { onlyPass } : {}),
        atlasPath,
        jsonPath,
        layoutPath,
        ...(qaSheetPath ? { contactSheetPath: qaSheetPath } : {}),
        atlasWidth: result.bundle.atlasWidth,
        atlasHeight: result.bundle.atlasHeight,
        layerCount: result.bundle.layers.length,
        vertexCount: totalVertices,
        triangleCount: totalTriangles,
        qaPassed: result.verification.passed,
        qaGatesPassed: result.verification.passedCount,
        qaGatesTotal: result.verification.totalGates,
        failedGates: result.verification.gates.filter((g) => !g.passed),
      };
      emitOutput(
        io,
        asJson,
        payload,
        `Auto-rigged 2.5D portrait "${name}" (${result.source}${apiKey && !offline ? `/${model}` : `/${presetForMeta}`}: ${result.bundle.layers.length} layers, ${totalVertices} verts, ${totalTriangles} tris, atlas=${result.bundle.atlasWidth}x${result.bundle.atlasHeight}, QA=${result.verification.passedCount}/${result.verification.totalGates}) -> ${outDir}`,
      );
      return result.verification.passed ? 0 : 1;
    }

    if (command === 'wash') {
      const inPath = positionals[0] ?? strFlag(flags, 'in', '');
      const outDir = strFlag(flags, 'out-dir', '');
      if (!inPath) return emitError(io, asJson, command, 'craft wash: missing input picture (craft wash <picture.png> --out-dir <dir>)');
      if (!outDir) return emitError(io, asJson, command, 'craft wash: missing --out-dir <dir>');
      const image = await decodeImageRgbaAsync25D(await io.readFile(inPath));
      const keyFlag = strFlag(flags, 'key', 'auto');
      const groundFlag = strFlag(flags, 'ground', 'frame');
      const anchorFlag = strFlag(flags, 'anchor', 'body');
      if (groundFlag !== 'frame' && groundFlag !== 'row') throw new Error(`--ground expects frame or row, got "${groundFlag}"`);
      if (anchorFlag !== 'body' && anchorFlag !== 'box') throw new Error(`--anchor expects body or box, got "${anchorFlag}"`);
      const washOpts: WashOptions = {
        key: keyFlag,
        ground: groundFlag,
        anchorX: anchorFlag,
        despill: boolFlag(flags, 'despill', true),
        ...(typeof flags.layout === 'string' ? { layout: parsePairFlag(flags.layout, 'layout') } : {}),
        ...(typeof flags.block === 'string' ? { block: parsePairFlag(flags.block, 'block') } : {}),
        ...(typeof flags.grid === 'string' ? { grid: parsePairFlag(flags.grid, 'grid') } : {}),
        ...(typeof flags.cell === 'string' ? { cell: parsePairFlag(flags.cell, 'cell') } : {}),
        ...(typeof flags['key-tolerance'] === 'string' ? { keyTolerance: numFlag(flags, 'key-tolerance', 72) } : {}),
        ...(typeof flags.speck === 'string' ? { speckSize: numFlag(flags, 'speck', 2) } : {}),
        ...(typeof flags['merge-gap'] === 'string' ? { mergeGap: numFlag(flags, 'merge-gap', 3) } : {}),
        ...(typeof flags.padding === 'string' ? { padding: numFlag(flags, 'padding', 1) } : {}),
        ...(typeof flags.columns === 'string' ? { sheetColumns: numFlag(flags, 'columns', 0) } : {}),
      };
      const washed = washPixelSheet(image.rgba, image.width, image.height, washOpts);
      await io.mkdirp(outDir);
      const stripPath = io.joinPath(outDir, 'strip.png');
      const previewPath = io.joinPath(outDir, 'preview.png');
      const animPath = io.joinPath(outDir, 'anim.png');
      const reportPath = io.joinPath(outDir, 'report.json');
      await io.writeFile(stripPath, encodePngRgba(washed.sheet.width, washed.sheet.height, washed.sheet.rgba));
      const preview = renderWashPreview(washed.sheet, {
        scale: numFlag(flags, 'preview-scale', 4),
        background: strFlag(flags, 'preview-bg', '#5c8a4e'),
      });
      await io.writeFile(previewPath, encodePngRgba(preview.width, preview.height, preview.rgba));
      const fps = Math.max(1, numFlag(flags, 'fps', 8));
      const animFrames = washed.frames.map((f) =>
        renderWashPreview(f, { scale: numFlag(flags, 'preview-scale', 4), background: strFlag(flags, 'preview-bg', '#5c8a4e') }),
      );
      await io.writeFile(animPath, encodeApngRgba(animFrames, { delayMs: 1000 / fps }));
      await io.writeFile(reportPath, encodeUtf8Bytes(JSON.stringify(washed.report, null, 2) + '\n'));
      if (boolFlag(flags, 'frames', false)) {
        const framesDir = io.joinPath(outDir, 'frames');
        await io.mkdirp(framesDir);
        for (let i = 0; i < washed.frames.length; i++) {
          const f = washed.frames[i]!;
          await io.writeFile(io.joinPath(framesDir, `${String(i).padStart(2, '0')}.png`), encodePngRgba(f.width, f.height, f.rgba));
        }
      }
      const rep = washed.report;
      emitOutput(
        io,
        asJson,
        {
          ok: true,
          command: 'wash',
          inputPath: inPath,
          frames: washed.frames.length,
          stripPath,
          previewPath,
          animPath,
          reportPath,
          report: rep,
        },
        `Washed ${inPath} (${image.width}x${image.height}) -> ${washed.frames.length} frame(s) of ${rep.cell[0]}x${rep.cell[1]} in ${outDir}: block ${rep.block[0].toFixed(2)}x${rep.block[1].toFixed(2)} px (${rep.blockSource}), ground row ${rep.groundY}, removed ${rep.fringePixelsRemoved} fringe + ${rep.speckPixelsRemoved} speck pixels, recoloured ${rep.spillPixelsRecoloured}, key-tinted left ${rep.keyTintedPixelsLeft}` +
          (rep.warnings.length > 0 ? `\nWarnings:\n- ${rep.warnings.join('\n- ')}` : ''),
      );
      return 0;
    }

    if (command === 'inspect-glb') {
      const inPath = positionals[0] ?? strFlag(flags, 'in', '');
      if (!inPath) {
        io.writeStderr('craft inspect-glb: missing <file.glb> input path\n');
        return 1;
      }
      const rawBytes = await io.readFile(inPath);
      const shouldNormalize = boolFlag(flags, 'normalize', Boolean(flags.out));
      let report = inspectGlbBytes3D(rawBytes);
      let outPath: string | null = null;

      if (shouldNormalize) {
        const presetId = strFlag(flags, 'preset', 'cozy-island-chibi') as Stylized3DPresetId;
        const targetHeight =
          flags.height !== undefined
            ? numFlag(flags, 'height', 1.35)
            : (STYLE_PRESETS_3D[presetId]?.targetHeightMeters ?? 1.35);
        const norm = normalizeGlbBytes3D(rawBytes, {
          targetHeightMeters: targetHeight,
          stylePreset: presetId in STYLE_PRESETS_3D ? presetId : 'cozy-island-chibi',
        });
        report = norm.report;
        outPath = strFlag(flags, 'out', inPath);
        await io.mkdirp(io.dirname(outPath));
        await io.writeFile(outPath, norm.glb);
      }

      const payload = {
        ok: true,
        command: 'inspect-glb',
        inputPath: inPath,
        ...(outPath ? { normalizedOutputPath: outPath } : {}),
        report,
      };
      emitOutput(
        io,
        asJson,
        payload,
        `${outPath ? 'Normalized' : 'Inspected'} ${inPath}${outPath ? ` -> ${outPath}` : ''}: ${report.triangleCount} tris, ${report.vertexCount} verts, ${report.jointNames.length} joints, animations=[${report.animationNames.join(', ')}], size=[${report.size.map((v) => v.toFixed(3)).join(', ')}]m, minY=${report.boundsMin[1].toFixed(4)}`,
      );
      return 0;
    }

    return emitError(io, asJson, command, `craft: unknown command "${command}". Run "craft --help" for usage.`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return emitError(io, asJson, command, `craft ${command} error: ${msg}`);
  }
}

export function createInMemoryCraftCliIo(
  initialFiles: Readonly<Record<string, Uint8Array>> = {},
  options: { readonly env?: Readonly<Record<string, string>>; readonly stdinBytes?: Uint8Array } = {},
): {
  readonly io: CraftCliIo;
  readonly files: Map<string, Uint8Array>;
  readonly stdoutLines: string[];
  readonly stderrLines: string[];
} {
  const files = new Map<string, Uint8Array>(Object.entries(initialFiles));
  const stdoutLines: string[] = [];
  const stderrLines: string[] = [];
  const io: CraftCliIo = {
    writeStdout(text) {
      stdoutLines.push(text);
    },
    writeStderr(text) {
      stderrLines.push(text);
    },
    writeFile(filePath, bytes) {
      files.set(filePath, new Uint8Array(bytes));
    },
    readFile(filePath) {
      const hit = files.get(filePath);
      if (!hit) throw new Error(`ENOENT: no such file "${filePath}"`);
      return hit;
    },
    mkdirp() {},
    joinPath: defaultJoinPath,
    dirname: defaultDirname,
    getEnv(varName) {
      return options.env?.[varName];
    },
    readStdin() {
      return options.stdinBytes ?? new Uint8Array(0);
    },
  };
  return { io, files, stdoutLines, stderrLines };
}
