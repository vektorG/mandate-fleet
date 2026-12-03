import {
  decodeErrorResult,
  encodeFunctionData,
  getAddress,
  keccak256,
  stringToHex,
  type Address,
  type Hex,
} from "viem";
import { labelhash } from "viem/ens";
import {
  AGENT_CARD_URL,
  ARTIFACT_PATH,
  COMMITMENTS_PATH,
  DEPLOYMENTS_PATH,
  EVIDENCE_PATH,
  ENS_CHAIN_ID,
  ETH_REGISTRAR,
  ETH_REGISTRY,
  MOCK_USDC,
  ONE_YEAR,
  PERMISSIONED_RESOLVER_IMPL,
  PHASE_A_VALUE,
  PHASE_B_VALUE,
  ROLES_ALL,
  ROLE_SET_TEXT,
  STATE_PATH,
  UNIVERSAL_RESOLVER_V2,
  VERIFIABLE_FACTORY,
  ZERO_ADDRESS,
  ZERO_REFERRER,
  agentAAccount,
  agentBAccount,
  agentRegistryAbi,
  buildRecordCalls,
  buildRecords,
  chainTimestamp,
  compileAgentRegistry,
  dnsName,
  factoryAbi,
  loadJson,
  loadState,
  makeSetterCalldata,
  nodeOf,
  ownerAccount,
  publicClient,
  registrarAbi,
  registryAbi,
  resolverAbi,
  resolverRead,
  roleCheck,
  saveJson,
  saveState,
  sendTx,
  signForName,
  txRecord,
  usdcAbi,
  waitForTimestamp,
  type Commitment,
  type EnsState,
  type Records,
  type TxRecord,
} from "./ens-common.js";

function randomSalt(): bigint {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return value;
}

function randomSecret(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `0x${Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")}` as Hex;
}

function labelOf(name: string): string {
  return name.endsWith(".eth") ? name.slice(0, -4) : name;
}

const NAMES = {
  alpha: "mfleet-alpha.eth",
  beta: "mfleet-beta.eth",
} as const;

function requireState<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`missing state: ${label}`);
  return value;
}

function revertDataFrom(error: unknown): Hex {
  const seen = new Set<unknown>();
  let cursor: unknown = error;
  while (cursor && typeof cursor === "object" && !seen.has(cursor)) {
    seen.add(cursor);
    const record = cursor as Record<string, unknown>;
    const data = record["data"];
    if (typeof data === "string" && data.startsWith("0x")) return data as Hex;
    cursor = record["cause"];
  }
  throw new Error("could not extract revert data");
}

async function deployResolver(state: EnsState, label: string): Promise<{
  address: Address;
  tx: TxRecord;
}> {
  const salt = randomSalt();
  const predicted = await publicClient.readContract({
    address: VERIFIABLE_FACTORY,
    abi: factoryAbi,
    functionName: "predictProxyAddress",
    args: [ownerAccount.address, salt],
  });
  const initData = encodeFunctionData({
    abi: resolverAbi,
    functionName: "initialize",
    args: [[{ account: ownerAccount.address, roleBitmap: ROLES_ALL }], []],
  });
  const sent = await sendTx({
    account: ownerAccount,
    address: VERIFIABLE_FACTORY,
    abi: factoryAbi,
    functionName: "deployProxy",
    args: [PERMISSIONED_RESOLVER_IMPL, salt, initData],
  });
  const code = await publicClient.getCode({ address: predicted });
  if (!code || code === "0x") {
    throw new Error(`${label}: predicted proxy has no code at ${predicted}`);
  }
  const roles = await roleCheck(predicted, ownerAccount.address);
  console.log(`${label} resolver`, predicted);
  console.log(`${label} G4 roles`, {
    ROLE_SET_ADDRESS: roles.address,
    ROLE_SET_TEXT: roles.text,
    ROLE_SET_DATA: roles.data,
    ownerRoot: roles.rootBitmap.toString(16),
    factoryRoot: roles.factoryBitmap.toString(16),
  });
  if (!roles.address || !roles.text || !roles.data) {
    throw new Error(`${label}: OWNER missing required root roles`);
  }
  if (roles.factoryBitmap !== 0n) {
    throw new Error(`${label}: factory unexpectedly holds root roles`);
  }
  state.transactions[`deploy:${label}`] = txRecord(sent.receipt);
  return { address: predicted, tx: txRecord(sent.receipt) };
}

