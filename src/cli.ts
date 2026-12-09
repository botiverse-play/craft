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
  PORTRAIT_LAYERS_25D,
  PORTRAIT_PRESETS_25D,
  PORTRAIT_VOWELS_25D,
  createMultimodalPortraitDecomposer25D,
  decodeImageRgbaAsync25D,
  renderPortraitQaSheet25D,
  runPortraitAutoRigPipeline25D,
  type PortraitPresetId25D,
} from './portrait25d.ts';
import {
  PIXEL_FANTASY_PRESETS,
  RIG_BODY_KEYS,
  bakeDirectionalCharacterSheet,
  renderDecorPropSheet,
  type RigBodyKey,
} from './rig3d.ts';
import { bakePixelBlob47Sheet, bakePixelDualGridSheet, type TerrainTextureStyle } from './tilemap.ts';

export const CRAFT_CLI_VERSION = '0.10.1';

export interface CraftCliIo {
  writeStdout(text: string): void;
  writeStderr(text: string): void;
  writeFile(filePath: string, bytes: Uint8Array): void | Promise<void>;
  readFile(filePath: string): Uint8Array | Promise<Uint8Array>;
  mkdirp(dirPath: string): void | Promise<void>;
  joinPath(...segments: string[]): string;
  dirname(filePath: string): string;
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
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('-')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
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
  craft inspect-glb ./raw.glb --normalize --height 1.35 --out ./normalized.glb --json

Run "craft <command> --help" (e.g. "craft rig-25d --help") for command-specific flags.
`;

const RIG_25D_HELP_TEXT = `craft rig-25d (@holtjs/craft v${CRAFT_CLI_VERSION})
Auto-rig a single 2D character portrait (PNG or JPEG) into a 17-layer (9 body + 8 zoomed 2x head)
deformable 2.5D character bundle (atlas.png + portrait25d.json) and 6-pose extreme-angle QA sheet.

Usage:
  craft rig-25d --in <portrait.png|jpg> --api-key <token> --out-dir <dir> [options]
  craft rig-25d --preset <scholar-mage|island-ranger|cyber-idol> --out-dir <dir> [options]

Options:
  --in <path>             Input 2D character portrait image (PNG or JPEG; also accepted as first positional arg)
  --out-dir <dir>         Required output directory for atlas.png, portrait25d.json, and contact-sheet.png
  --api-key <token>       API token for native Gemini generateContent image decomposition (x-goog-api-key)
  --api-key-file <path>   Read API token from a local file path (alternative to --api-key)
  --model <id>            Multimodal image model ID (default: gemini-nano-banana-3)
  --endpoint <url>        Base v1beta endpoint URL (default: https://generativelanguage.googleapis.com/v1beta)
  --name <name>           Character bundle identifier (default: input filename stem, or AstralScholar)
  --hint <text>           Optional short character description hint for occluded-layer inpainting
  --preset <id>           Procedural archetype (scholar-mage | island-ranger | cyber-idol)
  --offline               Skip remote API decomposition and synthesize offline procedural layers
  --contact-sheet         Render 6-pose extreme-angle & vowel QA sheet contact-sheet.png (default: true)
  --json                  Print machine-readable JSON summary (including 12/12 QA gate report) to stdout

Examples:
  npx @holtjs/craft rig-25d --in ./character.png --api-key "<token>" --model gemini-nano-banana-3 --out-dir ./out/hero25d --json
  npx @holtjs/craft rig-25d --in ./character.jpg --api-key-file ./token.txt --name Hero --out-dir ./out/hero25d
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
    io.writeStdout(helpTopic === 'rig-25d' ? RIG_25D_HELP_TEXT : HELP_TEXT);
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
        io.writeStderr('craft rig-25d: missing required --out-dir <directory>\n');
        return 1;
      }

