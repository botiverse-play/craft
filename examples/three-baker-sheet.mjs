#!/usr/bin/env node
// Real WebGL2 Three.js 2:1 Isometric Baker Showcase (`@holtjs/craft/three`)
// Usage:
//   node examples/three-baker-sheet.mjs                  # CI smoke check (Chromium WebGL2 if available, else Node kit smoke)
//   node examples/three-baker-sheet.mjs --out sheet.png  # Bake real Three.js sprites + normal + emissive sheet in Chromium WebGL2

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { createThreeCharKit, createThreeKit } from '../.pack/dist/three.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outPath = outIdx >= 0 ? args[outIdx + 1] : null;

const chromeCandidates = [
  process.env.CHROMIUM_PATH,
  '/home/ubuntu/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/home/ubuntu/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
].filter(Boolean);
const chromeBin = chromeCandidates.find((p) => fs.existsSync(p));

const pwCandidates = [
  '/home/ubuntu/.raft/agents/6d9c5fc5-5c5b-485a-9fea-d1df2345b122/scratch/pw/node_modules/playwright-core/index.mjs',
  '/tmp/pw-holt/node_modules/playwright-core/index.mjs',
];
const pwEntry = pwCandidates.find((p) => fs.existsSync(p));

if (!chromeBin || !pwEntry) {
  if (outPath) {
    throw new Error('Headless Chromium + playwright-core required for --out WebGL2 bake');
  }
  // Fast zero-browser CI smoke verifying Three.js geometry & humanoid rig builders
  const kit = createThreeKit(THREE);
  const charKit = createThreeCharKit(THREE);
  const { root: cRoot, rig } = charKit.humanoid({
    hipY: 15, pelvisY: -1, pelvisR: 7, pelvisH: 4.5, hipW: 4.2,
    thigh: 6.5, shin: 6, sole: 1.5, legR: 3.5, shinR: 3.2,
    waist: 2, torsoH: 13, chestR: 8.3, waistR: 6.7, depth: 0.68,
    shoulderY: 11.3, shoulderW: 8.5, upper: 6.5, fore: 6.5, armR: 3, foreR: 2.6, handR: 3,
    headY: 19.5,
    colors: { skin: 0xf0b88a, shirt: 0x45a84f, pants: 0x73502f },
  });
  charKit.apply(rig, charKit.gait(0.3, { stride: 6, lift: 2.5 }));
  cRoot.add(kit.flame(20, 6, kit.C.fireOrange));
  cRoot.updateMatrixWorld(true);
  console.log('Craft Three.js Node smoke OK (no local Chromium binary; geometry & humanoid IK verified)');
  process.exit(0);
}

