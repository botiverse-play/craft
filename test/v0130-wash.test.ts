import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CRAFT_CLI_VERSION, createInMemoryCraftCliIo, runCraftCli } from '../src/cli.ts';
import { encodePngRgba, type PixelSpriteLike } from '../src/pixel.ts';
import { decodeJpegRgba25D, decodePngRgbaAsync25D, encodeJpegRgba25D } from '../src/portrait25d.ts';
import { PIXEL_FANTASY_PRESETS, bakeDirectionalCharacterSheet } from '../src/rig3d.ts';
import {
  countKeyTintedPixels,
  encodeApngRgba,
  measureBlockGrid,
  renderPoseCard,
  renderWashPreview,
  sliceSheetFrames,
  washPixelSheet,
  type WashResult,
} from '../src/wash.ts';

// ---- a known sprite sheet, drawn by craft's own pixel rig (nothing borrowed) ----
const CELL = 64;
const baked = bakeDirectionalCharacterSheet(PIXEL_FANTASY_PRESETS.keeperBody, {
  dirs: 4,
  rows: [{ clip: 'walk', name: 'walk' }],
  cellSize: CELL,
});
// rows 0..1 = facing south and east, 4 walk frames each -> a 2 x 4 sheet of 8 known frames
const TRUTH: PixelSpriteLike[] = sliceSheetFrames(baked.rgba, baked.width, baked.height, CELL).slice(0, 8);
const CARD_W = 1280;
const CARD_H = 960;
const BLOCK = 10;
const CARD = renderPoseCard(TRUTH, { layout: [2, 4], size: [CARD_W, CARD_H], block: BLOCK });

// ---- degradations an image model / a messenger app would apply ----
interface Degrade {
  scale?: readonly [number, number];
  shift?: readonly [number, number];
  blur?: number;
  noise?: number;
  jpeg?: number;
}

function cubic(t: number): [number, number, number, number] {
  const a = -0.5;
  const t2 = t * t;
  const t3 = t2 * t;
  return [a * t3 - 2 * a * t2 + a * t, (a + 2) * t3 - (a + 3) * t2 + 1, -(a + 2) * t3 + (2 * a + 3) * t2 - a * t, -a * t3 + a * t2];
}

function degrade(src: PixelSpriteLike, d: Degrade): Uint8ClampedArray {
  const w = src.width;
  const h = src.height;
  let cur = new Float32Array(w * h * 3);
  const [sx, sy] = d.scale ?? [1, 1];
  const [dx, dy] = d.shift ?? [0, 0];
  if (sx === 1 && sy === 1 && dx === 0 && dy === 0) {
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) cur[i * 3 + c] = src.rgba[i * 4 + c]!;
  } else {
    // bicubic resample about the centre, magenta outside
    const key = [255, 0, 255];
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5 - h / 2 - dy) / sy + h / 2 - 0.5;
      const y0 = Math.floor(v);
      const wy = cubic(v - y0);
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5 - w / 2 - dx) / sx + w / 2 - 0.5;
        const x0 = Math.floor(u);
        const wx = cubic(u - x0);
        for (let c = 0; c < 3; c++) {
          let acc = 0;
          for (let j = 0; j < 4; j++) {
            const yy = y0 - 1 + j;
            for (let i = 0; i < 4; i++) {
              const xx = x0 - 1 + i;
              const s = xx < 0 || yy < 0 || xx >= w || yy >= h ? key[c]! : src.rgba[(yy * w + xx) * 4 + c]!;
              acc += s * wx[i]! * wy[j]!;
            }
          }
          cur[(y * w + x) * 3 + c] = acc;
        }
      }
    }
  }
  if (d.blur) {
    const r = Math.ceil(d.blur * 3);
    const k: number[] = [];
    let ks = 0;
    for (let i = -r; i <= r; i++) {
      k.push(Math.exp(-(i * i) / (2 * d.blur * d.blur)));
      ks += k[k.length - 1]!;
    }
    for (const horizontal of [true, false]) {
      const nxt = new Float32Array(w * h * 3);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          for (let c = 0; c < 3; c++) {
            let acc = 0;
            for (let i = -r; i <= r; i++) {
              const xx = Math.min(w - 1, Math.max(0, horizontal ? x + i : x));
              const yy = Math.min(h - 1, Math.max(0, horizontal ? y : y + i));
              acc += cur[(yy * w + xx) * 3 + c]! * k[i + r]!;
            }
            nxt[(y * w + x) * 3 + c] = acc / ks;
          }
        }
      }
      cur = nxt;
    }
  }
  if (d.noise) {
    let seed = 12345;
    const rnd = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed + 0.5) / 4294967296;
    };
    for (let i = 0; i < cur.length; i++) {
      cur[i] = cur[i]! + Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()) * d.noise;
    }
  }
  let out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = Math.round(cur[i * 3]!);
    out[i * 4 + 1] = Math.round(cur[i * 3 + 1]!);
    out[i * 4 + 2] = Math.round(cur[i * 3 + 2]!);
    out[i * 4 + 3] = 255;
  }
  if (d.jpeg) {
    out = decodeJpegRgba25D(encodeJpegRgba25D(w, h, out, { quality: d.jpeg, subsample420: true })).rgba;
  }
  return out;
}