async function verifyRecordSet(
  resolver: Address,
  name: string,
  records: Records,
): Promise<void> {
  const addr = await resolverRead(resolver, name, "addr", "");
  if (getAddress(`0x${addr.slice(-40)}`) !== getAddress(records.addressValue)) {
    throw new Error(`${name}: address read-back mismatch`);
  }
  for (const text of records.texts) {
    const value = await resolverRead(resolver, name, "text", text.key);
    if (value !== text.value) {
      throw new Error(`${name}: text ${text.key} read-back mismatch`);
    }
  }
  for (const data of records.datas) {
    const value = await resolverRead(resolver, name, "data", data.key);
    if (value.toLowerCase() !== data.value.toLowerCase()) {
      throw new Error(`${name}: data ${data.key} read-back mismatch`);
    }
  }
}

async function stageAgentRegistry(): Promise<void> {
  const state = loadState();
  if (state.agentRegistry) {
    throw new Error(`AgentRegistry already deployed at ${state.agentRegistry}`);
  }
  const { abi, bytecode } = compileAgentRegistry();
  saveJson(ARTIFACT_PATH, { abi, bytecode });
  const { deployContract } = await import("./ens-common.js");
  const result = await deployContract({
    account: ownerAccount,
    abi,
    bytecode,
  });
  const registry = result.address;
  state.agentRegistry = registry;
  state.transactions["deploy:AgentRegistry"] = txRecord(result.receipt);
  console.log("AgentRegistry deployed", registry);

  const ids: { alpha: string; beta: string } = { alpha: "", beta: "" };
  for (const [key, agent] of [
    ["alpha", agentAAccount],
    ["beta", agentBAccount],
  ] as const) {
    const before = await publicClient.readContract({
      address: registry,
      abi: agentRegistryAbi,
      functionName: "nextAgentId",
    });
    const sent = await sendTx({
      account: ownerAccount,
      address: registry,
      abi: agentRegistryAbi,
      functionName: "registerAgent",
      args: [agent.address, AGENT_CARD_URL],
    });
    const [owner, card, agentOf] = await Promise.all([
      publicClient.readContract({
        address: registry,
        abi: agentRegistryAbi,
        functionName: "ownerOf",
        args: [before],
      }),
      publicClient.readContract({
        address: registry,
        abi: agentRegistryAbi,
        functionName: "agentCard",
        args: [before],
      }),
      publicClient.readContract({
        address: registry,
        abi: agentRegistryAbi,
        functionName: "agentOf",
        args: [before],
      }),
    ]);
    if (getAddress(owner) !== getAddress(ownerAccount.address)) {
      throw new Error(`${key}: agent owner mismatch`);
    }
    if (card !== AGENT_CARD_URL) throw new Error(`${key}: card URI mismatch`);
    if (getAddress(agentOf) !== getAddress(agent.address)) {
      throw new Error(`${key}: agent address mismatch`);
    }
    ids[key] = before.toString();
    state.transactions[`registerAgent:${key}`] = txRecord(sent.receipt);
    console.log(`AgentRegistry ${key}`, { agentId: ids[key], agent: agent.address });
  }
  state.agentIds = ids;
  saveState(state);
  saveJson(DEPLOYMENTS_PATH, {
    chainId: ENS_CHAIN_ID,
    agentRegistry: registry,
    agentIds: ids,
    agents: { alpha: agentAAccount.address, beta: agentBAccount.address },
    owner: ownerAccount.address,
    transactions: state.transactions,
  });
}

