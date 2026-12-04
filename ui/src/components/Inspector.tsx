import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { captured } from "../lib/captured";
import { shortAddress } from "../lib/format";
import { CopyButton, Prov } from "./Provenance";
import { Corners } from "./Drafting";

type Tab = "diff" | "hex" | "sdk";

const TABS: { id: Tab; label: string }[] = [
  { id: "diff", label: "Diff" },
  { id: "hex", label: "Raw Hex" },
  { id: "sdk", label: "SDK Call" },
];

type DiffLine = {
  sign: " " | "-" | "+";
  text: string;
  copy: string;
  tone?: "removed" | "added";
};

function truncateMiddle(value: string, head: number, tail: number): string {
  if (value.length <= head + tail + 1) return value;
  if (tail <= 0) return `${value.slice(0, head)}…`;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function diffLines(): DiffLine[] {
  const before = captured.raw.decoded;
  const after = captured.hardened.decoded;
  const fee = after.path[0]?.fee ?? before.path[0]?.fee ?? 0;
  const floor = after.minHopPriceX36[0] ?? "";
  const floorPreview = floor.length > 17 ? `${floor.slice(0, 17)}…` : floor;
  return [
    {
      sign: " ",
      text: "V3_SWAP_EXACT_IN",
      copy: "V3_SWAP_EXACT_IN",
    },
    {
      sign: " ",
      text: `  recipient:    ${shortAddress(after.recipient)}`,
      copy: `  recipient:    ${after.recipient}`,
    },
    {
      sign: " ",
      text: `  amountIn:     ${after.amountIn}`,
      copy: `  amountIn:     ${after.amountIn}`,
    },
    {
      sign: " ",
      text: `  amountOutMin: ${after.amountOutMin}`,
      copy: `  amountOutMin: ${after.amountOutMin}`,
    },
    {
      sign: " ",
      text: `  fee:          ${fee}`,
      copy: `  fee:          ${fee}`,
    },
    {
      sign: " ",
      text: `  deadline:     ${after.deadline}`,
      copy: `  deadline:     ${after.deadline}`,
    },
    {
      sign: "-",
      text: "  minHopPriceX36: []",
      copy: "  minHopPriceX36: []",
      tone: "removed",
    },
    {
      sign: "+",
      text: `  minHopPriceX36: [${floorPreview}]`,
      copy: `  minHopPriceX36: [${floor}]`,
      tone: "added",
    },
  ];
}

function HexBlock({
  label,
  value,
  injected,
  blocked,
  expanded,
}: {
  label: string;
  value: string;
  injected?: string;
  blocked?: boolean;
  expanded: boolean;
}) {
  const index =
    injected !== undefined && injected.length > 0 ? value.indexOf(injected) : -1;
  const before = index >= 0 ? value.slice(0, index) : value;
  const after = index >= 0 ? value.slice(index + (injected?.length ?? 0)) : "";
  const mark = index >= 0 ? injected ?? "" : "";

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px]">
          <span
            aria-hidden
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${blocked ? "bg-blocked" : "bg-accent"}`}
          />
          <span className="truncate text-secondary">{label}</span>
          <span
            className={`shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] ${
              blocked ? "text-blocked" : "text-accent"
            }`}
          >
            {blocked ? "blocked" : "allowed"}
          </span>
        </span>
        <CopyButton value={value} label="Copy" />
      </div>
      <div className="scroll-thin mt-1.5 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-field border border-line bg-bg p-2 font-mono text-[10.5px] leading-relaxed text-muted">
        {expanded ? (
          <>
            {before}
            {mark.length > 0 ? (
              <mark className="rounded-[2px] bg-accent/15 px-0.5 text-accent">{mark}</mark>
            ) : null}
            {after}
          </>
        ) : index >= 0 ? (
          <>
            {truncateMiddle(before, 32, 0)}
            <mark className="rounded-[2px] bg-accent/15 px-0.5 text-accent">{mark}</mark>
            {`…${after.slice(-24)}`}
          </>
        ) : (
          truncateMiddle(value, 72, 32)
        )}
      </div>
    </div>
  );
}

const SDK_CALL = `import { verifyUniswapSwap } from "./browser";

