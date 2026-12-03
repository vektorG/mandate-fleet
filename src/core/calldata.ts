import { createRequire } from "node:module";
import {
  decodeAbiParameters,
  decodeFunctionData,
  parseAbi,
  type Address,
  type Hex,
} from "viem";
import type {
  UniversalRouterCall,
  UniversalRouterCommand,
} from "@uniswap/universal-router-sdk";
// Side-effect import: loads the R1 version guard before any SDK decode.
import "../config.js";
import type {
  Mandate,
  ReasonCode,
  SwapIntent,
} from "../types.js";

// The SDK ships an ESM build with extensionless relative imports, which Node's
// ESM loader rejects. Its CommonJS build is complete, so load it through
// createRequire while keeping full TypeScript types.
const require = createRequire(import.meta.url);
const sdk = require("@uniswap/universal-router-sdk") as typeof import("@uniswap/universal-router-sdk");

const EXECUTE_ABI = parseAbi([
  "function execute(bytes commands, bytes[] inputs, uint256 deadline) payable",
]);

/** Legacy (UR 2.0) V3 exact-in tuple, used only to classify missing-field calldata. */
const LEGACY_V3_EXACT_IN_ABI = [
  { type: "address" },
  { type: "uint256" },
  { type: "uint256" },
  { type: "bytes" },
  { type: "bool" },
] as const;

export interface DecodedHop {
  tokenIn: Address;
  tokenOut: Address;
  fee: number;
}

export interface DecodedSwap {
  recipient: Address;
  amountIn: bigint;
  amountOutMin: bigint;
  tokenIn: Address;
  tokenOut: Address;
  path: DecodedHop[];
  /**
   * Per-hop minimum price floors (1e36 fixed point), UR 2.1.1+.
   * `undefined` or `[]` means the field was absent from the decoded result.
   */
  minHopPriceX36: bigint[] | undefined;
}

export interface DecodedCalldata {
  swaps: DecodedSwap[];
  deadline: bigint;
  commandTypes: number[];
}

export type DecodeResult =
  | { ok: true; data: DecodedCalldata }
  | { ok: false; code: ReasonCode; details: string };

export type SlippageResult =
  | { ok: true }
  | { ok: false; code: ReasonCode; details: string };

function errMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function toBigInt(value: unknown, field: string): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  if (typeof value === "string" && /^\d+$/.test(value)) {
    return BigInt(value);
  }
  if (
    value !== null &&
    typeof value === "object" &&
    typeof (value as { toString?: unknown }).toString === "function"
  ) {
    const text = String(value);
    if (/^\d+$/.test(text)) return BigInt(text);
  }
  throw new Error(`cannot convert ${field} to bigint`);
}

function paramMap(command: UniversalRouterCommand): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const param of command.params) {
    map.set(param.name, param.value);
  }
  return map;
}

function commandTypesOf(commands: Hex): number[] {
  const out: number[] = [];
  for (let i = 2; i < commands.length; i += 2) {
    out.push(Number.parseInt(commands.slice(i, i + 2), 16));
  }
  return out;
}

function extractSwap(command: UniversalRouterCommand): DecodedSwap {
  const params = paramMap(command);
  const recipient = params.get("recipient");
  if (typeof recipient !== "string") {
    throw new Error("V3_SWAP_EXACT_IN missing recipient");
  }

  const rawPath = params.get("path");
  if (!Array.isArray(rawPath) || rawPath.length === 0) {
    throw new Error("V3_SWAP_EXACT_IN missing path");
  }

  const path: DecodedHop[] = rawPath.map((hop, index) => {
    const candidate = hop as { tokenIn?: unknown; tokenOut?: unknown; fee?: unknown };
    if (
      typeof candidate.tokenIn !== "string" ||
      typeof candidate.tokenOut !== "string" ||
      typeof candidate.fee !== "number"
    ) {
      throw new Error(`V3_SWAP_EXACT_IN invalid hop ${index}`);
    }
    return {
      tokenIn: candidate.tokenIn as Address,
      tokenOut: candidate.tokenOut as Address,
      fee: candidate.fee,
    };
  });

  const firstHop = path[0]!;
  const lastHop = path[path.length - 1]!;

  const rawFloors = params.get("minHopPriceX36");
  const floors =
    rawFloors === undefined
      ? undefined
      : Array.isArray(rawFloors)
        ? rawFloors.map((floor, index) =>
            toBigInt(floor, `minHopPriceX36[${index}]`),
          )
        : (() => {
            throw new Error("minHopPriceX36 is not an array");
          })();

  return {
    recipient: recipient as Address,
    amountIn: toBigInt(params.get("amountIn"), "amountIn"),
    amountOutMin: toBigInt(params.get("amountOutMin"), "amountOutMin"),
    tokenIn: firstHop.tokenIn,
    tokenOut: lastHop.tokenOut,
    path,
    minHopPriceX36: floors,
  };
}