/** Wrong pixels of each washed frame against the known frame, at the best whole-pixel offset (frames are re-anchored). */
function score(result: WashResult, tolerance: number): { wrong: number; opaque: number } {
  let wrong = 0;
  let opaque = 0;
  TRUTH.forEach((truth, f) => {
    const got = result.frames[f];
    let truthOpaque = 0;
    for (let i = 3; i < truth.rgba.length; i += 4) if (truth.rgba[i]! >= 128) truthOpaque++;
    opaque += truthOpaque;
    if (!got) {
      wrong += truthOpaque;
      return;
    }
    // bounding boxes of both, then every offset within 3 px of box-to-box alignment
    const boxOf = (img: PixelSpriteLike): [number, number] => {
      let x0 = img.width;
      let y0 = img.height;
      for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
          if (img.rgba[(y * img.width + x) * 4 + 3]! < 128) continue;
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
        }
      }
      return [x0, y0];
    };
    const [tx0, ty0] = boxOf(truth);
    const [gx0, gy0] = boxOf(got);
    let best = Infinity;
    for (let oy = gy0 - ty0 - 3; oy <= gy0 - ty0 + 3; oy++) {
      for (let ox = gx0 - tx0 - 3; ox <= gx0 - tx0 + 3; ox++) {
        let bad = 0;
        // every pixel of the union: truth cell placed at (ox, oy) in the washed cell
        for (let y = Math.min(0, oy); y < Math.max(got.height, oy + CELL) && bad < best; y++) {
          for (let x = Math.min(0, ox); x < Math.max(got.width, ox + CELL); x++) {
            const tx = x - ox;
            const ty = y - oy;
            const ti = tx >= 0 && ty >= 0 && tx < CELL && ty < CELL ? (ty * CELL + tx) * 4 : -1;
            const gi = x >= 0 && y >= 0 && x < got.width && y < got.height ? (y * got.width + x) * 4 : -1;
            const ta = ti >= 0 && truth.rgba[ti + 3]! >= 128;
            const ga = gi >= 0 && got.rgba[gi + 3]! >= 128;
            if (ta !== ga) bad++;
            else if (ta && ga) {
              const d = Math.max(
                Math.abs(truth.rgba[ti]! - got.rgba[gi]!),
                Math.abs(truth.rgba[ti + 1]! - got.rgba[gi + 1]!),
                Math.abs(truth.rgba[ti + 2]! - got.rgba[gi + 2]!),
              );
              if (d > tolerance) bad++;
            }
          }
        }
        if (bad < best) best = bad;
      }
    }
    wrong += best;
  });
  return { wrong, opaque };
}