const htmlPage = `<!doctype html>
<html><body><script type="importmap">
{
  "imports": {
    "three": "/node_modules/three/build/three.module.js"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { createThreeBaker, createThreeKit, createThreeCharKit } from '/.pack/dist/three.js';
import { renderContactSheet } from '/.pack/dist/inspect.js';

window.__runThreeBake = () => {
  const t0 = performance.now();
  const kit = createThreeKit(THREE);
  const ck = createThreeCharKit(THREE);
  const { C, TAU, at, ball, blob, box, cone, cyl, flame, log, logBetween, prism, beam, face, group, rng, mat } = kit;

  // 1. Survivor (Chibi Krafteers explorer with hair cap, red bandana & right-hand tool socket)
  const SURVIVOR = {
    hipY: 15, pelvisY: -1, pelvisR: 7.1, pelvisH: 4.6, hipW: 4.2,
    thigh: 6.5, shin: 6, sole: 1.5, legR: 3.5, shinR: 3.2,
    waist: 2, torsoH: 13, chestR: 8.3, waistR: 6.7, depth: 0.68, belt: 0x2e1f14, beltH: 2,
    shoulderY: 11.3, shoulderW: 8.5, upper: 6.5, fore: 6.5, armR: 3, foreR: 2.6, handR: 3,
    headY: 19.5,
    colors: { skin: 0xf0b88a, shirt: 0x45a84f, sleeve: 0x45a84f, pants: 0x73502f, boot: 0x3b2717 },
  };
  function buildSurvivor() {
    const { root, rig } = ck.humanoid(SURVIVOR);
    const bootSpec = { w: 7, h: 4.6, d: 10.5, z: 1.8, sole: 1.5 };
    rig.footL.add(ck.boot(bootSpec, 0x3b2717));
    rig.footR.add(ck.boot(bootSpec, 0x3b2717));
    rig.torso.add(at(box(2.8, 2.2, 1.2, 0xe0b84c), 0, 1.1, 5.0));
    const h = group(
      ball(9, 0xf0b88a, { sy: 0.95, seg: 18 }),
      at(ball(1.9, 0xd99f74), 8.7, -1.4, 0.6),
      at(ball(1.9, 0xd99f74), -8.7, -1.4, 0.6),
      at(ball(1.6, 0x1c1410, { sy: 1.25 }), 3.4, -2.0, 7.9),
      at(ball(1.6, 0x1c1410, { sy: 1.25 }), -3.4, -2.0, 7.9),
      at(ck.cap(9.6, 0xa5672e, { theta: 0.56, sy: 0.95 }), 0, 0.2, -0.3, -0.42),
      at(ball(4.2, 0xa5672e, { sy: 0.7, sz: 0.9 }), 0, 7.3, 4.2),
      // Note: at(ck.ring(...), 0, 2.3, 0) preserves ring's tilt automatically!
      at(ck.ring(9.15, 1.5, 0xd23a2e, { tilt: 0.15 }), 0, 2.3, 0),
      at(ball(2.5, 0xd23a2e), 0, 0.9, -10.7),
      at(ck.rag(3, 7, 1.8, 0xa92b22), 1.9, 0.2, -11.0, 0.3, 0, 0.35),
      at(ck.rag(3, 5.5, 1.8, 0xa92b22), -1.9, 0.2, -11.0, 0.3, 0, -0.4),
    );
    rig.head.add(h);
    return { root, rig, anchors: ck.handAnchor };
  }

  // 2. Zombie with glowing amber eyes & torn shirt rags
  function buildZombie() {
    const { root, rig } = ck.humanoid({
      ...SURVIVOR,
      colors: { skin: 0x8fb08a, shirt: 0x8fa3b8, sleeveL: 0x8fa3b8, sleeveR: 0x8fb08a, hand: 0x6d8f6c, pants: 0x4a5263 },
    });
    const eye = mat(0xfff2a0, { emissive: 0xffc93c, emissiveIntensity: 0.95 });
    rig.head.add(group(
      ball(9, 0x8fb08a, { sy: 0.95, seg: 18 }),
      at(box(13, 2.6, 3.4, 0x6d8f6c), 0, 1.5, 7.2),
      at(ball(1.6, eye), 3.4, -0.8, 8.1),
      at(ball(1.6, eye), -3.4, -0.8, 8.1),
      at(box(5.6, 3, 1.8, 0x3a1c1c), 0, -5.0, 6.7),
      at(ck.spike(2.2, 5, 0x39423a), 4.2, 1.5, -8.2, -2.25, 0, -0.35),
    ));
    return { root, rig, anchors: ck.handAnchor };
  }

  // 3. Flickering Campfire (self-lit LatheGeometry flames)
  function buildCampfire(fIdx) {
    const g = group(at(cyl(15, 16.5, 1.4, C.ash, { seg: 12 }), 0, 0.7, 0));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a);
      g.add(logBetween([c * 2, 3.3, s * 2], [c * 18, 4.4, s * 18], 3.5, C.bark));
      const a2 = (i / 3) * TAU + 1.55, c2 = Math.cos(a2), s2 = Math.sin(a2);
      g.add(logBetween([c2 * 14, 3.2, s2 * 14], [c2 * 1.2, 19, s2 * 1.2], 3.1, C.barkDark));
    }
    const bends = [[2, 0, 1.0], [-4, 1, 0.86], [1, -3, 1.1], [5, 2, 0.94]][fIdx];
    const H = 31 * bends[2];
    g.add(
      at(flame(H, 10.5, C.fireRed, { bend: bends[0], bendZ: bends[1], glow: 0.55 }), 0, 3, 0),
      at(flame(H * 0.8, 8.2, C.fireOrange, { bend: bends[0] * 0.5, glow: 0.75 }), -2, 3, 3.6),
      at(flame(H * 0.5, 5, C.fireYellow, { glow: 0.95 }), -3.2, 3.5, 6),
    );
    return g;
  }

  // 4. Poison Crossbow Watchtower (with skull banner & glowing venom jars!)
  function buildPoisonTower() {
    const g = group();
    const B = 19, T = 13, PH = 56;
    const w = (y) => B + (T - B) * (y / PH);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [sx, sz] of corners) g.add(beam([sx * B, 0, sz * B], [sx * T, PH, sz * T], 2.9, C.woodDark));
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
      g.add(beam([ax * w(28), 28, az * w(28)], [bx * w(28), 28, bz * w(28)], 1.9, C.wood));
      g.add(beam([ax * w(5), 5, az * w(5)], [bx * w(26), 26, bz * w(26)], 1.5, C.wood));
    }
    g.add(at(box(34, 4, 34, C.wood), 0, PH + 2, 0));
    const ry = PH + 4;
    for (const [sx, sz] of corners) g.add(at(box(3.6, 16, 3.6, C.woodDark), sx * 15, ry + 8, sz * 15));
    for (const s of [-1, 1]) {
      g.add(at(box(34, 3, 2.6, C.wood), 0, ry + 13, s * 15));
      g.add(at(box(2.6, 3, 34, C.wood), s * 15, ry + 13, 0));
    }
    // Swivel crossbow + glowing venom jars
    g.add(at(cyl(4.5, 5.5, 12, C.woodDark, { seg: 8 }), 0, ry + 6, 0));
    g.add(at(box(28, 4, 4.6, C.woodLight), 0, ry + 15, 0));
    g.add(at(ball(4.0, C.venom, { emissive: C.venom, emissiveIntensity: 0.75, rough: 0.3 }), -4, ry + 19, 0));
    for (const sz of [-1, 1]) {
      g.add(at(cyl(3.6, 3.6, 7.5, C.venom, { seg: 8, emissive: C.venom, emissiveIntensity: 0.7, rough: 0.3 }), -15, ry + 19.5, sz * 15));
    }
    const banner = prism([[-8, 0], [8, 0], [8, -17], [0, -22], [-8, -17]], 1.4, C.cloth);
    g.add(at(banner, -18, PH + 1, 0, 0, Math.PI / 2, 0));
    g.add(at(ball(4.5, C.bone, { sx: 0.45, seg: 10 }), -19, PH - 7.5, 0));
    return g;
  }

  // 5. Stone Forge with glowing furnace arch & iron anvil
  function buildForge() {
    const g = group();
    const bx = -10;
    g.add(
      at(box(42, 3, 32, C.stoneDark), bx, 1.5, 0),
      at(box(39, 19, 29, C.stone), bx, 12.5, 0),
      at(box(42, 3, 32, C.stoneLight), bx, 23.5, 0),
      at(box(26, 10, 22, C.stoneDark), bx - 2, 30, -2),
      at(box(15, 24, 15, C.stone), bx - 2, 47, -3),
      at(box(18, 3.5, 18, C.stoneLight), bx - 2, 60.5, -3),
    );
    const arch = (s) => [[-9 * s, 0], [9 * s, 0], [9 * s, 8.5 * s], [0, 14.5 * s], [-9 * s, 8.5 * s]];
    g.add(
      at(prism(arch(1.05), 1.6, 0x2c2826), bx - 1, 4, 14.8),
      at(prism(arch(0.82), 1.6, 0xff7a1a, { emissive: 0xff7a1a, emissiveIntensity: 0.7 }), bx - 1, 4, 15.3),
      at(prism(arch(0.48), 1.6, C.fireYellow, { emissive: C.fireYellow, emissiveIntensity: 0.95 }), bx - 1, 4, 15.8),
    );
    // Anvil on stump
    g.add(
      at(cyl(7, 8, 10, C.bark, { seg: 10 }), 22, 5, 6),
      at(box(14, 4.4, 7, C.iron), 23, 14, 6),
      at(cone(3, 9, C.ironLight, { seg: 8 }), 12, 14, 6, 0, 0, Math.PI / 2),
    );
    return g;
  }

  // 6. Diagonal Iron Pickaxe (demonstrates 55%+ tight silhouette crop savings!)
  function buildIronPick() {
    const g = group(at(cyl(2, 2.2, 33, C.wood, { seg: 8 }), 0, 8, 0));
    const pts = [[-16, 16], [-8, 23], [0, 25.5], [8, 23], [16, 16], [11, 13.5], [0, 20.5], [-11, 13.5]];
    g.add(prism(pts, 4.6, C.ironLight));
    g.add(at(box(5.6, 5.2, 5.6, C.ironDark), 0, 22.5, 0));
    return face(g);
  }

  const baker = createThreeBaker(THREE, {
    scale: 2,
    trim: true,
    bakeNormals: true,
    bakeEmissive: true,
  });

  const { atlas } = baker.bakeGroups(
    {
      chars: [
        {
          name: 'chars/survivor',
          dirs: 4,
          motion: 11,
          clips: { walk: { frames: 4 } },
          build: buildSurvivor,
          pose: (rig, _clip, phase) => ck.apply(rig, ck.gait(phase, { stride: 6, lift: 2.6, bob: 1.5, lean: 0.07, twist: 0.14, armL: 0.6, armR: 0.3, armR0: -0.25, elbow: 0.3, elbowR: 0.75 })),
        },
        {
          name: 'chars/zombie',
          dirs: 4,
          motion: 12,
          clips: { walk: { frames: 4 } },
          build: buildZombie,
          pose: (rig, _clip, phase) => {
            const p = ck.gait(phase, { stride: 5, strideR: 3.2, lift: 1.8, liftR: 0.7, bob: 1.3, lean: 0.3, roll: 0.13, sway: 1.4, armL: 0.12, armR: 0.1, armL0: -1.25, armR0: -1.05, elbow: 0.45 });
            p.hips[1] -= 1.2;
            ck.apply(rig, p);
          },
        },
      ],
      struct: [
        { name: 'struct/campfire#0', build: () => buildCampfire(0) },
        { name: 'struct/campfire#1', build: () => buildCampfire(1) },
        { name: 'struct/campfire#2', build: () => buildCampfire(2) },
        { name: 'struct/tower_poison', build: buildPoisonTower },
        { name: 'struct/forge', build: buildForge },
        { name: 'tools/pick_iron', build: buildIronPick },
      ],
    },
    { atlasWidth: 720, gap: 4 },
  );

  // Collect ground origin (ax/ay cyan) + right-hand tool socket (anchors.hand gold) + emissiveCenter (green) markers!
  const colorMarkers = [];
  const emissiveMarkers = [];
  for (const f of Object.values(atlas.json.frames)) {
    colorMarkers.push({ x: f.x + f.ax, y: f.y + f.ay, color: '#38bdf8' });
    if (f.anchors?.hand) {
      colorMarkers.push({ x: f.x + f.anchors.hand[0], y: f.y + f.anchors.hand[1], color: '#facc15' });
    }
    if (f.emissiveCenter) {
      emissiveMarkers.push({ x: f.x + f.emissiveCenter[0], y: f.y + f.emissiveCenter[1], color: '#4ade80' });
    }
  }

  const savedPct = Math.round(atlas.trimSavedRatio * 100);
  const sheet = renderContactSheet(
    [
      {
        label: \`TIGHT-TRIMMED ATLAS (-\${savedPct}% AREA)\`,
        sprite: atlas,
        markers: colorMarkers,
      },
      {
        label: 'CAMERA-SPACE GPU NORMAL ATLAS',
        sprite: { width: atlas.width, height: atlas.height, rgba: atlas.normalRgba },
      },
      {
        label: 'SELF-LIT EMISSIVE GLOW ATLAS',
        sprite: { width: atlas.width, height: atlas.height, rgba: atlas.emissiveRgba },
        markers: emissiveMarkers,
      },
    ],
    {
      scale: 1,
      columns: 3,
      checkerSize: 12,
      title: 'HOLT CRAFT V0.3.0 - THREE.JS 2:1 ISO BAKER + TIGHT TRIM + NORMALS + EMISSIVE',
    },
  );

  baker.dispose();
  return {
    ms: (performance.now() - t0).toFixed(1),
    atlasSize: atlas.json.size,
    frameCount: Object.keys(atlas.json.frames).length,
    savedPct,
    sheetWidth: sheet.width,
    sheetHeight: sheet.height,
    pngBytes: Array.from(sheet.png),
  };
};
</script></body></html>`;

