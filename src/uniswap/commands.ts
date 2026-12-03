import { decodeFunctionData, parseAbi, type Address, type Hex } from "viem";
import { createRequire } from "node:module";
import type { ReasonCode } from "../types.js";
import {
  ADDRESS_THIS,
  CONTRACT_BALANCE,
  MSG_SENDER,
  resolveRecipient,
} from "../core/calldata.js";

const require = createRequire(import.meta.url);
const sdk = require("@uniswap/universal-router-sdk") as typeof import("@uniswap/universal-router-sdk");

const EXECUTE_ABI = parseAbi([
  "function execute(bytes commands, bytes[] inputs, uint256 deadline) payable",
]);

/** R4 allowlist: exact-in V3 plus the settlement commands it may need. */
export const ALLOWED_COMMANDS = [
  "V3_SWAP_EXACT_IN",
  "SWEEP",
  "TRANSFER",
  "UNWRAP_WETH",
] as const;

export type AllowedCommand = (typeof ALLOWED_COMMANDS)[number];

const ALLOWED = new Set<string>(ALLOWED_COMMANDS);
const SETTLEMENT = new Set(["SWEEP", "TRANSFER", "UNWRAP_WETH"]);

export interface ParsedCommand {
  name: string;
  type: number;
  params: Map<string, unknown>;
}

export interface ParsedCall {
  commands: ParsedCommand[];
  deadline: bigint;
  commandTypes: number[];
}

export interface EffectiveRecipient {
  command: string;
  raw: string;
  resolved: Address;
}

export type CommandVerdict =
  | {
      ok: true;
      effectiveFinalRecipient: Address;
      recipients: EffectiveRecipient[];
    }
  | {
      ok: false;
      code: ReasonCode;
      details: string;
      effectiveFinalRecipient?: Address;
      recipients: EffectiveRecipient[];
    };

function paramMap(command: {
  params: readonly { name: string; value: unknown }[];
}): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const param of command.params) map.set(param.name, param.value);
  return map;
}

function toBigInt(value: unknown, field: string): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  if (typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
  if (isBigNumberLike(value)) return BigInt(String(value));
  throw new Error(`cannot convert ${field} to bigint`);
}

function isBigNumberLike(value: unknown): value is { toString(): string } {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as { toString?: unknown }).toString === "function"
  );
}

/**
 * Lenient decode used for diagnostics and tests. Unlike
 * `core.decodeCalldata`, it does not reject an empty `minHopPriceX36` array;
 * the verifier's R3 step does that explicitly.
 *
 * R2: the SDK parser is always called with an explicit V2_1_2 version.
 */