async function stageFund(): Promise<void> {
  const state = loadState();
  const prices = await Promise.all(
    [NAMES.alpha, NAMES.beta].map(async (name) => {
      const [base, premium] = await publicClient.readContract({
        address: ETH_REGISTRAR,
        abi: registrarAbi,
        functionName: "getRegisterPrice",
        args: [labelOf(name), ONE_YEAR, MOCK_USDC],
      });
      return base + premium;
    }),
  );
  const total = prices.reduce((a, b) => a + b, 0n);
  const mint = await sendTx({
    account: ownerAccount,
    address: MOCK_USDC,
    abi: usdcAbi,
    functionName: "mint",
    args: [ownerAccount.address, 100_000_000n],
  });
  state.transactions["mint:MockUSDC"] = txRecord(mint.receipt);
  const approve = await sendTx({
    account: ownerAccount,
    address: MOCK_USDC,
    abi: usdcAbi,
    functionName: "approve",
    args: [ETH_REGISTRAR, total],
  });
  state.transactions["approve:ETHRegistrar"] = txRecord(approve.receipt);
  saveState(state);
  console.log("funded/approved", {
    prices: prices.map((p) => p.toString()),
    total: total.toString(),
  });
}

async function stageSharedResolver(): Promise<void> {
  const state = loadState();
  if (state.sharedResolver) {
    throw new Error(`shared resolver already deployed at ${state.sharedResolver}`);
  }
  const deployed = await deployResolver(state, "shared");
  state.sharedResolver = deployed.address;
  saveState(state);
}

async function stageCommit(): Promise<void> {
  const state = loadState();
  const shared = requireState(state.sharedResolver, "sharedResolver");
  const commitments: Commitment[] = [];
  for (const name of [NAMES.alpha, NAMES.beta]) {
    const label = labelOf(name);
    const secret = randomSecret();
    const commitment = await publicClient.readContract({
      address: ETH_REGISTRAR,
      abi: registrarAbi,
      functionName: "makeCommitment",
      args: [
        label,
        ownerAccount.address,
        secret,
        ZERO_ADDRESS,
        shared,
        ONE_YEAR,
        ZERO_REFERRER,
      ],
    });
    commitments.push({
      label,
      owner: ownerAccount.address,
      secret,
      subregistry: ZERO_ADDRESS,
      resolver: shared,
      duration: ONE_YEAR.toString(),
      paymentToken: MOCK_USDC,
      referrer: ZERO_REFERRER,
      commitment,
    });
  }
  saveJson(COMMITMENTS_PATH, commitments);
  state.commits = {};
  for (const item of commitments) {
    const sent = await sendTx({
      account: ownerAccount,
      address: ETH_REGISTRAR,
      abi: registrarAbi,
      functionName: "commit",
      args: [item.commitment],
    });
    const timestamp = await chainTimestamp();
    state.commits[item.label] = {
      commitment: item.commitment,
      timestamp: timestamp.toString(),
      tx: txRecord(sent.receipt),
    };
    console.log("committed", item.label, item.commitment, sent.hash);
  }
  saveState(state);
}

async function ensureAllowance(amount: bigint): Promise<void> {
  const allowance = await publicClient.readContract({
    address: MOCK_USDC,
    abi: usdcAbi,
    functionName: "allowance",
    args: [ownerAccount.address, ETH_REGISTRAR],
  });
  if (allowance >= amount) return;
  const state = loadState();
  const sent = await sendTx({
    account: ownerAccount,
    address: MOCK_USDC,
    abi: usdcAbi,
    functionName: "approve",
    args: [ETH_REGISTRAR, amount],
  });
  state.transactions[`approve:${Date.now().toString()}`] = txRecord(sent.receipt);
  saveState(state);
}

