# DrTime v0.15.0 — Brand identity and full UI refresh

## Brand assets
- Replaced the public web logo with the supplied DrTime+ wordmark, removing the checkerboard background and exporting a transparent PNG.
- Regenerated favicon and PWA icon assets from the supplied logo's calendar/clock emblem.
- Updated PWA manifest colors and bumped the service-worker cache key to `drtime-shell-v0.15.0` to prevent stale interface assets from persisting.

## Visual system
- Standardized the main interface around the DrTime logo's navy, blue and cyan spectrum.
- Migrated legacy green/teal UI colors in the public and management stylesheets to the new blue/cyan palette. Semantic status colors remain separately configurable.
- Added Glassmorphism header, modal and floating navigation surfaces, Neumorphism cards and controls, hover/entry motion, and reduced-motion accessibility behavior.
- Extended responsive refinements for phone, tablet and desktop layouts.

## User preferences
- Added a persistent light/dark mode switch using local browser storage.
- Added persistent font-size controls (90%–120%) with 5% steps.

## Administrator branding controls
- Added 17 editable HEX/color-picker tokens: primary, secondary, accent, page background, card surface, alternate surface, body text, muted text, borders, hero gradient start/end, header, footer, success, warning, danger and information.
- Added live palette preview and a one-click reset to the DrTime logo palette.
- Public and administrator interfaces consume the same saved theme token set.

## Backend and deployment scope
- Stores the theme token object in the existing `app_settings` `site_branding` record. No D1 schema change or new migration is required.
- Existing booking, OTP, Turnstile verification, SMS queue, D1 bindings and worker resource names are intentionally unchanged.
- This package has not been deployed to production.

## Validation notes
- TypeScript/TSX syntax transpilation passed for all source files.
- CSS parsing passed for both `src/styles.css` and `src/admin.css`.
- Logo/PWA image assets were checked for dimensions and RGBA transparency.
- Full project `npm run typecheck` and `npm run build` could not be executed in the preparation environment because dependency installation timed out. Run those commands locally before production deployment.
