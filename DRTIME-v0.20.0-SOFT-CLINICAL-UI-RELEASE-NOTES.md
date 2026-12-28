# DrTime v0.20.0 — Soft Clinical Dashboard UI refresh

## Visual direction
- Replaced the public hero's abstract medical globe with a lightweight, CSS dashboard preview inspired by the supplied soft-blue reference.
- Added raised/inset soft surfaces, ambient pale-blue backgrounds, clearer navy typography and brighter medical-blue actions.
- Refined the sticky header, search suggestions, clinic directory cards, specialty filters, summary strip, steps, security section and footer.
- Kept all customer-facing content in Mongolian and retained the existing clinic, doctor, service and booking API flows.
- Restyled the booking calendar, available time slots, booking summary, OTP and confirmation pass to share the same design language.
- Updated the mobile layout: larger touch targets, single-column clinic cards, clearer search controls and a soft floating bottom navigation.
- Added a matching dark palette and reduced-motion behavior. The hero preview is decorative sample data and is labelled accordingly.

## Technical changes
- No new runtime dependencies. The illustration uses CSS and existing Lucide icons instead of a heavy WebGL canvas.
- Retained React 19, TypeScript, Vite, existing Worker APIs, D1 schema and booking logic.
- Updated package version and service-worker cache key to 0.20.0.

## Validation
- Source syntax checks and a production build should be run with installed project dependencies before deployment.
- No production Worker deployment or D1 migration was performed as part of this UI-only refresh.