const result = await verifyUniswapSwap({
  mandate, calldata, quote,
  // + signature · intent · onchainQuote · swap · now
});`;

export function LiveInspector() {
  const [tab, setTab] = useState<Tab>("diff");
  const [expanded, setExpanded] = useState(false);
  const lines = diffLines();
  const floor = captured.hardened.decoded.minHopPriceX36[0] ?? "";
  const floorHex = floor.length > 0 ? BigInt(floor).toString(16).padStart(64, "0") : "";
  const diffText = lines.map((line) => `${line.sign}${line.copy}`).join("\n");

  return (
    <div className="relative min-w-0 rounded-panel border border-line bg-surface">
      <Corners />
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-[14px] font-medium text-primary">Live calldata</h2>
          <p className="mt-0.5 truncate text-[12px] text-secondary">
            V3_SWAP_EXACT_IN · one field rebuilt
          </p>
        </div>
        <Prov kind="RECORDED" meta={captured.hardened.provenance} />
      </div>

      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
        <div
          role="tablist"
          aria-label="Calldata inspector views"
          className="inline-flex items-center gap-0.5 rounded-control border border-line bg-bg p-0.5"
        >
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`rounded-field px-2.5 py-1 text-[12px] transition-colors ${
                  active ? "bg-accent/10 text-accent" : "text-secondary hover:text-primary"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <span className="hidden shrink-0 font-mono text-[10px] text-muted sm:block">
          {captured.hardened.diff?.field ?? "minHopPriceX36"}
        </span>
      </div>

      <div className="p-4">
        {tab === "diff" ? (
          <div className="overflow-hidden rounded-field border border-line bg-bg">
            <div className="flex items-center justify-between gap-2 border-b border-line px-2.5 py-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-secondary">
                raw → hardened
              </span>
              <CopyButton value={diffText} label="Copy" />
            </div>
            <div className="p-1.5 font-mono text-[11px] leading-relaxed">
              {lines.map((line, index) => (
                <div
                  key={`${line.sign}-${index}`}
                  className={`flex items-start gap-2 rounded-[3px] px-1.5 py-0.5 ${
                    line.tone === "removed"
                      ? "bg-blocked/[0.08] text-blocked"
                      : line.tone === "added"
                        ? "bg-accent/[0.08] text-accent"
                        : "text-muted"
                  }`}
                >
                  <span className="w-4 shrink-0 select-none text-right text-muted">
                    {index + 1}
                  </span>
                  <span className="w-2 shrink-0 select-none text-right">{line.sign}</span>
                  <span className="min-w-0 whitespace-pre-wrap break-all">{line.text}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {tab === "hex" ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11.5px] text-secondary">
                Injected bytes highlighted in the hardened calldata.
              </p>
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] text-secondary transition-colors hover:text-primary"
              >
                <ChevronDown
                  size={11}
                  strokeWidth={1.75}
                  className={`transition-transform ${expanded ? "rotate-180" : ""}`}
                />
                {expanded ? "Collapse" : "Expand"}
              </button>
            </div>
            <HexBlock
              label="Raw /v1/swap"
              value={captured.raw.calldata}
              blocked
              expanded={expanded}
            />
            <HexBlock
              label="Hardened"
              value={captured.hardened.calldata}
              injected={floorHex}
              expanded={expanded}
            />
          </div>
        ) : null}

        {tab === "sdk" ? (
          <div>
            <div className="overflow-hidden rounded-field border border-line bg-bg">
              <div className="flex items-center justify-between gap-2 border-b border-line px-2.5 py-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-secondary">
                  shared verifier · src/browser.ts
                </span>
                <CopyButton value={SDK_CALL} label="Copy" />
              </div>
              <pre className="scroll-thin overflow-auto p-3 font-mono text-[10.5px] leading-relaxed text-secondary">
                {SDK_CALL}
              </pre>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              CI and the browser import the same module; there is no browser-only fork.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