async function stageRegister(): Promise<void> {
  const state = loadState();
  const commitments = loadJson<Commitment[]>(COMMITMENTS_PATH, []);
  if (commitments.length !== 2) throw new Error("expected two commitments");
  state.registrations = state.registrations ?? {};
  for (const item of commitments) {
    const info = requireState(state.commits?.[item.label], `commit:${item.label}`);
    await waitForTimestamp(BigInt(info.timestamp) + 62n);
    const [base, premium] = await publicClient.readContract({
      address: ETH_REGISTRAR,
      abi: registrarAbi,
      functionName: "getRegisterPrice",
      args: [item.label, BigInt(item.duration), item.paymentToken],
    });
    const price = base + premium;
    await ensureAllowance(price);
    console.log("register simulation", {
      label: item.label,
      price: price.toString(),
      resolver: item.resolver,
    });
    try {
      await publicClient.simulateContract({
        account: ownerAccount,
        address: ETH_REGISTRAR,
        abi: registrarAbi,
        functionName: "register",
        args: [
          item.label,
          item.owner,
          item.secret,
          item.subregistry,
          item.resolver,
          BigInt(item.duration),
          item.paymentToken,
          item.referrer,
        ],
      });
    } catch (error) {
      console.error("register eth_call REVERTED — not broadcasting");
      throw error;
    }
    const sent = await sendTx({
      account: ownerAccount,
      address: ETH_REGISTRAR,
      abi: registrarAbi,
      functionName: "register",
      args: [
        item.label,
        item.owner,
        item.secret,
        item.subregistry,
        item.resolver,
        BigInt(item.duration),
        item.paymentToken,
        item.referrer,
      ],
    });
    const labelHash = BigInt(labelhash(item.label));
    const [owner, resolver] = await Promise.all([
      publicClient.readContract({
        address: ETH_REGISTRY,
        abi: registryAbi,
        functionName: "getOwner",
        args: [labelHash],
      }),
      publicClient.readContract({
        address: ETH_REGISTRY,
        abi: registryAbi,
        functionName: "getResolver",
        args: [item.label],
      }),
    ]);
    if (getAddress(owner) !== getAddress(ownerAccount.address)) {
      throw new Error(`${item.label}: ownership read-back mismatch`);
    }
    if (getAddress(resolver) !== getAddress(item.resolver)) {
      throw new Error(`${item.label}: resolver read-back mismatch`);
    }
    state.registrations[item.label] = txRecord(sent.receipt);
    state.transactions[`register:${item.label}`] = txRecord(sent.receipt);
    console.log("registered", item.label, sent.hash);
  }
  saveState(state);
}

async function recordsFor(
  name: string,
  agentKey: "alpha" | "beta",
): Promise<Records> {
  const state = loadState();
  const registry = requireState(state.agentRegistry, "agentRegistry");
  const agentId = requireState(state.agentIds?.[agentKey], `agentId:${agentKey}`);
  const agent = agentKey === "alpha" ? agentAAccount : agentBAccount;
  const expiresAt = (await chainTimestamp()) + 365n * 24n * 60n * 60n;
  const signature = await signForName({ name, agent, expiresAt });
  return buildRecords({
    name,
    agent: agent.address,
    agentId: BigInt(agentId),
    agentRegistry: registry,
    expiresAt,
    signature,
  });
}

async function writeAllRecords(
  resolver: Address,
  name: string,
  records: Records,
): Promise<TxRecord> {
  const calls = await buildRecordCalls(name, records);
  const sent = await sendTx({
    account: ownerAccount,
    address: resolver,
    abi: resolverAbi,
    functionName: "multicall",
    args: [calls],
  });
  await verifyRecordSet(resolver, name, records);
  return txRecord(sent.receipt);
}

function keyOfWeb(): string {
  return "agent-endpoint[web]";
}

