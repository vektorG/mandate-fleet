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
