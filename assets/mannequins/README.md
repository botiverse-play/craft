# Mannequin pose library (CC0)

Grey pose mannequins to hand to an image model as a pose reference ("draw my character in exactly these poses"),
then wash the answer back into true pixels with `@holtjs/craft/wash`.

- 4 body sizes: `chibi_32`, `cozy_48`, `studio_64`, `heroic_128` (cell size in pixels)
- 2 views: `iso8` (8 directions: S SE E NE N NW W SW) and `topdown4` (S E N W)
- 3 clips each: `idle.png`, `walk.png`, `run.png` (one row per direction, 8 frames per row)
- `actions/`: 14 everyday actions (sleep, nap, chat, argue, cheer, toast, eat, snack, surprised, sigh, bow, wave,
  stretch, clap) at 64 px, 4 frames per row
- `catalog.json`: the list above as data (cell sizes, foot line, directions, file paths)

38 PNG files, about 0.4 MB in total.

## Source and licence

Copied unchanged from <https://github.com/cayden970207/nb3-pixel-character-craft> (`mannequins/`, commit `8cacaba`).
That repository dedicates its art to the public domain under **CC0 1.0 Universal**
(<https://creativecommons.org/publicdomain/zero/1.0/>); its code is MIT and is **not** included here.
`catalog.json` was rewritten for this folder from the upstream catalog files.

Not copied: the upstream ready-made 2560x1440 / 2160x1620 pose cards (about 4.4 MB). `renderPoseCard()` builds the
same kind of card from any row of these sheets in one call.

## Not in the npm package

This folder is in the git repository only (`package.json` `files` leaves it out), so installing `@holtjs/craft`
stays small. Read the files from a checkout, or fetch one by URL:
`https://raw.githubusercontent.com/botiverse-play/craft/main/assets/mannequins/studio_64/iso8/walk.png`

## Use

```js
import fs from 'node:fs';
import { decodePngRgbaAsync25D } from '@holtjs/craft/portrait25d';
import { encodePngRgba } from '@holtjs/craft/pixel';
import { sliceSheetFrames, renderPoseCard } from '@holtjs/craft/wash';

const sheet = await decodePngRgbaAsync25D(fs.readFileSync('assets/mannequins/studio_64/iso8/walk.png'));
const frames = sliceSheetFrames(sheet.rgba, sheet.width, sheet.height, 64);
const walkSE = frames.slice(1 * 8, 2 * 8);                       // row 1 = SE, 8 frames
const card = renderPoseCard(walkSE, { layout: [2, 4] });          // 2160x1620, magenta backdrop
fs.writeFileSync('pose-card.png', encodePngRgba(card.width, card.height, card.rgba));
```
