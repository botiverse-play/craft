import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CRAFT_CLI_VERSION, createInMemoryCraftCliIo, runCraftCli } from '../src/cli.ts';

test('v0.9.0 craft CLI: presets, bake-hd, bake-pixel, ai3d & inspect-glb --normalize in-memory', async () => {
  // 1. `craft presets --json`
  const h1 = createInMemoryCraftCliIo();
  assert.equal(await runCraftCli(['presets', '--json'], h1.io), 0);
  const presets = JSON.parse(h1.stdoutLines.join(''));
  assert.equal(presets.version, CRAFT_CLI_VERSION);
  assert.ok(presets.hd3d.characters.includes('explorerBody'));
  assert.ok(presets.ai3d.stylePresets.includes('cozy-island-chibi'));

  // 2. `craft bake-hd` (character + contact sheet)
  const h2 = createInMemoryCraftCliIo();
  assert.equal(
    await runCraftCli(
      ['bake-hd', '--preset', 'explorerBody', '--cell-size', '48', '--ss', '1', '--out-dir', 'out/hd', '--json'],
      h2.io,
    ),
    0,
  );
  assert.ok((h2.files.get('out/hd/spritesheet.png')?.byteLength ?? 0) > 200);
  assert.ok((h2.files.get('out/hd/spritesheet_normal.png')?.byteLength ?? 0) > 200);
  assert.ok((h2.files.get('out/hd/contact-sheet.png')?.byteLength ?? 0) > 200);

  // 3. `craft bake-pixel` (blob47 tileset)
  const h3 = createInMemoryCraftCliIo();
  assert.equal(
    await runCraftCli(
      ['bake-pixel', '--tileset', 'blob47', '--tile-size', '16', '--out-dir', 'out/walls', '--json'],
      h3.io,
    ),
    0,
  );
  assert.ok((h3.files.get('out/walls/tileset.png')?.byteLength ?? 0) > 150);
  assert.ok((h3.files.get('out/walls/contact-sheet.png')?.byteLength ?? 0) > 150);

  // 4. `craft ai3d` + `craft inspect-glb --normalize`
  const h4 = createInMemoryCraftCliIo();
  assert.equal(
    await runCraftCli(
      ['ai3d', '--name', 'Sprout', '--headwear', 'leaf-sprout', '--outfit', '#6ab089', '--out', 'out/sprout.glb', '--json'],
      h4.io,
    ),
    0,
  );
  const ai3dJson = JSON.parse(h4.stdoutLines.join(''));
  assert.equal(ai3dJson.ok, true);
  assert.equal(ai3dJson.jointCount, 19);
  const glbBytes = h4.files.get('out/sprout.glb')!;
  assert.ok(glbBytes.byteLength > 2000);

  h4.stdoutLines.length = 0;
  assert.equal(
    await runCraftCli(
      ['inspect-glb', 'out/sprout.glb', '--normalize', '--height', '1.50', '--out', 'out/sprout-150.glb', '--json'],
      h4.io,
    ),
    0,
  );
  const inspJson = JSON.parse(h4.stdoutLines.join(''));
  assert.equal(inspJson.ok, true);
  assert.ok(Math.abs(inspJson.report.size[1] - 1.5) < 0.02);
  assert.ok(Math.abs(inspJson.report.boundsMin[1]) < 1e-3);
});

test('v0.9.0 bin/craft.mjs executes built .pack/bin/craft.mjs end-to-end as a standalone CLI binary', () => {
  const repoRoot = path.resolve(import.meta.dirname, '..');
  const packedBin = path.join(repoRoot, '.pack/bin/craft.mjs');
  if (!fs.existsSync(packedBin)) return;

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-cli-e2e-'));
  try {
    const glbOut = path.join(tmp, 'villager.glb');
    const stdout = execFileSync(
      process.execPath,
      [packedBin, 'ai3d', '--name', 'Maple', '--headwear', 'beret', '--out', glbOut, '--json'],
      { encoding: 'utf8' },
    );
    const res = JSON.parse(stdout);
    assert.equal(res.ok, true);
    assert.equal(res.name, 'Maple');
    assert.ok(fs.existsSync(glbOut) && fs.statSync(glbOut).size > 2000);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
