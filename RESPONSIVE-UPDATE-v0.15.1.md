# DrTime v0.15.1 — Responsive UI update

## Included
- Reworked clinic detail modal into a viewport-bounded, content-scrolling dialog.
- Added an adaptive clinic cover image using an actual responsive `<img>` with `object-fit: cover`; the source image ratio is preserved.
- Improved doctor/service cards, wrapping and touch targets at phone widths.
- Added fluid typography, gutters, grid breakpoints and responsive image/form rules to the public site.
- Added responsive admin navigation that becomes a horizontal, scrollable navigation strip on smaller screens.
- Added admin dashboard, stats, form and table layouts for tablet and mobile. Wide data tables retain their own horizontal scroll rather than forcing the whole page to scroll.
- Kept the existing API, Worker, D1, Queue, secrets, booking, SMS, OTP and Turnstile code/configuration unchanged.

## Validation
- TypeScript/TSX transpile syntax parse: passed.
- CSS parser check for `src/styles.css` and `src/admin.css`: passed.
- Full `npm run typecheck` / `npm run build`: not completed in this environment because dependency installation timed out; run these on the project computer before deployment.

## Local validation commands
```powershell
npm.cmd install
npm.cmd run typecheck
npm.cmd run build
npx.cmd wrangler deploy --dry-run
```

Do not apply D1 migrations for this UI-only release.