interface Case {
  name: string;
  d: Degrade;
  /** Allowed wrong pixels at colour tolerance `tol` (per channel, 0..255). */
  maxWrong: number;
  tol: number;
}

const CASES: Case[] = [
  { name: 'clean', d: {}, maxWrong: 0, tol: 0 },
  { name: 'shift 5,3 px', d: { shift: [5, 3] }, maxWrong: 0, tol: 0 },
  { name: 'shift half a block', d: { shift: [5, 5] }, maxWrong: 0, tol: 0 },
  { name: 'scale 0.95', d: { scale: [0.95, 0.95] }, maxWrong: 0, tol: 0 },
  { name: 'scale 0.98', d: { scale: [0.98, 0.98] }, maxWrong: 0, tol: 0 },
  { name: 'scale 1.03', d: { scale: [1.03, 1.03] }, maxWrong: 0, tol: 0 },
  { name: 'scale 1.07', d: { scale: [1.07, 1.07] }, maxWrong: 0, tol: 0 },
  { name: 'scale 1.06 x 0.94 (non-square)', d: { scale: [1.06, 0.94] }, maxWrong: 0, tol: 0 },
  { name: 'blur 1', d: { blur: 1 }, maxWrong: 0, tol: 0 },
  { name: 'blur 2 + JPEG 80', d: { blur: 2, jpeg: 80 }, maxWrong: 0, tol: 24 },
  { name: 'blur 2 + JPEG 60 + noise 6', d: { blur: 2, jpeg: 60, noise: 6 }, maxWrong: 0, tol: 24 },
  { name: 'scale 1.03 + blur 2 + JPEG 80', d: { scale: [1.03, 1.03], blur: 2, jpeg: 80 }, maxWrong: 0, tol: 24 },
  { name: 'scale 0.95 + shift + blur 1.5 + noise 6 + JPEG 70', d: { scale: [0.95, 0.95], shift: [7, -4], blur: 1.5, noise: 6, jpeg: 70 }, maxWrong: 0, tol: 24 },
];

test('v0.13.0 wash: a known sprite sheet blown up to blocks, then shifted / scaled / blurred / noised, comes back pixel for pixel', () => {
  const lines: string[] = [];
  for (const c of CASES) {
    const big = degrade(CARD, c.d);
    const result = washPixelSheet(big, CARD_W, CARD_H);
    const { wrong, opaque } = score(result, c.tol);
    const [sx, sy] = c.d.scale ?? [1, 1];
    const rep = result.report;
    // smallest per-channel colour tolerance at which nothing is wrong (reported, not asserted)
    const need = [0, 1, 2, 3, 4, 6, 8, 12, 16, 20, 24].find((t) => score(result, t).wrong === 0) ?? -1;
    lines.push(
      `${c.name.padEnd(48)} block ${rep.block[0].toFixed(3)} x ${rep.block[1].toFixed(3)} (true ${(BLOCK * sx).toFixed(2)} x ${(BLOCK * sy).toFixed(2)})  fit ${rep.latticeFit.toFixed(2)}  wrong ${wrong}/${opaque} @tol ${c.tol} (0 wrong from tol ${need})`,
    );
    assert.equal(result.frames.length, 8, `${c.name}: 8 frames`);
    assert.equal(rep.blockSource, 'measured');
    assert.ok(Math.abs(rep.block[0] / (BLOCK * sx) - 1) < 0.01, `${c.name}: block x ${rep.block[0]} vs ${BLOCK * sx}`);
    assert.ok(Math.abs(rep.block[1] / (BLOCK * sy) - 1) < 0.01, `${c.name}: block y ${rep.block[1]} vs ${BLOCK * sy}`);
    assert.ok(wrong <= c.maxWrong, `${c.name}: ${wrong} wrong pixels of ${opaque} (allowed ${c.maxWrong})`);
    assert.equal(countKeyTintedPixels(result.sheet), 0, `${c.name}: no magenta left`);
    // one ground line, every frame
    for (const f of rep.frames) assert.equal(f.box.y + f.box.height - 1, rep.groundY, `${c.name}: frame ${f.index} on the ground line`);
  }
  console.log('\n' + lines.join('\n') + '\n');
});

