# AI Usage

## Tools used

- **OpenCode / DeepSeek V4.1 Flash** — scaffolding, implementation, tests, and documentation
  under human direction.
- No other AI tools were used for TASK #0.

## Human direction

- The human supplied the full TASK #0 specification, including the exact file list,
  ReasonCode strings, hard rules R1–R10, mandatory tests, and acceptance criteria.
- The human required offline-only fixtures, no network calls in unit tests, version guards,
  and small granular commits.

## Per-file notes

| File | AI contribution |
| --- | --- |
| `specs/TASK-00.md` | Transcribed from the human-provided task text verbatim. |
| `specs/DECISIONS.md` | Human/AI joint design log; AI drafted entries from implementation choices. |
| `src/config.ts` | AI wrote constants and version guard from the task's address table. |
| `src/types.ts` | AI translated the spec's data model and ReasonCode list into zod schemas. |
| `src/core/*` | AI implemented mandate, policy, calldata, verifier, ledger, and trace modules. |
| `scripts/readiness.ts` | AI implemented the network smoke checks. |
| `tests/*` | AI wrote deterministic fixtures and the required test matrix. |
| `AI_USAGE.md` | AI drafted from the session record. |

## TASK #1 — ENSv2 identity layer

### Tools used

- **OpenCode / DeepSeek V4.1 Flash** — ABI/constant discovery, pure encoder modules,
  unit tests, deployment/isolation scripts, on-chain execution, and documentation.
- Human direction supplied the authoritative `specs/TASK-01.md`, the Stage A approval,
  the G1–G4 gates, and the instruction to stop rather than blind-retry on unexpected
  reverts.

### Per-file notes

| File | AI contribution |
| --- | --- |
| `src/ens/addresses.ts` | AI transcribed the canonical Sepolia addresses and source URLs from the pinned docs. |
| `src/ens/dns.ts` | AI implemented `dnsEncode`, `namehash`, `labelhash`, and `ethLabel` from the pinned ABI/spec behavior. |
| `src/ens/erc7930.ts` | AI implemented the ERC-7930 codec to reproduce the documented mainnet/Sepolia vectors byte-exactly. |
| `src/ens/keys.ts` | AI implemented ENSIP-25/26/28/31 key builders with validation. |
| `src/ens/consent.ts` | AI implemented ENSIP-28 EIP-712 Consent signing/recovery. |
| `tests/erc7930.test.ts`, `dns.test.ts`, `keys.test.ts`, `consent.test.ts` | AI wrote the offline test matrix; no network calls. |
| `contracts/AgentRegistry.sol` | AI implemented the minimal registry from the spec, compiled with `solc` `evmVersion: "paris"`. |
| `scripts/ens-common.ts` | AI wrote clients, ABIs, state/evidence persistence, record builders, and read-back helpers. |
| `scripts/ens-deploy.ts` | AI wrote resumable Stage B/C/D stages (deploy, fund, commit, register, Phase A/B, evidence) with pre-broadcast simulations and G4 assertions. |
| `scripts/ens-verify.ts` | AI wrote the end-to-end acceptance verifier using viem and the Universal Resolver. |
| `deployments/11155111.json`, `data/ens-evidence.json` | AI generated from live chain receipts. |
| `specs/DECISIONS.md` | AI appended the Stage B/C/D execution record, G1/G2 values, and G4 results. |
