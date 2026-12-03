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

## 2026-12-03 — TASK #1 STEP 0 discovery (no on-chain writes)

All items below were retrieved on **2026-12-03**. Nothing in this section is guessed;
typed ABIs come from the pinned deployment artifacts, cross-checked against the docs and
read-only Sepolia `eth_call`/`eth_getCode`. No transaction was sent.

### Sources

- ENSv2 docs: <https://docs.ens.domains/ensv2/permissioned-resolver>,
  <https://docs.ens.domains/ensv2/eth-registrar>, <https://docs.ens.domains/ensv2/verifiable-factory>,
  <https://docs.ens.domains/learn/deployments>
- Pinned deployment artifacts (commit `07e55a056f5b6a9c90119f501bdd05714e67dddd`):
  <https://github.com/ensdomains/contracts-v2/tree/07e55a056f5b6a9c90119f501bdd05714e67dddd/contracts/deployments/sepolia>
- Solidity source (same commit): `contracts/src/registrar/ETHRegistrar.sol`,
  `contracts/src/resolver/PermissionedResolver.sol`,
  `contracts/src/resolver/libraries/PermissionedResolverLib.sol`,
  `contracts/src/registry/libraries/RegistryRolesLib.sol`
- ENSIPs (all currently **DRAFT**): <https://docs.ens.domains/ensip/25>,
  <https://docs.ens.domains/ensip/26>, <https://docs.ens.domains/ensip/28>,
  <https://docs.ens.domains/ensip/31>
- ERC-7930: <https://eips.ethereum.org/EIPS/eip-7930>

### Canonical Sepolia addresses (all confirmed to have bytecode)

| Contract | Address |
| --- | --- |
| ETHRegistrar | `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3` |
| ETHRegistry (PermissionedRegistry) | `0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4` |
| UniversalResolverV2 (proxy) | `0x24e1d8e068620b647ca097f961a61055f4f42d72` |
| PermissionedResolver implementation | `0x115eb53f0c60696633855f90b138178fb40b2b2c` |
| MockUSDC (6 decimals) | `0x240b0316df57887dbbe58b586508b19e633a14aa` |
| VerifiableFactory | `0xda70306c98e97ece36f997a21368e53298572991` |
| StandardRentPriceOracle | `0x8196665d4ca7488b6474a9ec8e7d2719fb42263a` |

`ETH_REGISTRY` was also read back from the registrar; `rentPriceOracle` matched
`StandardRentPriceOracle`.

### ETHRegistrar ABI (pinned artifact + source)

```
commit(bytes32)
commitmentAt(bytes32) view returns (uint64)
isAvailable(string) view returns (bool)
makeCommitment(string,address,bytes32,address,address,uint64,bytes32) pure returns (bytes32)
register(string,address,bytes32,address,address,uint64,address,bytes32) returns (uint256)
getRegisterPrice(string,uint64,address) view returns (uint256,uint256)
renew(tuple,address)
ETH_REGISTRY() view returns (address)
rentPriceOracle() view returns (address)
GRACE_PERIOD() view returns (uint64)
MIN_COMMITMENT_AGE() view returns (uint64)
MAX_COMMITMENT_AGE() view returns (uint64)
MIN_REGISTER_DURATION() view returns (uint64)
```

Live Sepolia reads (2026-12-03): `MIN_COMMITMENT_AGE = 60`, `MAX_COMMITMENT_AGE = 86400`,
`MIN_REGISTER_DURATION = 2419200`, `GRACE_PERIOD = 2419200` seconds.
`makeCommitment(label, owner, secret, subregistry, resolver, duration, referrer)` and
`register(label, owner, secret, subregistry, resolver, duration, paymentToken, referrer)`;
duration is `uint64` **seconds**, so TASK #1 uses `31536000` (1 year). `commit` must land
at least 60 s before `register`; the commitment expires after 86 400 s.

Payment is ERC-20 via the `paymentToken` argument. `getRegisterPrice("mfleet-alpha",
31536000, MockUSDC)` and `...("mfleet-beta", ...)` both returned `base = 8000021`,
`premium = 0` base units (USDC has 6 decimals). The oracle reports
`isPaymentToken(MockUSDC) = true` and ratio `1 / 1000000`. The deploy script must
`approve` the registrar for at least `base + premium` before `register`.

### PermissionedResolver setters, roles, and calldata

