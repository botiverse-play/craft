#!/usr/bin/env node
// Builds a publish-ready pure-ESM copy of @holtjs/craft into ./.pack/ (gitignored) using tsdown.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.pack');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const tsdownEntry = createRequire(path.join(root, 'package.json')).resolve('tsdown');
const { build } = await import(pathToFileURL(tsdownEntry).href);

const entries = {};
const exportsOut = {};
for (const [key, src] of Object.entries(pkg.exports ?? {})) {
  if (typeof src !== 'string') throw new Error(`pack: export ${key} must be a string path`);
  const m = /^\.\/src\/(.+)\.ts$/.exec(src);
  if (!m) throw new Error(`pack: export ${src} is not a ./src/*.ts file`);
  const rel = m[1];
  entries[rel] = path.join(root, src);
  exportsOut[key] = { types: `./dist/${rel}.d.ts`, default: `./dist/${rel}.js` };
}

fs.rmSync(out, { recursive: true, force: true });

await build({
  cwd: root,
  config: false,
  entry: entries,
  outDir: path.join(out, 'dist'),
  format: 'esm',
  target: 'es2022',
  platform: 'neutral',
  fixedExtension: false,
  clean: true,
  treeshake: true,
  tsconfig: path.join(root, 'tsconfig.json'),
  dts: true,
  logLevel: 'warn',
});

for (const entry of Object.values(exportsOut)) {
  for (const file of Object.values(entry)) {
    if (!fs.existsSync(path.join(out, file))) {
      throw new Error(`pack: export ${file} was not emitted`);
    }
  }
}