/**
 * Decode Universal Router calldata and extract every field needed for mandate
 * verification.
 *
 * R2: the SDK parser is ALWAYS called with an explicit V2_1_2 version. Never
 * call `parseCalldata` without it: the default is V2_0 and silently omits the
 * minHopPriceX36 array.
 */
export function decodeCalldata(calldata: Hex): DecodeResult {
  let outer: { commands: Hex; inputs: readonly Hex[]; deadline: bigint };
  try {
    const decoded = decodeFunctionData({
      abi: EXECUTE_ABI,
      data: calldata,
    });
    const [commands, inputs, deadline] = decoded.args as unknown as [
      Hex,
      readonly Hex[],
      bigint,
    ];
    outer = { commands, inputs, deadline };
  } catch (error) {
    return {
      ok: false,
      code: "DECODE_FAILED",
      details: `execute() envelope decode failed: ${errMessage(error)}`,
    };
  }

  const commandTypes = commandTypesOf(outer.commands);

  let call: UniversalRouterCall;
  try {
    // R2: explicit version argument, always.
    call = sdk.CommandParser.parseCalldata(
      calldata,
      sdk.UniversalRouterVersion.V2_1_2,
    );
  } catch (error) {
    // Distinguish "old 5-field V3 payload" from truly undecodable bytes. We do
    // not re-run parseCalldata without a version; this is a diagnostic decode
    // of the inner V3 tuple only.
    const v3Indexes = commandTypes
      .map((type, index) =>
        type === sdk.CommandType.V3_SWAP_EXACT_IN ? index : -1,
      )
      .filter((index) => index >= 0);

    if (v3Indexes.length > 0) {
      const allLegacy = v3Indexes.every((index) => {
        const input = outer.inputs[index];
        if (input === undefined) return false;
        try {
          decodeAbiParameters(LEGACY_V3_EXACT_IN_ABI, input);
          return true;
        } catch {
          return false;
        }
      });
      if (allLegacy) {
        return {
          ok: false,
          code: "SLIPPAGE_FIELD_MISSING",
          details:
            "V3_SWAP_EXACT_IN decoded as the legacy 5-field tuple without minHopPriceX36",
        };
      }
    }

    return {
      ok: false,
      code: "DECODE_FAILED",
      details: `Universal Router 2.1.2 parse failed: ${errMessage(error)}`,
    };
  }

  const swaps: DecodedSwap[] = [];
  try {
    for (const command of call.commands) {
      if (command.commandType !== sdk.CommandType.V3_SWAP_EXACT_IN) continue;
      const swap = extractSwap(command);
      if (swap.minHopPriceX36 === undefined || swap.minHopPriceX36.length === 0) {
        return {
          ok: false,
          code: "SLIPPAGE_FIELD_MISSING",
          details:
            "decoded V3_SWAP_EXACT_IN has no minHopPriceX36 per-hop floors",
        };
      }
      swaps.push(swap);
    }
  } catch (error) {
    return {
      ok: false,
      code: "DECODE_FAILED",
      details: `field extraction failed: ${errMessage(error)}`,
    };
  }

  if (swaps.length === 0) {
    return {
      ok: false,
      code: "DECODE_FAILED",
      details: "calldata contains no V3_SWAP_EXACT_IN command to verify",
    };
  }

  return {
    ok: true,
    data: { swaps, deadline: outer.deadline, commandTypes },
  };
}

