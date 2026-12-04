# MandateFleet console

Read-only React + Vite console for the MandateFleet verifier.

## What runs where

- `src/browser.ts` exports only pure modules. The UI imports this barrel, so the
  browser verdict is produced by the same code as the backend and tests.
- `scripts/export-ui-data.ts` generates `src/data/captured.json` from
  `data/ens-evidence.json` and `data/uniswap-evidence.json`. Every generated
  value carries `{ sourceFile, txHash?, capturedAt }`.
- `src/lib/ens.ts` performs live, read-only Sepolia reads through
  `ethereum-sepolia-rpc.publicnode.com`. No wallet client is created.
- No private key, API key, signing call, or broadcast path is bundled.

## Commands

```bash
npm run export:ui      # regenerate provenance data from evidence
npm run typecheck:ui   # root tsc + UI tsc
npm run build:ui       # Vite build + post-build secret/Node-builtin scan
npm run preview -w ui  # local preview at /mandate-fleet/
```

## Tests

- `ui/tests/parity.test.ts` drives the UI entry point and the backend entry
  point over the happy payload and all nine attacks, requiring identical codes.
- `ui/tests/provenance.test.ts` proves every captured hash/value exists in a
  committed evidence file and that components embed no chain data.

## Deployment

`.github/workflows/pages.yml` builds, typechecks, tests, scans, and publishes
`ui/dist` to GitHub Pages at `/<repo>/`. Enable Pages with "GitHub Actions" as
the source and push to `master`.