Setters take the **DNS-encoded name bytes** as their first argument (not a namehash):

```
setAddress(bytes name, uint256 coinType, bytes value)
setText(bytes name, string key, string value)
setData(bytes name, string key, bytes value)
setABI(bytes name, uint256 contentType, bytes data)
setContenthash(bytes name, bytes hash)
setInterface(bytes name, bytes4 interfaceId, address implementer)
setName(bytes name, string name)
multicall(bytes[] data) returns (bytes[])
multicallWithNodeCheck(bytes32 node, bytes[] data) returns (bytes[])
grantSetterRoles(bytes setter, address account) returns (bool)
grantRootRoles(uint256 roleBitmap, address account) returns (bool)
revokeRootRoles(uint256 roleBitmap, address account) returns (bool)
revokeRoles(uint256 resource, uint256 roleBitmap, address account) returns (bool)
decodeSetter(bytes setter) pure returns (bytes arg, uint256 resource, uint256 roleBitmap)
getRecordId(bytes32 node) view returns (uint256)
```

`setAddress` with `coinType = 60` sets the ETH address. `setText` sets both plain text
records and the ENSIP record keys (`agent-context`, `accounts[...]`, etc.).

Role bitmaps (from `PermissionedResolverLib.sol`; admin variants are the same bit shifted
left by 128):

```
ROLE_SET_ADDRESS     = 1 << 0
ROLE_SET_TEXT        = 1 << 4
ROLE_SET_CONTENTHASH = 1 << 8
ROLE_SET_ABI         = 1 << 12
ROLE_SET_INTERFACE   = 1 << 16
ROLE_SET_NAME        = 1 << 20
ROLE_SET_DATA        = 1 << 24
ROLE_LINK            = 1 << 28
ROLE_CAN_NAME        = 1 << 120
ROLE_UPGRADE         = 1 << 124
```

`grantSetterRoles(setter, account)` derives the resource from the setter calldata via
`decodeSetter`; e.g. `setText(name, "agent-context", ...)` is authorized by
`ROLE_SET_TEXT` on `keccak256(bytes("agent-context"))` (or on the root resource).
`grantRootRoles` applies a bitmap at the root, which is what the isolation proof's Phase A
uses. The relevant registry role for `setResolver` is `ROLE_SET_RESOLVER = 1 << 24`.

### Registry, factory, resolver

```
ETHRegistry.register(string,address,address,address,uint256,uint64) returns (uint256)
ETHRegistry.setResolver(uint256 anyId, address)             // ROLE_SET_RESOLVER
ETHRegistry.getResolver(string) view returns (address)
ETHRegistry.setSubregistry(uint256 anyId, address)
VerifiableFactory.deployProxy(address,uint256,bytes) returns (address)
UniversalResolverV2.resolve(bytes,bytes) view returns (bytes,address)
UniversalResolverV2.findResolver(bytes) view returns (address,bytes32,uint256)
UniversalResolverV2.reverse(bytes,uint256) view returns (string,address,address)
```

### Record-key formats (verbatim from the ENSIPs)

- **ENSIP-25** `agent-registration[<registry>][<agentId>]`; `<registry>` is a full
  ERC-7930 Interoperable Address with a 20-byte EVM address. Example from the ENSIP:
  `agent-registration[0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432][167]`.
- **ENSIP-26** `agent-context`, `agent-endpoint[<protocol>]` with documented protocols
  `mcp`, `a2a`, `web`.
- **ENSIP-28** `accounts[<chain-id>]` (decimal chain id) and
  `accounts[<chain-id>][<account>]` (account is `0x` + lowercase hex). The listing value is
  `abi.encode(address ...)`; each account proof value is
  `abi.encode(uint256 expiresAt, bytes signature)`. `expiresAt` must be non-zero, in the
  future at verification, and at most two years ahead.
- **ENSIP-28 consent** EIP-712 domain
  `{ name: "ENS Name Owned Accounts", version: "1", chainId: <record chain> }` (no
  `verifyingContract`), struct
  `Consent(bytes32 node,uint256 accountChainId,address account,uint256 expiresAt)` where
  `node = namehash(name)`. Type hash
  `0x8dff32c14409d396587044aa7663b77f60b1d374ec13710f3f0acdc3a810a94d`; Sepolia domain
  separator `0x0e8de794261382cbb6e04b05bebc36d7e32e3461ee7f992d81fb7236a1419cd6`.
  Both are asserted in `tests/consent.test.ts`.