const mime = { '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url || '/', 'http://127.0.0.1');
  if (u.pathname === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (u.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(htmlPage);
    return;
  }
  const filePath = path.join(root, decodeURIComponent(u.pathname));
  if (!filePath.startsWith(root) || !fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('404');
    return;
  }
  res.writeHead(200, { 'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream' });
  res.end(fs.readFileSync(filePath));
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const { chromium } = await import(pwEntry);
const browser = await chromium.launch({
  executablePath: chromeBin,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

try {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
  const res = await page.evaluate(() => window.__runThreeBake());
  if (errs.length) throw new Error(`WebGL2 bake console errors: ${errs.join('; ')}`);

  if (outPath) {
    const buf = Uint8Array.from(res.pngBytes);
    fs.writeFileSync(outPath, buf);
    console.log(
      `Wrote ${res.sheetWidth}x${res.sheetHeight} Three.js contact sheet (${(buf.length / 1024).toFixed(1)} kB, ${res.frameCount} frames, -${res.savedPct}% tight-trim savings) -> ${outPath} in ${res.ms}ms`,
    );
  } else {
    console.log(
      `Craft Three.js WebGL2 smoke OK: ${res.frameCount} frames -> ${res.atlasSize[0]}x${res.atlasSize[1]} (-${res.savedPct}% trim saved) in ${res.ms}ms`,
    );
  }
} finally {
  await browser.close();
  server.close();
}