export type CalldataCheckResult =
  | { ok: true }
  | { ok: false; code: ReasonCode; details: string };

function sameAddress(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * R4: verify every decoded V3_SWAP_EXACT_IN field against the mandate.
 * The target router is carried by the intent (calldata itself is router-bound
 * by the transaction's `to` field, which is injected here).
 */
export function checkCalldataAgainstMandate(
  data: DecodedCalldata,
  mandate: Mandate,
  intent: SwapIntent,
  now: bigint,
): CalldataCheckResult {
  for (const [index, swap] of data.swaps.entries()) {
    if (!sameAddress(swap.recipient, mandate.recipient)) {
      return {
        ok: false,
        code: "UNALLOWED_RECIPIENT",
        details: `swap[${index}] recipient ${swap.recipient} != mandate recipient ${mandate.recipient}`,
      };
    }

    if (swap.amountIn > mandate.maxAmountIn) {
      return {
        ok: false,
        code: "EXCEEDS_MAX_IN",
        details: `swap[${index}] amountIn ${swap.amountIn} > mandate maxAmountIn ${mandate.maxAmountIn}`,
      };
    }

    if (swap.amountOutMin < mandate.minAmountOut) {
      return {
        ok: false,
        code: "BELOW_MIN_OUT",
        details: `swap[${index}] amountOutMin ${swap.amountOutMin} < mandate minAmountOut ${mandate.minAmountOut}`,
      };
    }

    if (
      !sameAddress(swap.tokenIn, mandate.tokenIn) ||
      !sameAddress(swap.tokenOut, mandate.tokenOut)
    ) {
      return {
        ok: false,
        code: "UNALLOWED_TOKEN",
        details: `swap[${index}] path ${swap.tokenIn}->${swap.tokenOut} != mandate ${mandate.tokenIn}->${mandate.tokenOut}`,
      };
    }
  }

  if (!sameAddress(intent.router, mandate.allowedRouter)) {
    return {
      ok: false,
      code: "UNALLOWED_ROUTER",
      details: `target router ${intent.router} != mandate allowedRouter ${mandate.allowedRouter}`,
    };
  }

  if (data.deadline > mandate.deadline) {
    return {
      ok: false,
      code: "DEADLINE_PASSED",
      details: `execute deadline ${data.deadline} > mandate deadline ${mandate.deadline}`,
    };
  }

  if (data.deadline <= now) {
    return {
      ok: false,
      code: "DEADLINE_PASSED",
      details: `execute deadline ${data.deadline} <= now ${now}`,
    };
  }

  return { ok: true };
}

/**
 * R3: every hop floor must be present and no weaker than the mandate's
 * minAmountOut. Floors are 1e36-scaled raw tokenOut/tokenIn prices; the
 * product over hops implies the minimum final output for an exact-in swap.
 */
export function checkSlippageFloors(
  swap: DecodedSwap,
  mandateMinAmountOut: bigint,
): SlippageResult {
  const floors = swap.minHopPriceX36;
  if (floors === undefined || floors.length === 0) {
    return {
      ok: false,
      code: "SLIPPAGE_FIELD_MISSING",
      details: "minHopPriceX36 absent from decoded swap",
    };
  }

  if (floors.length !== swap.path.length) {
    return {
      ok: false,
      code: "SLIPPAGE_FLOOR_TAMPERED",
      details: `minHopPriceX36 has ${floors.length} floors for ${swap.path.length} hops`,
    };
  }

  const ONE_X36 = 10n ** 36n;
  let product = 1n;
  let denominator = 1n;
  for (const floor of floors) {
    if (floor <= 0n) {
      return {
        ok: false,
        code: "SLIPPAGE_FLOOR_TAMPERED",
        details: "minHopPriceX36 contains a zero floor",
      };
    }
    product *= floor;
    denominator *= ONE_X36;
  }

  const impliedMinOut = (swap.amountIn * product) / denominator;
  if (impliedMinOut < mandateMinAmountOut) {
    return {
      ok: false,
      code: "SLIPPAGE_FLOOR_TAMPERED",
      details: `per-hop floors imply ${impliedMinOut} < mandate minAmountOut ${mandateMinAmountOut}`,
    };
  }

  return { ok: true };
}