- **ENSIP-31** `payment-preference`; value is Version-1 ERC-7930 entries **directly
  concatenated with no separators**, order is preference order. Native assets use a
  zero-length address (Chain Identifier).

### ERC-7930 binary format

`version(2 bytes) | chainType(2 bytes) | chainReferenceLength(1) | chainReference |
addressLength(1) | address`. Version 1, EVM chain type `0x0000`, chain reference is the
minimal big-endian CAIP-350 chain id (Sepolia `0xaa36a7`, mainnet `0x01`). Required
vectors are byte-exact in `tests/erc7930.test.ts`:

```
USDC mainnet   0x00010000010114a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48
Native mainnet 0x00010000010100
Sepolia USDC   0x0001000003aa36a7141c7d4b196cb0c7b01d743fbc6116a902379c7238
Sepolia WETH   0x0001000003aa36a714fff9976782d46cc05630d1f6ebab18b2324d6b14
```

### Implementation decisions for the pure modules

- `src/ens/dns.ts` uses viem's `normalize`, `namehash`, `labelhash`, and `packetToBytes`.
  Resolver setters use DNS bytes; only ENSIP-28 consent uses `namehash`.
- `src/ens/erc7930.ts` encodes/decodes single and concatenated entries; decoding rejects
  truncated input, trailing bytes, non-EVM chain types, wrong EVM address lengths, and an
  empty chain-reference+address pair.
- `src/ens/keys.ts` validates that an ENSIP-25 registry is a full address (not a chain
  identifier) and normalises chain ids to base-10 without leading zeros.
- `src/ens/consent.ts` builds/signs/recovers the ENSIP-28 message; signing is done with the
  consenting account's key, not the name owner's.
- `src/ens/addresses.ts` pins every address above and `ONE_YEAR_SECONDS = 31536000n`.
- All new tests are offline; network access stays in scripts only.

## 2026-12-03 — TASK #1 PATCH #1b STAGE A pre-flight (read-only, zero transactions)

Nothing in this stage broadcast a transaction. All results are from ABI JSON, pinned
source, `eth_call`, `eth_getCode`, and `eth_getBalance` on Sepolia.

### A1 — exact parameter names (from pinned ABI JSON)

Source: `contracts/deployments/sepolia/{ETHRegistrar,VerifiableFactory}.json` at commit
`07e55a056f5b6a9c90119f501bdd05714e67dddd` (retrieved 2026-12-03).

```
makeCommitment(label, owner, secret, subregistry, resolver, duration, referrer)
  [0] label       string
  [1] owner       address
  [2] secret      bytes32
  [3] subregistry address (IRegistry)
  [4] resolver    address
  [5] duration    uint64  (seconds)
  [6] referrer    bytes32

register(label, owner, secret, subregistry, resolver, duration, paymentToken, referrer)
  [0] label        string
  [1] owner        address
  [2] secret       bytes32
  [3] subregistry  address (IRegistry)
  [4] resolver     address
  [5] duration     uint64  (seconds)
  [6] paymentToken address (IERC20)   <-- ERC-20 payment token
  [7] referrer     bytes32

getRegisterPrice(label, duration, paymentToken)
  [0] label        string
  [1] duration     uint64
  [2] paymentToken address (IERC20)

deployProxy(implementation, salt, data)
  [0] implementation address
  [1] salt           uint256   <-- CREATE2 user salt, NOT msg.value
  [2] data           bytes     <-- initializer calldata
```

- **`register` takes the LABEL, not the full name.** For `mfleet-alpha.eth` the
  argument is `"mfleet-alpha"`; the contract appends `.eth` implicitly. The same is true
  of `makeCommitment` and `getRegisterPrice`.
- **`paymentToken` is input index 6 of `register`** and input index 2 of
  `getRegisterPrice`.
- **`deployProxy`'s `uint256` is `salt`.** The factory computes
  `keccak256(abi.encode(msg.sender, salt))` as the outer CREATE2 salt, so the same user
  salt from different callers cannot collide. It is not a payable value.

### A2 — factory fee / token / approval

Source: `ensdomains/verifiable-factory` at commit
`c1090aec465ab30d494c96bd7d2a147b4f0b0173` (the submodule pin inside contracts-v2),
`src/VerifiableFactory.sol`, retrieved 2026-12-03.