      const rawPreset = strFlag(flags, 'preset', 'scholar-mage');
      const presetId: PortraitPresetId25D =
        rawPreset in PORTRAIT_PRESETS_25D ? (rawPreset as PortraitPresetId25D) : 'scholar-mage';
      const inPath = positionals[0] ?? strFlag(flags, 'in', strFlag(flags, 'input', ''));
      const stemFromPath = inPath
        ? inPath
            .replace(/\\/g, '/')
            .split('/')
            .pop()!
            .replace(/\.[^.]+$/, '') || 'Portrait25D'
        : 'AstralScholar';
      const name = strFlag(flags, 'name', stemFromPath);
      const apiKeyFile = strFlag(flags, 'api-key-file', '');
      let apiKey = strFlag(flags, 'api-key', '').trim();
      if (!apiKey && apiKeyFile) {
        const keyBytes = await io.readFile(apiKeyFile);
        const G = globalThis as unknown as { TextDecoder?: new () => { decode(b: Uint8Array): string } };
        const keyStr = G.TextDecoder
          ? new G.TextDecoder().decode(keyBytes)
          : Array.from(keyBytes, (b) => String.fromCharCode(b)).join('');
        apiKey = keyStr.trim();
      }
      const offline = boolFlag(flags, 'offline', false);
      if (inPath && !apiKey && !offline) {
        io.writeStderr(
          'craft rig-25d: --in <portrait> requires --api-key <token> (or --api-key-file <path>) for multimodal decomposition, or pass --offline for procedural fallback.\n',
        );
        return 1;
      }
      await io.mkdirp(outDir);

      const endpoint = strFlag(flags, 'endpoint', '');
      const model = strFlag(flags, 'model', 'gemini-nano-banana-3');
      const characterHint = strFlag(flags, 'hint', strFlag(flags, 'prompt', '')) || undefined;
      const resolutionPx = numFlag(flags, 'size', 384);
      const wantContact = boolFlag(flags, 'contact-sheet', true);

      let referenceImage: { width: number; height: number; rgba: Uint8ClampedArray } | undefined;
      if (inPath) {
        const refBytes = await io.readFile(inPath);
        referenceImage = await decodeImageRgbaAsync25D(refBytes);
      }

      const decomposer =
        apiKey && !offline
          ? createMultimodalPortraitDecomposer25D({
              apiKey,
              model,
              ...(endpoint ? { endpoint } : {}),
            })
          : null;

      const result = await runPortraitAutoRigPipeline25D({
        name,
        preset: presetId,
        characterHint,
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

      const atlasPath = io.joinPath(outDir, 'atlas.png');
      const jsonPath = io.joinPath(outDir, 'portrait25d.json');
      await io.writeFile(atlasPath, result.atlasPng);
      await io.writeFile(jsonPath, encodeUtf8Bytes(JSON.stringify(result.metadataJson, null, 2) + '\n'));

      let qaSheetPath: string | null = null;
      if (wantContact) {
        const qa = renderPortraitQaSheet25D(result.bundle, 200);
        qaSheetPath = io.joinPath(outDir, 'contact-sheet.png');
        await io.writeFile(qaSheetPath, qa.png);
      }

      const totalTriangles = result.bundle.layers.reduce((acc, l) => acc + l.indices.length / 3, 0);
      const totalVertices = result.bundle.layers.reduce((acc, l) => acc + l.vertexCount, 0);
      const payload = {
        ok: result.verification.passed,
        command: 'rig-25d',
        name,
        preset: presetId,
        source: result.source,
        ...(apiKey && !offline ? { model } : {}),
        atlasPath,
        jsonPath,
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
        `Auto-rigged 2.5D portrait "${name}" (${result.source}${apiKey && !offline ? `/${model}` : `/${presetId}`}: ${result.bundle.layers.length} layers, ${totalVertices} verts, ${totalTriangles} tris, atlas=${result.bundle.atlasWidth}x${result.bundle.atlasHeight}, QA=${result.verification.passedCount}/${result.verification.totalGates}) -> ${outDir}`,
      );
      return result.verification.passed ? 0 : 1;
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

    io.writeStderr(`craft: unknown command "${command}". Run "craft --help" for usage.\n`);
    return 1;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    io.writeStderr(`craft ${command} error: ${msg}\n`);
    return 1;
  }
}

export function createInMemoryCraftCliIo(initialFiles: Readonly<Record<string, Uint8Array>> = {}): {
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
  };
  return { io, files, stdoutLines, stderrLines };
}
