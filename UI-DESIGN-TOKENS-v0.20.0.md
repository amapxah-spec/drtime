# DrTime v0.20.0 — Soft Clinical Dashboard UI

## Design intent
A calm, approachable medical booking interface inspired by the supplied soft-blue neumorphic reference. The design uses light raised surfaces and subtle inset controls, but preserves readable text contrast and strong primary actions so the page remains easy to understand.

## Tokens

| Token | Value | Use |
|---|---|---|
| Canvas | `#EDF2FA` | Page background |
| Panel | `#F4F7FD` | Raised card surfaces |
| Panel inset | `#EAF0F9` | Recessed control surfaces |
| Ink | `#294466` | Main text |
| Muted | `#657D9F` | Supporting text |
| Medical blue | `#37ADD8` | Primary actions and key states |
| Deep blue | `#267BB8` | Hover and emphasis |
| Clinical teal | `#167F88` | Medical accents |
| Availability green | `#169B78` | Available and confirmed states |
| Border | `#D9E3F0` | Dividers and boundaries |

### Elevation
- Raised: `8px 8px 18px rgba(190,203,222,.68), -8px -8px 18px rgba(255,255,255,.94)`
- Compact raised: `5px 5px 12px rgba(190,203,222,.58), -5px -5px 12px rgba(255,255,255,.92)`
- Inset: `inset 4px 4px 8px rgba(190,203,222,.48), inset -4px -4px 8px rgba(255,255,255,.9)`

## Component architecture

- `App`: public shell, data loading, light/dark preference, active mobile tab.
- `PublicHeader`: brand, navigation, booking lookup, theme toggle and staff entry.
- `HeroSearch`: clinic, doctor and service search suggestions.
- `HeroSchedulePreview`: decorative CSS schedule visual; its values are illustrative, not live availability.
- `ClinicDirectory`: category filters, result count, clinic cards and empty/loading states.
- `ClinicModal`: clinic details, doctors, doctor-linked services and independent services.
- `BookingModal`: calendar, actual available slots, booking summary, patient contact and OTP steps.
- `AppointmentPass`: booking reference, QR, calendar export and map link.
- `BookingLookupModal`: booking lookup and visit history.
- `MobileBottomNavigation`: Home, Clinics, My Visits and Staff entry points.
- `AdminPortal`: existing staff and administrator experience, kept separate from the public redesign.

## Responsive behavior
- Desktop: two-column hero, three-column clinic cards and split booking workspace.
- Tablet: balanced two-column clinic cards and compact hero panel.
- Mobile: single-column content, horizontally scrollable category chips, full-width clinic cards, larger inputs and floating bottom navigation with safe-area padding.
- Reduced motion: dashboard and floating card animations are disabled by `prefers-reduced-motion`.

## Implementation constraints
- No additional runtime dependencies.
- CSS and existing Lucide icons provide the illustrative dashboard; no WebGL canvas is required.
- Existing public API routes, booking data contracts, D1 schema, SMS/OTP and staff/admin flows are preserved.
- This release is a UI-only source update; it does not deploy to Cloudflare or apply a database migration.