async function stagePhaseA(): Promise<void> {
  const state = loadState();
  const shared = requireState(state.sharedResolver, "sharedResolver");
  const alphaRecords = await recordsFor(NAMES.alpha, "alpha");
  const betaRecords = await recordsFor(NAMES.beta, "beta");
  state.transactions["phaseA:records:alpha"] = await writeAllRecords(
    shared,
    NAMES.alpha,
    alphaRecords,
  );
  state.transactions["phaseA:records:beta"] = await writeAllRecords(
    shared,
    NAMES.beta,
    betaRecords,
  );

  const setter = await makeSetterCalldata(keyOfWeb(), "");
  const decoded = await publicClient.readContract({
    address: shared,
    abi: resolverAbi,
    functionName: "decodeSetter",
    args: [setter],
  });
  const decodedText = new TextDecoder().decode(
    Uint8Array.from(Buffer.from(decoded[0].slice(2), "hex")),
  );
  if (decodedText !== keyOfWeb()) {
    throw new Error(`decodeSetter mismatch: ${decodedText}`);
  }
  console.log("decodeSetter", {
    arg: decodedText,
    resource: decoded[1].toString(),
    roleBitmap: decoded[2].toString(),
  });

  const grant = await sendTx({
    account: ownerAccount,
    address: shared,
    abi: resolverAbi,
    functionName: "grantSetterRoles",
    args: [setter, agentAAccount.address],
  });
  const resource = BigInt(keccak256(stringToHex(keyOfWeb())));
  const [hasRole, hasRoot] = await Promise.all([
    publicClient.readContract({
      address: shared,
      abi: resolverAbi,
      functionName: "hasRoles",
      args: [resource, ROLE_SET_TEXT, agentAAccount.address],
    }),
    publicClient.readContract({
      address: shared,
      abi: resolverAbi,
      functionName: "hasRootRoles",
      args: [ROLE_SET_TEXT, agentAAccount.address],
    }),
  ]);
  if (!hasRole || hasRoot) {
    throw new Error("Phase A role grant is not key-scoped as expected");
  }

  const write = await sendTx({
    account: agentAAccount,
    address: shared,
    abi: resolverAbi,
    functionName: "setText",
    args: [dnsName(NAMES.beta), keyOfWeb(), PHASE_A_VALUE],
  });
  const betaValue = await resolverRead(shared, NAMES.beta, "text", keyOfWeb());
  if (betaValue !== PHASE_A_VALUE) {
    throw new Error("Phase A write did not land");
  }
  state.phaseA = {
    grantTx: txRecord(grant.receipt),
    writeTx: txRecord(write.receipt),
    value: PHASE_A_VALUE,
  };
  state.transactions["phaseA:grant"] = txRecord(grant.receipt);
  state.transactions["phaseA:write:beta"] = txRecord(write.receipt);
  saveState(state);
  console.log("Phase A success tx", write.hash);
}