test('v0.13.0 wash: block size is measured, not derived from the picture size; a caller may still give it', () => {
  const big = degrade(CARD, { scale: [0.95, 0.95] });
  const m = measureBlockGrid(big, CARD_W, CARD_H);
  assert.ok(Math.abs(m.block[0] - 9.5) < 0.05 && Math.abs(m.block[1] - 9.5) < 0.05, `measured ${m.block}`);
  assert.ok(m.coherence[0] > 0.5 && m.coherence[1] > 0.5);

  const given = washPixelSheet(big, CARD_W, CARD_H, { block: 9.5, layout: [2, 4] });
  assert.equal(given.report.blockSource, 'given');
  assert.equal(score(given, 8).wrong, 0);

  const byCount = washPixelSheet(CARD.rgba, CARD_W, CARD_H, { grid: [CARD_W / BLOCK, CARD_H / BLOCK] });
  assert.equal(byCount.report.blockSource, 'given');
  assert.equal(score(byCount, 0).wrong, 0);

  // tiny blocks
  for (const b of [2, 3, 4]) {
    const card = renderPoseCard(TRUTH, { layout: [2, 4], size: [130 * b, 80 * b], block: b });
    const r = washPixelSheet(card.rgba, card.width, card.height);
    assert.equal(r.report.blockSource, 'measured');
    assert.ok(Math.abs(r.report.block[0] - b) < 0.01 && Math.abs(r.report.block[1] - b) < 0.01, `block ${b}: ${r.report.block}`);
    assert.equal(score(r, 0).wrong, 0, `block ${b}`);
  }

  // no key: the whole picture is one frame, one pixel per block, backdrop kept
  const whole = washPixelSheet(CARD.rgba, CARD_W, CARD_H, { key: 'none' });
  assert.equal(whole.frames.length, 1);
  assert.deepEqual(whole.cell, [CARD_W / BLOCK, CARD_H / BLOCK]);
  assert.equal(whole.report.key, null);
  assert.deepEqual([...whole.frames[0]!.rgba.subarray(0, 4)], [255, 0, 255, 255]);

  // an already transparent backdrop works as the key
  const clear = new Uint8ClampedArray(CARD.rgba);
  for (let i = 0; i < clear.length; i += 4) {
    if (clear[i] === 255 && clear[i + 1] === 0 && clear[i + 2] === 255) clear.set([0, 0, 0, 0], i);
  }
  const alpha = washPixelSheet(clear, CARD_W, CARD_H);
  assert.equal(alpha.report.key, null);
  assert.equal(alpha.frames.length, 8);
  assert.equal(score(alpha, 0).wrong, 0);

  // a picture that is already 1:1 true pixels passes through unchanged
  const small = renderPoseCard(TRUTH, { layout: [2, 4], size: [200, 100], block: 1 });
  const unit = washPixelSheet(small.rgba, small.width, small.height);
  assert.equal(unit.report.blockSource, 'unit');
  assert.equal(score(unit, 0).wrong, 0);
});