- **No fee.** `deployProxy` is `nonpayable`, contains no `msg.value`, no fee constant, no
  price-oracle call, and no ERC-20 transfer. Its ABI exposes only `deployProxy`,
  `predictProxyAddress`, `proxyLogic`, and `verifyContract`.
- **No token and no `approve`.** The factory does not quote `StandardRentPriceOracle`
  (`0x8196…263a`); that oracle belongs to `ETHRegistrar`, not the factory.
- Read-only Sepolia reads: `proxyLogic() = 0xC41576B4B809B99CF0fF2e5B41b4F147cd9b6BDd`;
  `predictProxyAddress(OWNER, 0) = 0xC2BC597F11770e3b6ceD4680bebeF56bB413BFEc`.
- **Stage B/C implication:** only `MockUSDC.approve(ETHRegistrar, amount)` is needed.
  No second approval for the factory.

### A3 — `getRegisterPrice` quote reproduced

Exact call used (read-only):

```
getRegisterPrice(
  label        = "mfleet-alpha",
  duration     = 31536000,
  paymentToken = 0x240b0316df57887dbbe58b586508b19e633a14aa (MockUSDC)
)
=> base    = 8000021
   premium = 0
   total   = 8000021   (6-decimal USDC base units)
```

This matches the earlier quote. `mfleet-beta` produced the same base/premium in the
STEP 0 read.

### A4 — setter calldata + `decodeSetter` assertion

Built with the documented empty DNS name (`0x00`):

```
setText(name = 0x00, key = "agent-endpoint[web]", value = "")
decodeSetter(setTextCalldata) on PermissionedResolverImpl 0x115e…2b2c
=> arg        = 0x6167656e742d656e64706f696e745b7765625d  ("agent-endpoint[web]")
   resource   = 6654793338975874073312747529972591099847889057846901160559539720112987304856
   roleBitmap = 16  (ROLE_SET_TEXT = 1<<4)
```

The resource equals `keccak256(bytes("agent-endpoint[web]"))` exactly. All three
assertions passed: `arg == "agent-endpoint[web]"`, resource matches the keccak, and
`roleBitmap == 1<<4`. `grantSetterRoles` can therefore be given this setter calldata
directly.

### A5 — agent funding (read-only balances)

| Role | Address | Balance |
| --- | --- | --- |
| OWNER | `0xeB33465E53b824770Ccb428750edfB405776636B` | 0.3293861998784676 ETH |
| AGENT_A | `0x55e6b3638fF4191dC5824120103Ebe90aA2388f6` | 0.05 ETH |
| AGENT_B | `0x27F1E5619AA4b7AA6106Be1eA7d131cB918fA32f` | 0.02 ETH |

AGENT_B exists, is an EOA (no bytecode), and holds exactly `0.02 ETH`, which satisfies
`>= 0.02 ETH`. **A5 passes.** Stage A is clear to proceed to Stage B after review.

## 2026-12-03 — TASK #1 G1/G2 pre-execution gates

### G1 — `subregistry` and `referrer`

Verified from the official ENSv2 registration script at
<https://github.com/ensdomains/contracts-v2/blob/07e55a056f5b6a9c90119f501bdd05714e67dddd/contracts/script/testNames/registrar.ts>
(retrieved 2026-12-03), which calls:

```
makeCommitment(label, owner, secret, zeroAddress, resolver, duration, zeroReferrer)
register(label, owner, secret, zeroAddress, resolver, duration, paymentToken, zeroReferrer)
```

- `subregistry = 0x0000000000000000000000000000000000000000`. We are not issuing
  subnames, so the name has no subregistry. Passing `ETHRegistry` is not required; the
  official script uses the zero address.
- `referrer = 0x0000…0000` (32 zero bytes). No referral is being paid.

Both values are fixed for every `makeCommitment`/`register` call in TASK #1.

### G2 — resolver before commit

The Phase A shared resolver will be deployed first and its address passed into
`makeCommitment` and `register`. If `eth_call` simulation of `register` with that
non-zero resolver reverts, the fallback is `resolver = 0x0` followed by an ETHRegistry
`setResolver` repoint after registration. The commitment stores the resolver address,
so the fallback path would require a fresh commitment/commit (the existing commitment
is bound to the original resolver and cannot be reused).
