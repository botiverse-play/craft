#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { runCraftCli } from '../dist/cli.js';

const code = await runCraftCli(process.argv.slice(2), {
  writeStdout: (s) => process.stdout.write(s),
  writeStderr: (s) => process.stderr.write(s),
  writeFile: (p, bytes) => fs.writeFileSync(p, bytes),
  readFile: (p) => new Uint8Array(fs.readFileSync(p)),
  mkdirp: (d) => fs.mkdirSync(d, { recursive: true }),
  joinPath: (...parts) => path.join(...parts),
  dirname: (p) => path.dirname(p),
  getEnv: (k) => process.env[k],
  readStdin: () => new Uint8Array(fs.readFileSync(0)),
});
if (code !== 0) {
  process.exitCode = code;
}