async function stagePhaseB(): Promise<void> {
  const state = loadState();
  if (state.resolverA || state.resolverB) {
    throw new Error("per-name resolvers already deployed");
  }
  const a = await deployResolver(state, "resolverA");
  const b = await deployResolver(state, "resolverB");
  state.resolverA = a.address;
  state.resolverB = b.address;
  saveState(state);

  // D0: simulate repointing before any broadcast.
  await publicClient.simulateContract({
    account: ownerAccount,
    address: ETH_REGISTRY,
    abi: registryAbi,
    functionName: "setResolver",
    args: [BigInt(labelhash(labelOf(NAMES.alpha))), a.address],
  });
  await publicClient.simulateContract({
    account: ownerAccount,
    address: ETH_REGISTRY,
    abi: registryAbi,
    functionName: "setResolver",
    args: [BigInt(labelhash(labelOf(NAMES.beta))), b.address],
  });
  console.log("D0 setResolver simulations passed");

  const repointA = await sendTx({
    account: ownerAccount,
    address: ETH_REGISTRY,
    abi: registryAbi,
    functionName: "setResolver",
    args: [BigInt(labelhash(labelOf(NAMES.alpha))), a.address],
  });
  const repointB = await sendTx({
    account: ownerAccount,
    address: ETH_REGISTRY,
    abi: registryAbi,
    functionName: "setResolver",
    args: [BigInt(labelhash(labelOf(NAMES.beta))), b.address],
  });
  for (const [label, expected] of [
    [labelOf(NAMES.alpha), a.address],
    [labelOf(NAMES.beta), b.address],
  ] as const) {
    const actual = await publicClient.readContract({
      address: ETH_REGISTRY,
      abi: registryAbi,
      functionName: "getResolver",
      args: [label],
    });
    if (getAddress(actual) !== getAddress(expected)) {
      throw new Error(`${label}: repoint read-back mismatch`);
    }
  }

  const alphaRecords = await recordsFor(NAMES.alpha, "alpha");
  const betaRecords = await recordsFor(NAMES.beta, "beta");
  state.transactions["phaseB:records:alpha"] = await writeAllRecords(
    a.address,
    NAMES.alpha,
    alphaRecords,
  );
  state.transactions["phaseB:records:beta"] = await writeAllRecords(
    b.address,
    NAMES.beta,
    betaRecords,
  );

  const setter = await makeSetterCalldata(keyOfWeb(), "");
  const grant = await sendTx({
    account: ownerAccount,
    address: a.address,
    abi: resolverAbi,
    functionName: "grantSetterRoles",
    args: [setter, agentAAccount.address],
  });
  const resource = BigInt(keccak256(stringToHex(keyOfWeb())));
  const [hasA, hasB, rootA] = await Promise.all([
    publicClient.readContract({
      address: a.address,
      abi: resolverAbi,
      functionName: "hasRoles",
      args: [resource, ROLE_SET_TEXT, agentAAccount.address],
    }),
    publicClient.readContract({
      address: b.address,
      abi: resolverAbi,
      functionName: "hasRoles",
      args: [resource, ROLE_SET_TEXT, agentAAccount.address],
    }),
    publicClient.readContract({
      address: a.address,
      abi: resolverAbi,
      functionName: "hasRootRoles",
      args: [ROLE_SET_TEXT, agentAAccount.address],
    }),
  ]);
  if (!hasA || hasB || rootA) {
    throw new Error("Phase B role scoping is wrong");
  }

  const writeData = encodeFunctionData({
    abi: resolverAbi,
    functionName: "setText",
    args: [dnsName(NAMES.beta), keyOfWeb(), PHASE_B_VALUE],
  });
  let revertData: Hex;
  try {
    await publicClient.call({
      account: agentAAccount,
      to: b.address,
      data: writeData,
    });
    throw new Error("Phase B eth_call unexpectedly succeeded");
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Phase B eth_call unexpectedly succeeded"
    ) {
      throw error;
    }
    revertData = revertDataFrom(error);
  }
  const decoded = decodeErrorResult({ abi: resolverAbi, data: revertData });
  if (decoded.errorName !== "EACUnauthorizedAccountRoles") {
    throw new Error(`unexpected revert: ${decoded.errorName}`);
  }
  const revertError = `${decoded.errorName}(${decoded.args
    .map((value) => value.toString())
    .join(", ")})`;
  console.log("Phase B eth_call revert", revertError, revertData);

  const revertTx = await sendTx({
    account: agentAAccount,
    address: b.address,
    abi: resolverAbi,
    functionName: "setText",
    args: [dnsName(NAMES.beta), keyOfWeb(), PHASE_B_VALUE],
    gas: 300_000n,
    simulate: false,
  });
  if (revertTx.receipt.status !== "reverted") {
    throw new Error("Phase B broadcast unexpectedly succeeded");
  }
  const betaValue = await resolverRead(b.address, NAMES.beta, "text", keyOfWeb());
  if (betaValue !== AGENT_CARD_URL) {
    throw new Error("Phase B changed BETA's owner-written endpoint");
  }
  state.phaseB = {
    resolverATx: a.tx,
    resolverBTx: b.tx,
    repointAlpha: txRecord(repointA.receipt),
    repointBeta: txRecord(repointB.receipt),
    grantTx: txRecord(grant.receipt),
    revertTx: txRecord(revertTx.receipt),
    revertData,
    revertError,
    betaValue,
  };
  state.transactions["phaseB:repoint:alpha"] = txRecord(repointA.receipt);
  state.transactions["phaseB:repoint:beta"] = txRecord(repointB.receipt);
  state.transactions["phaseB:grant"] = txRecord(grant.receipt);
  state.transactions["phaseB:revert"] = txRecord(revertTx.receipt);
  saveState(state);
  console.log("Phase B reverted tx", revertTx.hash, revertError);
}

