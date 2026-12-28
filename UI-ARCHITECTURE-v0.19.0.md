# DrTime v0.19.0 — Next-Gen Clinical Minimalism UI

## Component architecture

The public patient experience remains a React 19 + TypeScript + Vite application. Existing API routes, OTP verification, clinic profile data, Turnstile, the staff console and D1 booking contracts are retained.

```text
App
├── PublicHeader
│   ├── BrandLogo
│   ├── PrimaryNavigation
│   ├── BookingLookupShortcut
│   ├── ThemeToggle
│   └── StaffEntry
├── PatientHome
│   ├── HeroSearch
│   │   └── ClinicSuggestions
│   ├── MedicalVisual (CSS 3D / pointer tilt / reduced-motion fallback)
│   ├── TrustMetrics
│   ├── SpecialtyFilters
│   └── ClinicBentoGrid
├── BookingFlow
│   ├── BookingProgress
│   ├── AvailabilityCalendar
│   ├── AvailableTimeSlots
│   ├── LiveBookingSummary
│   ├── PatientContactForm + Turnstile
│   ├── OTPVerification
│   └── AppointmentPass + QR + ICS + Map
├── BookingLookupModal
├── ClinicProfileModal
├── PartnershipModal
├── AdminPortal (existing)
└── MobileBottomNavigation
```

## Design tokens

| Token | Default | Purpose |
|---|---|---|
| `--dt-bg-v2` | `#F8FAFC` | Application canvas |
| `--dt-surface-v2` | `#FFFFFF` | Elevated surfaces |
| `--dt-surface-soft-v2` | `#F1F5F9` | Subtle panels |
| `--dt-ink-v2` | `#0F172A` | Primary text |
| `--dt-muted-v2` | `#64748B` | Secondary text |
| `--dt-line-v2` | `#E2E8F0` | Borders and dividers |
| `--dt-teal-v2` | `#0F766E` | Primary medical action |
| `--dt-blue-v2` | `#2563EB` | Secondary accent |
| `--dt-green-v2` | `#059669` | Availability / success |
| `--dt-shadow-v2` | soft slate shadow | Elevated cards |

The public layout inherits the existing super-admin color customizations through the existing `--dt-*` variables. Light/dark choice is stored locally as `drtime-ui-theme`.

## Responsive behavior

- Desktop: sticky translucent header, two-column hero, three-column bento directory, and split booking workspace with a sticky live summary.
- Tablet: two-column directory and compressed hero visual.
- Mobile: one-column hero, horizontally scrollable specialty chips, two-column clinic cards, bottom-sheet booking dialog, 44px+ interaction targets, and fixed four-item bottom navigation with a single active state.
- Safe-area insets are used for the booking sheet and bottom navigation.

## Motion and performance

- Hero medical visual uses lightweight CSS 3D transforms and pointer-based tilt; no WebGL runtime or large 3D package is downloaded.
- Ambient floating and card transitions are disabled by `prefers-reduced-motion: reduce`.
- Mobile uses a smaller CSS visual with no pointer tracking requirement; the static layered visual is the fallback.
- Clinic list uses reserved skeleton card dimensions to minimize layout shift.

## Booking and patient privacy

1. User selects an existing clinic service and (where applicable) doctor from the existing clinic profile.
2. The booking dialog fetches the real month availability from `/api/public/month-slots`; no fabricated slots are displayed.
3. The patient enters name and phone, solves Turnstile where configured, and requests the existing SMS OTP.
4. Existing `/api/public/otp/verify` creates the booking. The appointment pass encodes only a short booking reference (`DT:<8-character-ref>`) in its locally generated QR; it does not include a patient's name or phone. QR scanning is a reference display and does not introduce a new check-in authorization endpoint.
5. The calendar action creates a local `.ics` file and the map action opens the clinic's configured Google Maps URL or a clinic/address search.

## Dependencies

No extra runtime dependency was added for 3D or motion. Lucide React remains the icon system. Framer Motion / Three.js were intentionally not added to avoid unnecessary bundle cost for a clinic booking PWA; the implemented interaction uses CSS and React state.
