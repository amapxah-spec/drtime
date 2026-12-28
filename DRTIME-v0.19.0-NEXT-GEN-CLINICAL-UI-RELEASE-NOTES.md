# DrTime v0.19.0 — Next-Gen Clinical Minimalism UI

## Scope

This release refreshes the public patient-facing experience while retaining the existing DrTime clinic, service-based booking, OTP, Turnstile, appointment lookup, staff portal, D1 and SMS Queue contracts.

## Public UI updates

- Mongolian-first patient homepage with a glass-like sticky header, quick clinic/service search and live search suggestions.
- Off-white clinical surfaces, medical teal and deep-blue accents, ambient gradients, softer borders and responsive Bento-style clinic directory.
- Clinic logo, address, doctor count and service count are shown on directory cards.
- Specialty/category filters and clinic search support doctor and service text returned by the current public API.
- Light/dark theme toggle, persisted locally. Existing super-admin brand colors and typography remain supported.
- CSS 3D medical hero visual with pointer tilt on desktop, ambient motion and reduced-motion fallback. No large WebGL runtime is added.
- Desktop sticky navigation and a mobile fixed bottom navigation with exactly one active item.
- Responsive booking dialog with date availability, real available time slots, service/doctor/clinic summary, contact entry, Turnstile and SMS OTP confirmation.
- Confirmation pass with booking reference QR, `.ics` calendar export and clinic map link.
- Appointment lookup dashboard with next-visit countdown and existing cancellation/reschedule actions.
- PWA theme colors and service-worker cache version updated to `drtime-shell-v0.19.0`.

## Component architecture

The architecture and design tokens are documented in `UI-ARCHITECTURE-v0.19.0.md`. The existing React entrypoint is retained; the redesigned screens are composed from focused React components in `src/App.tsx`, with a standalone dependency-free QR utility in `src/qr.ts`.

## Design tokens

| Token | Default | Meaning |
|---|---|---|
| `--dt-bg-v2` | `#F8FAFC` | Main page background |
| `--dt-surface-v2` | `#FFFFFF` | Card surface |
| `--dt-surface-soft-v2` | `#F1F5F9` | Soft panel surface |
| `--dt-ink-v2` | `#0F172A` | Main text |
| `--dt-muted-v2` | `#64748B` | Secondary text |
| `--dt-line-v2` | `#E2E8F0` | Borders |
| `--dt-teal-v2` | `#0F766E` | Medical primary |
| `--dt-blue-v2` | `#2563EB` | Secondary accent |
| `--dt-green-v2` | `#059669` | Availability / success |

## Validation

- TypeScript/TSX syntax transpilation: PASS (8 source files; syntax diagnostics: 0).
- PostCSS parse: PASS (`src/styles.css`, `src/admin.css`).
- JSON parse: PASS (`package.json`, `public/manifest.webmanifest`).
- QR reference test: PASS — generated QR decoded to `DT:1234ABCD`.
- Full `npm run typecheck` and `npm run build`: NOT VERIFIED. `node_modules` is not included in the source archive and dependency installation timed out in this environment. Syntax transpilation is not a substitute for full type-checking or a production build.
- Browser/device visual regression: NOT RUN.
- Cloudflare D1 migration or Worker production deployment: NOT RUN. No production database or Worker was changed by this release packaging task.

## Deployment checklist

1. Back up the production D1 database and preserve the current `.dev.vars`, `.env.production` and Cloudflare secrets outside this archive.
2. Install dependencies with `npm install` in a network-enabled development environment.
3. Run `npm run typecheck` and `npm run build`; resolve any full-project type or bundler issues before deployment.
4. Run a desktop and real-device mobile visual/functional test, including dark mode, keyboard navigation, reduced motion, clinic search, doctor-based booking, service-only booking, Turnstile, SMS OTP, appointment lookup and QR reference display.
5. Apply any pending D1 migrations in order, then deploy the Worker only after the checks and backup are complete.

## Limitations

- The hero 3D effect is implemented with CSS transforms, not Three.js/Spline/WebGL; this keeps mobile runtime and bundle weight low.
- QR contains only a short booking reference and is not a new check-in authentication mechanism.
- The mobile secondary navigation keeps the existing staff portal entry rather than showing an unsupported customer profile screen.
