# DrTime v0.19.1 — TypeScript unused declaration fix

## User-reported issue
`npm run typecheck` failed with TS6133 in `src/App.tsx`:
- `setUserFontScale` was declared but never read.
- `PlusMark` was declared but never used.

## Fix
- Changed the font-scale state destructuring to `[userFontScale]`; the persisted font scale remains active and continues to drive the existing typography CSS variables and localStorage persistence effect.
- Removed the unused `PlusMark` helper.
- Incremented package version to `0.19.1` and the service-worker cache key to `drtime-shell-v0.19.1` to ensure clients fetch the patched shell.

## Validation
- Source inspection confirms `userFontScale` remains used in typography sizing and persistence.
- `setUserFontScale` and `PlusMark` no longer appear in `src/App.tsx`.
- Full `npm run typecheck` and `npm run build` must be run in the user's Windows environment after `npm install`, since this packaging environment may not have the same dependency installation scripts or native binaries.