test('v0.13.0 wash: key fringe, enclosed spill and specks are removed and counted', () => {
  const dirty = new Uint8ClampedArray(CARD.rgba);
  const paint = (bx: number, by: number, r: number, g: number, b: number): void => {
    for (let y = by * BLOCK; y < (by + 1) * BLOCK; y++) {
      for (let x = bx * BLOCK; x < (bx + 1) * BLOCK; x++) dirty.set([r, g, b, 255], (y * CARD_W + x) * 4);
    }
  };
  // find frame 0 in block coordinates
  const clean = washPixelSheet(CARD.rgba, CARD_W, CARD_H);
  const f0 = clean.report.frames[0]!;
  const bx0 = Math.round(f0.sourceBox.x / BLOCK);
  const by0 = Math.round(f0.sourceBox.y / BLOCK);
  const bw = Math.round(f0.sourceBox.width / BLOCK);
  const bh = Math.round(f0.sourceBox.height / BLOCK);
  paint(bx0 + (bw >> 1), by0 + (bh >> 1), 150, 0, 150); // dark magenta spill enclosed in the body
  paint(bx0 + bw + 2, by0 + bh - 1, 40, 200, 60); // a green speck two blocks right of the feet
  paint(bx0 - 1, by0 + bh, 130, 10, 120); // a dark magenta speck by the feet (what the reference script left behind)
  const washed = washPixelSheet(dirty, CARD_W, CARD_H);
  assert.equal(washed.report.spillPixelsRecoloured, 1);
  assert.equal(washed.report.fringePixelsRemoved, 1);
  assert.equal(washed.report.speckPixelsRemoved, 1);
  assert.equal(washed.report.keyTintedPixelsLeft, 0);
  assert.equal(countKeyTintedPixels(washed.sheet), 0);
  assert.ok(score(washed, 0).wrong <= 1, 'only the recoloured spill pixel may differ');
  assert.equal(washed.report.keyHex, '#ff00ff');

  const kept = washPixelSheet(dirty, CARD_W, CARD_H, { despill: false, speckSize: 0 });
  // without despill the sealed spill stays a transparent hole, and the green speck stays
  assert.equal(kept.report.spillPixelsRecoloured, 0);
  assert.equal(kept.report.speckPixelsRemoved, 0);
  assert.equal(kept.report.frames[0]!.opaquePixels, washed.report.frames[0]!.opaquePixels);
  assert.equal(countKeyTintedPixels(kept.sheet), 0);
});