for (const f of fs.readdirSync(path.join(out, 'dist'))) {
  if (!f.endsWith('.d.ts')) continue;
  const dts = fs.readFileSync(path.join(out, 'dist', f), 'utf8');
  const selfAlias = /\btype\s+([A-Za-z_$][\w$]*)\s*=\s*\1\s*;/.exec(dts);
  if (selfAlias) {
    throw new Error(`pack: circular self-referencing type alias \`type ${selfAlias[1]} = ${selfAlias[1]}\` in dist/${f}`);
  }
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-dts-check-'));
try {
  const distFile = (name) => path.join(out, 'dist', name).replaceAll('\\', '/');
  const consumerFile = path.join(tmpDir, 'consumer.ts');
  fs.writeFileSync(
    consumerFile,
    [
      `import Craft from ${JSON.stringify(distFile('index.js'))};`,
      `import { renderHdCharacterCell, bakeHdCharacterSheet, renderHdPropSprite, renderHdPropSheet, bakeHdDualGridSheet, HD_ISO_PRESETS } from ${JSON.stringify(distFile('hd3d.js'))};`,
      `import { createThreeBaker, createThreeKit, createThreeCharKit, trimRenderedSprite, addSilhouetteOutlineRgba, registerThreeAtlasOnStage, THREE_CRAFT_PALETTE } from ${JSON.stringify(distFile('three.js'))};`,
      `import { PixelCanvas, derivePixelRamp, compilePixelGrid, encodePngRgba } from ${JSON.stringify(distFile('pixel.js'))};`,
      `import { createRigState, renderRigPose, renderBodyAnimStrip, renderDecorPropSheet, PIXEL_FANTASY_PRESETS } from ${JSON.stringify(distFile('rig3d.js'))};`,
      `import { bakePixelDualGridSheet, bakePixelBlob47Sheet, bakeNormalMapRgba } from ${JSON.stringify(distFile('tilemap.js'))};`,
      `import { packSpriteAtlas } from ${JSON.stringify(distFile('atlas.js'))};`,
      `import { renderContactSheet } from ${JSON.stringify(distFile('inspect.js'))};`,
      `import { STYLE_PRESETS_3D, buildStylized3DPrompt, prepareReferenceImageFor3D, extractReferenceImagePalette, inspectGlbBytes3D, normalizeGlbBytes3D, createCozyChibiVillagerGlb, createStylizedQuadrupedGlb, createTripo3DClient, runStylizedCharacterPipeline3D, parseChibiCharacterDesignSpec3D } from ${JSON.stringify(distFile('ai3d.js'))};`,
      `import { PORTRAIT_LAYERS_25D, PORTRAIT_PRESETS_25D, buildDualScaleDecompositionPrompts25D, createMultimodalPortraitDecomposer25D, createProceduralPortraitLayers25D, packPortraitBundle25D, evaluatePortraitPoseDeform25D, verifyPortraitBundle25D, renderPortraitQaSheet25D, runPortraitAutoRigPipeline25D } from ${JSON.stringify(distFile('portrait25d.js'))};`,
      `import { CRAFT_CLI_VERSION, parseCraftCliArgs, runCraftCli, createInMemoryCraftCliIo } from ${JSON.stringify(distFile('cli.js'))};`,
      `import { washPixelSheet, measureBlockGrid, renderPoseCard, sliceSheetFrames, packWashFrames, renderWashPreview, encodeApngRgba, countKeyTintedPixels, type WashOptions, type WashResult } from ${JSON.stringify(distFile('wash.js'))};`,
      'type NotAny<T> = 0 extends (1 & T) ? never : true;',
      'const _ok: [',
      '  NotAny<PixelCanvas>,',
      '  NotAny<ReturnType<typeof bakeHdCharacterSheet>>,',
      '  NotAny<ReturnType<typeof createThreeBaker>>,',
      '  NotAny<ReturnType<typeof renderRigPose>>,',
      '  NotAny<ReturnType<typeof bakePixelDualGridSheet>>,',
      '  NotAny<ReturnType<typeof packSpriteAtlas>>,',
      '  NotAny<ReturnType<typeof renderContactSheet>>,',
      '  NotAny<ReturnType<typeof inspectGlbBytes3D>>,',
      '  NotAny<WashResult>,',
      '  NotAny<ReturnType<typeof washPixelSheet>["report"]["frames"][number]>,',
      '  NotAny<WashOptions>,',
      '] = [true, true, true, true, true, true, true, true, true, true, true];',
      'export function verify(): typeof _ok {',
      '  void Craft; void renderHdCharacterCell; void renderHdPropSprite; void renderHdPropSheet; void bakeHdDualGridSheet; void HD_ISO_PRESETS; void createThreeKit; void createThreeCharKit; void trimRenderedSprite; void addSilhouetteOutlineRgba; void registerThreeAtlasOnStage; void THREE_CRAFT_PALETTE; void derivePixelRamp; void compilePixelGrid; void encodePngRgba; void createRigState; void renderBodyAnimStrip; void renderDecorPropSheet; void PIXEL_FANTASY_PRESETS; void bakePixelBlob47Sheet; void bakeNormalMapRgba; void STYLE_PRESETS_3D; void buildStylized3DPrompt; void prepareReferenceImageFor3D; void extractReferenceImagePalette; void normalizeGlbBytes3D; void createCozyChibiVillagerGlb; void createStylizedQuadrupedGlb; void createTripo3DClient; void runStylizedCharacterPipeline3D; void parseChibiCharacterDesignSpec3D; void PORTRAIT_LAYERS_25D; void PORTRAIT_PRESETS_25D; void buildDualScaleDecompositionPrompts25D; void createMultimodalPortraitDecomposer25D; void createProceduralPortraitLayers25D; void packPortraitBundle25D; void evaluatePortraitPoseDeform25D; void verifyPortraitBundle25D; void renderPortraitQaSheet25D; void runPortraitAutoRigPipeline25D; void measureBlockGrid; void renderPoseCard; void sliceSheetFrames; void packWashFrames; void renderWashPreview; void encodeApngRgba; void countKeyTintedPixels; void CRAFT_CLI_VERSION; void parseCraftCliArgs; void runCraftCli; void createInMemoryCraftCliIo;',
      '  return _ok;',
      '}',
    ].join('\n') + '\n',
  );
  const tsPkgDir = path.dirname(createRequire(path.join(root, 'package.json')).resolve('typescript'));
  const tscBin = path.join(tsPkgDir, '../bin/tsc');
  execFileSync(process.execPath, [
    tscBin,
    '--noEmit',
    '--strict',
    '--module', 'ESNext',
    '--moduleResolution', 'bundler',
    '--target', 'ES2022',
    '--lib', 'ES2022',
    consumerFile,
  ], { cwd: tmpDir, stdio: 'inherit' });
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const copied = [];
for (const f of pkg.files ?? []) {
  if (f === 'src') continue;
  const from = path.join(root, f);
  if (!fs.existsSync(from)) throw new Error(`pack: lists ${f} in "files" but it does not exist`);
  fs.cpSync(from, path.join(out, f), { recursive: true });
  copied.push(f);
}
if (fs.existsSync(path.join(out, 'bin/craft.mjs'))) {
  fs.chmodSync(path.join(out, 'bin/craft.mjs'), 0o755);
}

const {
  scripts: _scripts,
  devDependencies: _dev,
  packageManager: _pm,
  exports: _src,
  files: _files,
  ...rest
} = pkg;

const outPkg = {
  ...rest,
  private: true,
  exports: exportsOut,
  files: ['dist', ...copied],
};

fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify(outPkg, null, 2) + '\n');
console.log(`pack: wrote .pack/ (${pkg.name}@${pkg.version}, pure ESM + .d.ts via tsdown)`);
