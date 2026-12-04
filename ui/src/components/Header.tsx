import { ExternalLink, Github, Radio, ShieldCheck } from "lucide-react";
import { GITHUB_URL } from "../lib/captured";

export type TabId = "guardrail" | "fleet" | "evidence";

const TABS: { id: TabId; label: string; hint: string }[] = [
  { id: "guardrail", label: "Guardrail", hint: "pre-sign verdict" },
  { id: "fleet", label: "Fleet", hint: "ENS identity" },
  { id: "evidence", label: "Evidence", hint: "chain receipts" },
];

export function Header({
  tab,
  onTab,
  rpc,
}: {
  tab: TabId;
  onTab: (tab: TabId) => void;
  rpc: "checking" | "up" | "down";
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-ink/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded border border-accent/40 bg-accent/10 text-accent">
            <ShieldCheck size={16} strokeWidth={1.5} />
          </span>
          <div className="leading-tight">
            <p className="text-[13px] font-semibold tracking-tight">MandateFleet</p>
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
              guardrail console
            </p>
          </div>
        </div>

        <nav className="order-3 flex w-full gap-1 sm:order-none sm:w-auto" aria-label="Sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onTab(item.id)}
              aria-current={tab === item.id ? "page" : undefined}
              className={`group rounded border px-3 py-1.5 text-left transition-colors ${
                tab === item.id
                  ? "border-line bg-raised text-ink"
                  : "border-transparent text-muted hover:border-line hover:text-ink"
              }`}
            >
              <span className="block text-[12px] font-medium">{item.label}</span>
              <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-muted/70">
                {item.hint}
              </span>
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded border border-line bg-panel px-2 py-1 font-mono text-[10px] text-muted">
            <Radio size={11} strokeWidth={1.5} className="text-accent" />
            Sepolia · 11155111
          </span>
          <span
            className="inline-flex items-center gap-1.5 font-mono text-[10px] text-muted"
            title={
              rpc === "up"
                ? "eth_chainId answered by the public RPC"
                : rpc === "down"
                  ? "Public RPC unreachable; recorded values still render"
                  : "Probing public RPC"
            }
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                rpc === "up"
                  ? "bg-accent dot-live"
                  : rpc === "down"
                    ? "bg-danger"
                    : "bg-warn"
              }`}
            />
            RPC {rpc}
          </span>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded border border-line bg-panel px-2 py-1 font-mono text-[10px] text-muted transition-colors hover:border-accent/40 hover:text-ink"
          >
            <Github size={11} strokeWidth={1.5} />
            source
            <ExternalLink size={9} strokeWidth={1.5} />
          </a>
        </div>
      </div>
    </header>
  );
}
