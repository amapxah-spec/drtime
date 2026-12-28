# DrTime v0.14.0 — Complete UI/UX Redesign

## Public experience
- Rebuilt the public landing-page visual system around the five-tone electric-blue palette.
- Reworked the header, navigation, hero hierarchy, search field, booking-lookup entry, trust indicators, clinic directory, benefit rail, steps, about panel, collaboration panel, and footer.
- Retained the existing content fields and branding configuration, including the optional hero background image with a blue contrast overlay.
- Updated the clinic directory to keep the clinic-name-only alphabetical list while improving row hierarchy, touch targets, and responsive spacing.

## Mobile experience
- Added a persistent four-item bottom navigation for Home, Clinics, My bookings, and Staff.
- Reworked the mobile hero, search controls, clinic list rows, informational sections, footer, and dialog presentation.
- Added safe-area-aware bottom spacing and reduced-motion support.

## Behavior and data preservation
- No Worker routes, API contracts, D1 schema/migrations, SMS Queue bindings, Turnstile verification, OTP flows, or booking state transitions were intentionally changed.
- The mobile navigation uses the existing UI actions and state handlers.

## Validation
- TypeScript TSX parser validation: passed for `src/App.tsx` and `src/AdminPortal.tsx`.
- CSS brace balance: passed.
- Full `npm install`, TypeScript typecheck, Vite build, and Wrangler dry-run could not be completed in the build environment because dependency installation timed out. Run the project checks on the Windows development machine before deployment.
- Restyled the staff/admin portal as well: blue-gradient sidebar, updated dashboard surface, cards, fields, controls, schedules, settings, and responsive navigation.
