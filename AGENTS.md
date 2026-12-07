# AGENTS.md — `botiverse-play/craft` (`@holtjs/craft`)

Authoritative engineering guide for AI coding agents working on `@holtjs/craft`.

## Non-Negotiable Invariants
1. **Zero Runtime Dependencies & Zero DOM**: `package.json` MUST NOT have `"dependencies"`, and `tsconfig.json` compiles strictly with `"lib": ["ES2022"]` (no `window`, `document`, or Node built-ins in `src/`).
2. **Strict External Consumer `.d.ts` Gate**: `pnpm run pack` runs `tsc --noEmit --strict` against emitted `.pack/dist/*.d.ts`.
3. **4× Visual Self-Inspection**: Any change to rasterization, shading ramps, presets, or tilesets MUST be rendered through `renderContactSheet()` (`node examples/pixel-fantasy-sheet.mjs --out ...`) and visually inspected before merging.

## Verification Gate
```bash
pnpm run typecheck
pnpm run test
pnpm run pack
pnpm run example:pixel
pnpm run size
```
