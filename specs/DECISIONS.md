# Decision Log

Append-only record of design decisions for MandateFleet. Newest entries at the bottom.

## 2026-12-03 — TASK #0 bootstrap

- **Spec first.** `specs/TASK-00.md` is committed verbatim before any source file, per the task.
- **ESM/NodeNext.** `package.json` sets `"type": "module"`; `tsconfig.json` uses
  `module`/`moduleResolution` `NodeNext` with `strict` and `noUncheckedIndexedAccess`.
- **Version guard location.** `src/config.ts` performs the viem /
  `@uniswap/universal-router-sdk` minimum-version assertions at module load (R1), so every
  core module that imports config inherits the guard. Versions are read from the installed
  packages' `package.json` via `createRequire(import.meta.url)`.
- **Amounts.** All monetary values are `bigint` base units. No floats anywhere in policy or
  calldata checks. Basis points are computed with integer bigint math.
- **Fail-closed ordering.** The verifier runs: decode -> mandate signature/expiry/agent ->
  intent policy -> quote cross-check -> calldata semantic checks. The first failure wins and
  no later step can turn a failure into a pass.
- **Ledger.** JSON file under `DATA_DIR` (default `./data`), keyed by UTC calendar day
  (`YYYY-MM-DD`), holding cumulative base-unit spend per day. Writes are atomic
  (temp file + rename). `addSpend` is only called by the caller after a successful
  execution; the verifier does not mutate the ledger.
- **Quotes.** `apiQuote` and `onchainQuote` are injected. Divergence is measured on
  `amountOut` in basis points using integer math; default tolerance 50 bps, configurable
  per verifier call.
- **No network in tests.** Fixtures are encoded offline with viem's ABI encoder; unit tests
  never construct a transport.

## 2026-12-03 — TASK #0 implementation notes

- **Resolved versions.** `viem@2.58.8`, `@uniswap/universal-router-sdk@5.17.0`,
  `@ensdomains/ensjs@5.4.0` (all above the hard minimums). The SDK's `dist/esm` build has
  extensionless relative imports that Node ESM rejects; core code loads the complete CJS
  build through `createRequire` while retaining types via `typeof import(...)`. This is a
  packaging workaround, not a version downgrade.
- **minHopPriceX36 is real, not faked.** The SDK's `RoutePlanner.addCommand(...,
  UniversalRouterVersion.V2_1_2)` encodes the 6-field V3 tuple including the per-hop
  `uint256[]` floors. Fixtures supply floors computed as
  `ceil(minAmountOut * 1e36 / amountIn)` and the round-trip test asserts the decoded value.
  The high-level `SwapRouter` quote path does not compute these floors, so the fixture
  builder passes them explicitly to the planner.
- **Missing-field classification.** With an explicit V2_1_2 parser, a legacy 5-field V3
  payload fails ABI decoding. The decoder still always calls
  `CommandParser.parseCalldata(calldata, V2_1_2)` first; on failure it performs a
  diagnostic decode of the inner legacy tuple. If that succeeds, the result is
  `SLIPPAGE_FIELD_MISSING`, not `DECODE_FAILED`. An empty `minHopPriceX36` array is also
  treated as missing (fail closed).
- **Slippage floor math.** Floors are 1e36-scaled raw `tokenOut/tokenIn` prices. For an
  exact-in swap the product over hops, multiplied by `amountIn`, implies the minimum final
  output; if that is below `mandate.minAmountOut` the verdict is
  `SLIPPAGE_FLOOR_TAMPERED`. A zero floor or a hop-count mismatch is also tampering.
- **Daily cap.** Not part of the mandate struct in TASK-00, so the verifier accepts a
  configurable `dailyCap` and defaults to 10 WETH base units for the WETH->USDC fixture.
  The ledger records `amountIn` and is only written by callers after a successful
  execution; the verifier itself never mutates it.
- **Deadlines.** Mandate expiry is `now >= mandate.deadline`; executable calldata requires
  `now < execute.deadline <= mandate.deadline`. All comparisons are bigint seconds.
- **Test fixture keys.** Deterministic Anvil-style private keys are used in tests only;
  they hold no value and are never used by readiness unless the operator supplies env keys.