test('v0.13.0 wash: frames come out row by row, on one ground line, centred on the body; row mode keeps vertical motion', () => {
  // lift frame 2 by 3 blocks and give frame 5 a long "arm" to the right.
  // renderPoseCard stands every frame on the row's ground line, so build the lifted card by hand
  const card = renderPoseCard(TRUTH, { layout: [2, 4], size: [CARD_W, CARD_H], block: BLOCK });
  const base = washPixelSheet(card.rgba, CARD_W, CARD_H);
  const f2 = base.report.frames[2]!;
  const lifted = new Uint8ClampedArray(card.rgba);
  const lift = 3 * BLOCK;
  for (let y = f2.sourceBox.y - lift - BLOCK; y < f2.sourceBox.y + f2.sourceBox.height + BLOCK; y++) {
    for (let x = f2.sourceBox.x - BLOCK; x < f2.sourceBox.x + f2.sourceBox.width + BLOCK; x++) {
      const src = y + lift < CARD_H ? (((y + lift) * CARD_W + x) * 4) : -1;
      const inBox = y + lift < f2.sourceBox.y + f2.sourceBox.height + BLOCK;
      const px = src >= 0 && inBox ? card.rgba.subarray(src, src + 4) : [255, 0, 255, 255];
      lifted.set(px, (y * CARD_W + x) * 4);
    }
  }
  // arm: 8 blocks to the right of frame 5 at mid height
  const f5 = base.report.frames[5]!;
  const ay = f5.sourceBox.y + Math.round(f5.sourceBox.height / 2 / BLOCK) * BLOCK;
  for (let y = ay; y < ay + 2 * BLOCK; y++) {
    for (let x = f5.sourceBox.x + f5.sourceBox.width; x < f5.sourceBox.x + f5.sourceBox.width + 8 * BLOCK; x++) {
      lifted.set([47, 69, 98, 255], (y * CARD_W + x) * 4);
    }
  }

  const flat = washPixelSheet(lifted, CARD_W, CARD_H);
  assert.deepEqual(flat.report.frames.map((f) => [f.row, f.column]), [[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [1, 1], [1, 2], [1, 3]]);
  for (const f of flat.report.frames) {
    assert.equal(f.box.y + f.box.height - 1, flat.report.groundY);
    assert.equal(f.lift, 0);
  }
  // body centre stays on the anchor column although frame 5's box grew 8 px to the right
  const b5 = flat.report.frames[5]!;
  const plain5 = base.report.frames[5]!;
  assert.equal(b5.box.width, plain5.box.width + 8);
  assert.equal(b5.box.x - flat.report.anchorX, plain5.box.x - base.report.anchorX, 'left edge of the body did not move');
  const boxed = washPixelSheet(lifted, CARD_W, CARD_H, { anchorX: 'box' });
  assert.notEqual(boxed.report.frames[5]!.box.x - boxed.report.anchorX, plain5.box.x - base.report.anchorX);

  const rows = washPixelSheet(lifted, CARD_W, CARD_H, { ground: 'row' });
  assert.deepEqual(rows.report.frames.map((f) => f.lift), [0, 0, 3, 0, 0, 0, 0, 0]);
  assert.equal(rows.report.frames[2]!.box.y + rows.report.frames[2]!.box.height - 1, rows.report.groundY - 3);

  // caller-given cell and layout, packed two rows of four
  const fixed = washPixelSheet(lifted, CARD_W, CARD_H, { cell: 64, layout: [2, 4], sheetColumns: 4 });
  assert.deepEqual(fixed.cell, [64, 64]);
  assert.equal(fixed.sheet.width, 256);
  assert.equal(fixed.sheet.height, 128);
  assert.equal(fixed.report.frames.reduce((n, f) => n + f.clippedPixels, 0), 0);
  const tiny = washPixelSheet(lifted, CARD_W, CARD_H, { cell: 16 });
  assert.ok(tiny.report.warnings.some((s) => s.includes('fell outside')));
});

test('v0.13.0 wash: preview, APNG and the craft wash CLI command', async () => {
  assert.equal(CRAFT_CLI_VERSION, '0.13.0');
  const result = washPixelSheet(CARD.rgba, CARD_W, CARD_H);
  const pv = renderWashPreview(result.sheet, { scale: 4, background: '#5c8a4e' });
  assert.equal(pv.width, result.sheet.width * 4);
  assert.deepEqual([...pv.rgba.subarray(0, 4)], [0x5c, 0x8a, 0x4e, 255]);

  const apng = encodeApngRgba(result.frames, { delayMs: 120 });
  const text = Array.from(apng.subarray(0, 80), (b) => String.fromCharCode(b)).join('');
  assert.ok(text.includes('IHDR') && text.includes('acTL') && text.includes('fcTL'));
  // the first frame doubles as a plain PNG for viewers without APNG support
  const still = await decodePngRgbaAsync25D(apng);
  assert.equal(still.width, result.cell[0]);
  assert.deepEqual([...still.rgba], [...result.frames[0]!.rgba]);

  const h = createInMemoryCraftCliIo({ 'in/card.png': encodePngRgba(CARD_W, CARD_H, CARD.rgba) });
  const code = await runCraftCli(['wash', 'in/card.png', '--layout', '2x4', '--out-dir', 'out/wash', '--json'], h.io);
  assert.equal(code, 0, h.stderrLines.join(''));
  const summary = JSON.parse(h.stdoutLines.join(''));
  assert.equal(summary.ok, true);
  assert.equal(summary.frames, 8);
  assert.ok(Math.abs(summary.report.block[0] - BLOCK) < 0.05);
  for (const name of ['strip.png', 'preview.png', 'anim.png', 'report.json']) {
    assert.ok((h.files.get(`out/wash/${name}`)?.byteLength ?? 0) > 100, name);
  }
  const strip = await decodePngRgbaAsync25D(h.files.get('out/wash/strip.png')!);
  assert.equal(strip.width, summary.report.cell[0] * 8);
  assert.deepEqual([...strip.rgba], [...result.sheet.rgba]);

  const bad = createInMemoryCraftCliIo();
  assert.equal(await runCraftCli(['wash', '--out-dir', 'x'], bad.io), 1);
});

test('v0.13.0 wash: CC0 mannequin pose library matches its catalog; a pose card made from it washes back exactly', async () => {
  const root = path.resolve(import.meta.dirname, '..', 'assets', 'mannequins');
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'catalog.json'), 'utf8'));
  assert.equal(catalog.license, 'CC0-1.0');
  let sheets = 0;
  for (const body of Object.values(catalog.bodies) as Array<{ cell: number; sheets: Record<string, Record<string, string>> }>) {
    for (const [view, clips] of Object.entries(body.sheets)) {
      for (const file of Object.values(clips)) {
        const img = await decodePngRgbaAsync25D(new Uint8Array(fs.readFileSync(path.join(root, file))));
        assert.equal(img.width, body.cell * catalog.framesPerClip, file);
        assert.equal(img.height, body.cell * catalog.perspectives[view].directions.length, file);
        sheets++;
      }
    }
  }
  assert.equal(sheets, 24);
  assert.equal(catalog.actions.list.length, 14);
  for (const action of catalog.actions.list as Array<{ sheet: string; directions: number }>) {
    const img = await decodePngRgbaAsync25D(new Uint8Array(fs.readFileSync(path.join(root, action.sheet))));
    assert.equal(img.width, catalog.actions.cell * catalog.actions.frames, action.sheet);
    assert.equal(img.height, catalog.actions.cell * action.directions, action.sheet);
  }
  // the folder stays out of the npm package
  const pkg = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '..', 'package.json'), 'utf8'));
  assert.ok(!pkg.files.some((f: string) => f.startsWith('assets')));

  // SE walk (row 1 of the 64 px iso sheet) -> 2x4 pose card -> wash -> the same 8 frames
  const sheet = await decodePngRgbaAsync25D(new Uint8Array(fs.readFileSync(path.join(root, 'studio_64/iso8/walk.png'))));
  const walkSE = sliceSheetFrames(sheet.rgba, sheet.width, sheet.height, 64).slice(8, 16);
  const card = renderPoseCard(walkSE, { layout: [2, 4] });
  assert.deepEqual([card.width, card.height], [2160, 1620]);
  const washed = washPixelSheet(card.rgba, card.width, card.height, { speckSize: 0 });
  assert.equal(washed.frames.length, 8);
  assert.equal(washed.report.blockSource, 'measured');
  assert.ok(Number.isInteger(Math.round(washed.report.block[0] * 1000) / 1000), `whole block ${washed.report.block[0]}`);
  washed.frames.forEach((got, i) => {
    const want = walkSE[i]!;
    const f = washed.report.frames[i]!;
    let wantOpaque = 0;
    let x0 = 64;
    let y0 = 64;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        if (want.rgba[(y * 64 + x) * 4 + 3]! < 128) continue;
        wantOpaque++;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
      }
    }
    assert.equal(f.opaquePixels, wantOpaque, `frame ${i} opaque count`);
    let bad = 0;
    for (let y = 0; y < f.box.height; y++) {
      for (let x = 0; x < f.box.width; x++) {
        const g = ((f.box.y + y) * got.width + f.box.x + x) * 4;
        const t = ((y0 + y) * 64 + x0 + x) * 4;
        const ga = got.rgba[g + 3]! >= 128;
        if (ga !== want.rgba[t + 3]! >= 128) bad++;
        else if (ga && (got.rgba[g] !== want.rgba[t] || got.rgba[g + 1] !== want.rgba[t + 1] || got.rgba[g + 2] !== want.rgba[t + 2])) bad++;
      }
    }
    assert.equal(bad, 0, `frame ${i}`);
  });
});
