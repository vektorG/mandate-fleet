# MandateFleet

Pre-sign guardrails for policy-bound agents on Uniswap Universal Router 2.1.2.
The owner signs a mandate; an agent may execute only within it. The verifier is
fail-closed and never signs or broadcasts by itself.

## What runs where

- **Runtime decoder:** the browser and backend share one pure-viem implementation
  (`src/uniswap/commands.ts`, `src/core/calldata.ts`). The UI imports the same
  `src/browser.ts` barrel as the backend; there is no browser-only decode fork.
- **Reference decoder:** `@uniswap/universal-router-sdk` V2_1_2 is a Node-only oracle.
  `tests/decoder-parity.node.test.ts` compares it field-for-field with the runtime
  decoder in CI (24 mandatory corpus cases + 240 deterministic generated payloads).
  The SDK and the parity test are never imported by `ui/` and never enter `ui/dist`.
- **No keys in the browser:** no private key, API key, signing call, or broadcast path
  is bundled. The console is read-only.

The browser verdict is therefore produced by the same code as the backend and tests,
and CI proves that code still matches the canonical Uniswap SDK decoder. The reference
SDK does **not** execute in the browser.

## Sepolia RPC resilience

Live ENS and pool reads use a fallback pool
(`publicnode` → `drpc` → `1rpc`) with retries and backoff. If every provider fails,
the UI shows an explicit `RECORDED — live RPC unavailable` badge and renders the
recorded snapshot; recorded data is never silently presented as LIVE.

## Commands

```bash
npm test                 # 161 tests, including the Node-only decoder parity gate
npx tsc --noEmit         # backend typecheck
npm --prefix ui run typecheck
npm run build:ui         # Vite build + post-build security scan
npm run export:ui        # regenerate ui/src/data/captured.json from evidence
```

## Evidence

Every displayed hash and value traces through generated provenance to
`data/ens-evidence.json` or `data/uniswap-evidence.json`. The raw `/v1/swap`
payload with an empty `minHopPriceX36` array was blocked, never broadcast, and is
documented in `FEEDBACK.md`; only the hardened payload was executed on Sepolia.

Design decisions and the full parity corpus are recorded in `specs/DECISIONS.md`.
The console lives in `ui/`.
