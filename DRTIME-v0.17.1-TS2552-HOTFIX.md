# DrTime v0.17.1 — TypeScript TS2552 hotfix

## Root cause
`src/AdminPortal.tsx` used `rxCatalogCount` to display the number of imported medicine catalogue records, but the state declaration discarded the value:

```tsx
const [, setRxCatalogCount] = useState(0);
```

## Fix
The state declaration now keeps both the value and setter:

```tsx
const [rxCatalogCount, setRxCatalogCount] = useState(0);
```

Also added `npm run check` as an alias for the existing `npm run typecheck` script. The `npm run check` error in the supplied console log occurred because the original package did not define that script; it was not an npm installation failure.

## Run in PowerShell 5.1

```powershell
npm install
npm run check
npm run build
npm run deploy
```

`npm run deploy` already runs `npm run build` before Wrangler deployment, so run it only after the check/build succeeds. The hotfix itself does not require a new D1 migration.