async function stageEvidence(): Promise<void> {
  const state = loadState();
  const commitments = loadJson<Commitment[]>(COMMITMENTS_PATH, []);
  const agentRegistry = requireState(state.agentRegistry, "agentRegistry");
  const alphaId = requireState(state.agentIds?.alpha, "agentIds.alpha");
  const betaId = requireState(state.agentIds?.beta, "agentIds.beta");
  const evidence = {
    generatedAt: new Date().toISOString(),
    chainId: ENS_CHAIN_ID,
    owner: ownerAccount.address,
    agents: {
      alpha: { address: agentAAccount.address, agentId: alphaId },
      beta: { address: agentBAccount.address, agentId: betaId },
    },
    contracts: {
      agentRegistry,
      ethRegistry: ETH_REGISTRY,
      ethRegistrar: ETH_REGISTRAR,
      universalResolverV2: UNIVERSAL_RESOLVER_V2,
      permissionedResolverImpl: PERMISSIONED_RESOLVER_IMPL,
      verifiableFactory: VERIFIABLE_FACTORY,
      mockUsdc: MOCK_USDC,
      sharedResolver: state.sharedResolver,
      resolverA: state.resolverA,
      resolverB: state.resolverB,
    },
    names: commitments.map((item) => ({
      name: `${item.label}.eth`,
      label: item.label,
      labelhash: labelhash(item.label),
      namehash: nodeOf(`${item.label}.eth`),
      owner: item.owner,
      subregistry: item.subregistry,
      referrer: item.referrer,
      duration: item.duration,
      paymentToken: item.paymentToken,
      commitment: item.commitment,
      registrationTx: state.registrations?.[item.label],
    })),
    phaseA: state.phaseA
      ? {
          description:
            "shared resolver: AGENT_A key-scoped setter role allows writing BETA",
          succeedTx: state.phaseA.writeTx,
          grantTx: state.phaseA.grantTx,
          value: state.phaseA.value,
        }
      : null,
    phaseB: state.phaseB
      ? {
          description:
            "per-name resolvers: AGENT_A has no role on BETA's resolver",
          revertTx: state.phaseB.revertTx,
          revertData: state.phaseB.revertData,
          revertError: state.phaseB.revertError,
          betaValueAfter: state.phaseB.betaValue,
          resolverA: state.resolverA,
          resolverB: state.resolverB,
        }
      : null,
    transactions: state.transactions,
  };
  saveJson(EVIDENCE_PATH, evidence);
  console.log("evidence written", EVIDENCE_PATH);
  console.log("state", STATE_PATH);
}

async function main(): Promise<void> {
  const stage = process.argv[2];
  switch (stage) {
    case "agent-registry":
      await stageAgentRegistry();
      break;
    case "fund":
      await stageFund();
      break;
    case "shared-resolver":
      await stageSharedResolver();
      break;
    case "commit":
      await stageCommit();
      break;
    case "register":
      await stageRegister();
      break;
    case "phase-a":
      await stagePhaseA();
      break;
    case "phase-b":
      await stagePhaseB();
      break;
    case "evidence":
      await stageEvidence();
      break;
    default:
      throw new Error(
        "usage: tsx scripts/ens-deploy.ts <agent-registry|fund|shared-resolver|commit|register|phase-a|phase-b|evidence>",
      );
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
