#!/usr/bin/env node
// Reports minified and gzipped ESM bundle sizes for @holtjs/craft entry points.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmpDir = path.join(root, '.pack', '_size');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const tsdownEntry = createRequire(path.join(root, 'package.json')).resolve('tsdown');
const { build } = await import(pathToFileURL(tsdownEntry).href);

fs.rmSync(tmpDir, { recursive: true, force: true });

try {
  for (const [exp, src] of Object.entries(pkg.exports ?? {})) {
    const outDir = path.join(tmpDir, exp === '.' ? 'main' : exp.replace(/^\.\//, ''));
    await build({
      cwd: root,
      config: false,
      entry: { bundle: path.join(root, src) },
      outDir,
      format: 'esm',
      target: 'es2022',
      platform: 'neutral',
      fixedExtension: false,
      clean: true,
      minify: true,
      treeshake: true,
      dts: false,
      logLevel: 'silent',
    });
    const buf = fs.readFileSync(path.join(outDir, 'bundle.js'));
    const gz = zlib.gzipSync(buf, { level: 9 });
    const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
    console.log(`size ${exp.padEnd(12)} min=${kb(buf.length).padStart(8)}  gzip=${kb(gz.length).padStart(7)}`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