export function parseUniversalRouterCall(calldata: Hex): ParsedCall {
  let deadline: bigint;
  let commands: readonly {
    commandName: string;
    commandType: number;
    params: readonly { name: string; value: unknown }[];
  }[];
  try {
    const outer = decodeFunctionData({ abi: EXECUTE_ABI, data: calldata });
    const [rawCommands, , rawDeadline] = outer.args as unknown as [
      Hex,
      readonly Hex[],
      bigint,
    ];
    deadline = rawDeadline;
    const parsed = sdk.CommandParser.parseCalldata(
      calldata,
      sdk.UniversalRouterVersion.V2_1_2,
    );
    commands = parsed.commands;
    return {
      deadline,
      commands: commands.map((command) => ({
        name: command.commandName,
        type: Number(command.commandType) & 0x7f,
        params: paramMap(command),
      })),
      commandTypes: commandTypesOf(rawCommands),
    };
  } catch (error) {
    throw new Error(
      `Universal Router 2.1.2 parse failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function commandTypesOf(commands: Hex): number[] {
  const out: number[] = [];
  for (let i = 2; i < commands.length; i += 2) {
    out.push(Number.parseInt(commands.slice(i, i + 2), 16));
  }
  return out;
}

/**
 * R4: allowlist the command stream, reject CONTRACT_BALANCE sentinels, resolve
 * MSG_SENDER/ADDRESS_THIS, and compute the effective final recipient.
 */
export function checkCommands(
  call: ParsedCall,
  mandateRecipient: Address,
  router: Address,
  msgSender: Address,
): CommandVerdict {
  const recipients: EffectiveRecipient[] = [];
  const same = (a: string, b: string): boolean =>
    a.toLowerCase() === b.toLowerCase();

  for (const command of call.commands) {
    if (!ALLOWED.has(command.name)) {
      return {
        ok: false,
        code: "UNALLOWED_COMMAND",
        details: `command ${command.name} (0x${command.type.toString(16)}) is not allowlisted`,
        recipients,
      };
    }

    if (command.name === "V3_SWAP_EXACT_IN") {
      const amountIn = toBigInt(command.params.get("amountIn"), "amountIn");
      const amountOutMin = toBigInt(
        command.params.get("amountOutMin"),
        "amountOutMin",
      );
      if (amountIn === CONTRACT_BALANCE) {
        return {
          ok: false,
          code: "UNALLOWED_COMMAND",
          details: "V3_SWAP_EXACT_IN amountIn uses the CONTRACT_BALANCE sentinel",
          recipients,
        };
      }
      if (amountOutMin === CONTRACT_BALANCE) {
        return {
          ok: false,
          code: "UNALLOWED_COMMAND",
          details:
            "V3_SWAP_EXACT_IN amountOutMin uses the CONTRACT_BALANCE sentinel",
          recipients,
        };
      }
    }

    const rawRecipient = command.params.get("recipient");
    if (typeof rawRecipient !== "string") continue;

    if (SETTLEMENT.has(command.name)) {
      const rawAmount =
        command.name === "TRANSFER"
          ? command.params.get("value")
          : command.params.get("amountMin");
      if (
        rawAmount !== undefined &&
        toBigInt(rawAmount, `${command.name}.amount`) === CONTRACT_BALANCE
      ) {
        return {
          ok: false,
          code: "UNALLOWED_COMMAND",
          details: `${command.name} uses the CONTRACT_BALANCE amount sentinel`,
          recipients,
        };
      }
    }

    const resolved = resolveRecipient(
      rawRecipient as Address,
      router,
      msgSender,
    );
    recipients.push({
      command: command.name,
      raw: rawRecipient,
      resolved,
    });

    if (SETTLEMENT.has(command.name) && !same(resolved, mandateRecipient)) {
      return {
        ok: false,
        code: "UNALLOWED_RECIPIENT",
        details: `${command.name} effective recipient ${resolved} != mandate recipient ${mandateRecipient}`,
        recipients,
      };
    }

    // A V3 swap may pay the mandate recipient directly, or pay the router
    // (ADDRESS_THIS) when a later settlement command forwards the output.
    if (
      command.name === "V3_SWAP_EXACT_IN" &&
      !same(resolved, mandateRecipient) &&
      !same(resolved, router)
    ) {
      return {
        ok: false,
        code: "UNALLOWED_RECIPIENT",
        details: `V3_SWAP_EXACT_IN effective recipient ${resolved} is neither the mandate recipient nor the router`,
        recipients,
      };
    }
  }

  const last = recipients[recipients.length - 1];
  if (last === undefined) {
    return {
      ok: false,
      code: "DECODE_FAILED",
      details: "calldata has no command with a recipient",
      recipients,
    };
  }

  if (!same(last.resolved, mandateRecipient)) {
    // Intermediate V3 hops may pay ADDRESS_THIS only when a later settlement
    // command forwards to the mandate recipient; the last recipient is final.
    return {
      ok: false,
      code: "UNALLOWED_RECIPIENT",
      details: `effective final recipient ${last.resolved} != mandate recipient ${mandateRecipient}`,
      effectiveFinalRecipient: last.resolved,
      recipients,
    };
  }

  return {
    ok: true,
    effectiveFinalRecipient: last.resolved,
    recipients,
  };
}

export { ADDRESS_THIS, CONTRACT_BALANCE, MSG_SENDER };
