import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  BadgeCheck,
  BookOpen,
  Check,
  ChevronDown,
  ExternalLink,
  Fingerprint,
  Globe2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { decodeAbiParameters, type Hex } from "viem";
import { captured, type EnsName } from "../lib/captured";
import { readLiveName, type LiveNameRead } from "../lib/ens";
import { shortAddress, shortHash } from "../lib/format";
import { CopyButton, Prov } from "./Provenance";

type Status = "reading" | "live" | "error";

function valueOrDash(value: string | undefined): string {
  return value === undefined || value.length === 0 ? "—" : value;
}

function RecordRow({
  label,
  value,
  href,
  mono = true,
  children,
}: {
  label: string;
  value?: string;
  href?: string;
  mono?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[128px_1fr] gap-2 border-b border-line py-2 last:border-0">
      <div className="flex items-start gap-1.5">
        <span className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-muted">
          {label}
        </span>
      </div>
      <div className={`min-w-0 text-[11px] ${mono ? "font-mono" : ""}`}>
        {href !== undefined ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex max-w-full items-center gap-1 break-all text-secondary hover:underline"
          >
            <span className="break-all">{value ?? href}</span>
            <ExternalLink size={9} strokeWidth={1.5} className="shrink-0" />
          </a>
        ) : (
          <span className="break-all text-primary">{valueOrDash(value)}</span>
        )}
        {children}
      </div>
    </div>
  );
}

function ConsentProof({ proof }: { proof?: Hex }) {
  if (proof === undefined) return <span className="text-muted">not read</span>;
  try {
    const [expiresAt, signature] = decodeAbiParameters(
      [{ type: "uint64" }, { type: "bytes" }],
      proof,
    );
    return (
      <span className="block space-y-0.5">
        <span className="block text-primary">
          expires {new Date(Number(expiresAt) * 1000).toISOString().replace(".000Z", "Z")}
        </span>
        <span className="block break-all text-muted">
          signature {shortHash(signature as string)} · {((signature as string).length - 2) / 2} bytes
        </span>
      </span>
    );
  } catch {
    return <span className="break-all text-muted">{proof}</span>;
  }
}

function NameCard({
  recorded,
  live,
  onRefresh,
  refreshing,
}: {
  recorded: EnsName;
  live: LiveNameRead | undefined;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const status: Status = live?.status ?? "reading";
  const text = live?.text ?? {};
  const data = live?.data ?? {};
  const registrationKey = Object.keys(recorded.records.text).find((key) =>
    key.startsWith("agent-registration["),
  );
  const registrationValue = registrationKey !== undefined ? text[registrationKey] : undefined;
  const accountsKey = Object.keys(recorded.records.data).find((key) =>
    /^accounts\[11155111\]$/.test(key),
  );
  const proofKey = Object.keys(recorded.records.data).find((key) =>
    /^accounts\[11155111\]\[0x/.test(key),
  );
  const paymentKey = Object.keys(recorded.records.data).find(
    (key) => key === "payment-preference",
  );

  return (
    <article className="overflow-hidden rounded-panel border border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded border border-line bg-raised text-muted">
            <Globe2 size={14} strokeWidth={1.5} />
          </span>
          <div>
            <p className="font-mono text-[13px] font-medium text-primary">{recorded.name}</p>
            <p className="font-mono text-[9px] text-muted">
              {recorded.label} · token {recorded.labelhash.slice(0, 10)}…
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {status === "live" ? (
            <Prov kind="LIVE" meta="ethereum-sepolia-rpc.publicnode.com" />
          ) : status === "error" ? (
            <span className="rounded border border-danger/40 bg-danger/5 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-danger">
              rpc error
            </span>
          ) : (
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
              reading
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Re-read every record from Sepolia"
            className="rounded border border-line p-1 text-muted transition-colors hover:border-accent/40 hover:text-primary disabled:opacity-40"
          >
            <RefreshCw size={11} strokeWidth={1.5} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      <div className="px-4 py-2">
        <RecordRow
          label="address"
          value={live?.resolvedAddress ?? "reading…"}
          href={live?.resolvedAddress ? `https://sepolia.etherscan.io/address/${live.resolvedAddress}` : undefined}
        />
        <RecordRow
          label="resolver"
          value={live?.resolver ?? "reading…"}
          href={live?.resolver ? `https://sepolia.etherscan.io/address/${live.resolver}` : undefined}
        />
        <RecordRow
          label="agent-context"
          value={text["agent-context"] !== undefined ? "ENSIP-12 text record" : status === "live" ? "missing" : "reading…"}
        >
          {text["agent-context"] !== undefined ? (
            <details className="group mt-1">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-secondary">
                json <ChevronDown size={9} strokeWidth={1.5} className="transition-transform group-open:rotate-180" />
              </summary>
              <pre className="mt-1 whitespace-pre-wrap break-all rounded border border-line bg-bg p-2 font-mono text-[9.5px] leading-relaxed text-secondary">
                {text["agent-context"]}
              </pre>
            </details>
          ) : null}
        </RecordRow>
        <RecordRow
          label="endpoint[web]"
          value={text["agent-endpoint[web]"] ?? "reading…"}
          href={text["agent-endpoint[web]"]}
        />
        <RecordRow
          label="ENSIP-25"
          value={
            registrationKey !== undefined
              ? `${registrationValue ?? "reading…"} · ${registrationKey}`
              : "no key"
          }
        />
        <RecordRow
          label="ENSIP-28"
          value={
            accountsKey !== undefined
              ? live?.decoded.agentAddress ?? (data[accountsKey] ?? "reading…")
              : "no key"
          }
        >
          {proofKey !== undefined ? (
            <span className="mt-1 block">
              <span className="mb-0.5 block font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                consent proof
              </span>
              <ConsentProof proof={data[proofKey]} />
            </span>
          ) : null}
        </RecordRow>
        <RecordRow
          label="ENSIP-31"
          value={
            live?.decoded.paymentPreference !== undefined
              ? live.decoded.paymentPreference
                  .map((entry) => `${entry.chainId}:${entry.address ? shortAddress(entry.address) : "native"}`)
                  .join(" · ")
              : paymentKey !== undefined
                ? data[paymentKey] ?? "reading…"
                : "no key"
          }
        />
        <RecordRow
          label="registry.ownerOf"
          value={
            live?.agentRegistryOwner !== undefined
              ? `${live.agentRegistryOwner} · agentId ${recorded.name.includes("alpha") ? "1" : "2"}`
              : live !== undefined && live.status === "error"
                ? "unavailable"
                : "reading…"
          }
          href={
            live?.agentRegistryOwner
              ? `https://sepolia.etherscan.io/address/${live.agentRegistryOwner}`
              : undefined
          }
        />
      </div>

      {status === "error" ? (
        <div className="border-t border-line bg-danger/5 px-4 py-2">
          <p className="font-mono text-[9.5px] leading-relaxed text-danger">
            {live?.error}
          </p>
          <p className="mt-0.5 font-mono text-[9px] text-muted">
            recorded values remain visible in Evidence; nothing is relabelled as live.
          </p>
        </div>
      ) : null}
    </article>
  );
}

function PhasePanel() {
  const a = captured.ens.phaseA;
  const b = captured.ens.phaseB;
  return (
    <section className="rounded-panel border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Fingerprint size={14} strokeWidth={1.5} className="text-secondary" />
          <div>
            <p className="text-[12px] font-medium">Role isolation · two live receipts</p>
            <p className="font-mono text-[9.5px] text-muted">
              same agent key, two resolver topologies
            </p>
          </div>
        </div>
        <Prov kind="RECORDED" meta={a.provenance} />
      </div>
      <div className="grid gap-0 md:grid-cols-2 md:divide-x md:divide-line">
        <div className="p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded border border-accent/40 bg-accent/10 text-secondary">
              <Check size={13} strokeWidth={2} />
            </span>
            <p className="text-[12px] font-medium text-passed">Phase A · write succeeds</p>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-secondary">{a.description}</p>
          <div className="mt-2 space-y-1 font-mono text-[10px]">
            <span className="flex items-center gap-1.5">
              <a
                href={a.succeedTx.explorer}
                target="_blank"
                rel="noreferrer"
                title={a.succeedTx.hash}
                className="flex items-center gap-1 text-passed hover:underline"
              >
                {shortHash(a.succeedTx.hash)}
                <ExternalLink size={9} strokeWidth={1.5} />
              </a>
              <CopyButton value={a.succeedTx.hash} />
            </span>
            <p className="text-muted">
              block {a.succeedTx.block} · {a.succeedTx.status}
            </p>
          </div>
          <p className="mt-2 rounded border border-line bg-bg px-2 py-1 font-mono text-[9.5px] text-muted">
            shared resolver grant → setter role scoped to BETA
          </p>
        </div>
        <div className="border-t border-line p-4 md:border-t-0">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded border border-danger/40 bg-danger/10 text-danger">
              <ShieldAlert size={13} strokeWidth={2} />
            </span>
            <p className="text-[12px] font-medium text-blocked">Phase B · write reverts</p>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-secondary">{b.description}</p>
          <div className="mt-2 space-y-1 font-mono text-[10px]">
            <span className="flex items-center gap-1.5">
              <a
                href={b.revertTx.explorer}
                target="_blank"
                rel="noreferrer"
                title={b.revertTx.hash}
                className="flex items-center gap-1 text-blocked hover:underline"
              >
                {shortHash(b.revertTx.hash)}
                <ExternalLink size={9} strokeWidth={1.5} />
              </a>
              <CopyButton value={b.revertTx.hash} />
            </span>
            <p className="text-muted">
              block {b.revertTx.block} · {b.revertTx.status}
            </p>
          </div>
          <p className="mt-2 break-all rounded border border-danger/30 bg-danger/5 px-2 py-1 font-mono text-[9px] leading-relaxed text-danger">
            {b.revertError}
          </p>
          <p className="mt-2 font-mono text-[9.5px] text-muted">
            beta endpoint after revert:{" "}
            <span className="text-primary">{b.betaValueAfter}</span>
          </p>
        </div>
      </div>
      <div className="border-t border-line px-4 py-2.5">
        <p className="font-mono text-[9.5px] leading-relaxed text-secondary">
          Failure is isolated: Phase B reverts before touching BETA, so the recorded
          endpoint is byte-identical before and after the failed transaction.
        </p>
      </div>
    </section>
  );
}

export function Fleet() {
  const [reads, setReads] = useState<Record<string, LiveNameRead>>({});
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    const [alpha, beta] = await Promise.all([
      readLiveName({
        name: captured.ens.names[0]?.name ?? "mfleet-alpha.eth",
        agentId: "1",
        ...(captured.ens.names[0]?.resolver !== undefined
          ? { resolverHint: captured.ens.names[0].resolver }
          : {}),
      }),
      readLiveName({
        name: captured.ens.names[1]?.name ?? "mfleet-beta.eth",
        agentId: "2",
        ...(captured.ens.names[1]?.resolver !== undefined
          ? { resolverHint: captured.ens.names[1].resolver }
          : {}),
      }),
    ]);
    setReads({ alpha, beta });
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-secondary">
            Fleet · ENS identity
          </p>
          <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-tight sm:text-[30px]">
            Two agents, one registry, live records.
          </h1>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-secondary">
            Each name resolves through its own resolver. Every value on this tab is read
            from Sepolia each time you load or refresh — the recorded snapshot is only a
            fallback for offline inspection.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded border border-line bg-panel px-3 py-2 text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-primary disabled:opacity-50"
          >
            <RefreshCw size={12} strokeWidth={1.5} className={refreshing ? "animate-spin" : ""} />
            re-read {refreshing ? "…" : "all records"}
          </button>
          <a
            href={`https://sepolia.app.ens.domains/${captured.ens.names[0]?.name ?? ""}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded border border-line bg-panel px-3 py-2 text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-primary"
          >
            <BookOpen size={12} strokeWidth={1.5} />
            ENS app
            <ExternalLink size={10} strokeWidth={1.5} />
          </a>
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        {captured.ens.names.map((name, index) => (
          <NameCard
            key={name.name}
            recorded={name}
            live={reads[index === 0 ? "alpha" : "beta"]}
            onRefresh={() => void loadAll()}
            refreshing={refreshing}
          />
        ))}
      </section>

      <section className="rounded-panel border border-line bg-panel px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <Users size={14} strokeWidth={1.5} className="text-secondary" />
            <p className="text-[12px] font-medium">AgentRegistry</p>
          </div>
          <a
            href={`https://sepolia.etherscan.io/address/${captured.ens.agentRegistry.address}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[10.5px] text-secondary hover:underline"
          >
            {captured.ens.agentRegistry.address}
            <ExternalLink size={9} strokeWidth={1.5} />
          </a>
          <Prov kind="RECORDED" meta={captured.ens.agentRegistry.provenance} />
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {captured.ens.names.map((name) => {
            const key = name.name.includes("alpha") ? "alpha" : "beta";
            const agent = captured.ens.agentRegistry.agents[key];
            return (
              <div
                key={name.name}
                className="flex items-center justify-between gap-2 rounded border border-line bg-bg px-2 py-1.5 font-mono text-[10px]"
              >
                <span className="text-muted">ownerOf({agent?.agentId ?? "?"})</span>
                <span className="truncate text-primary">
                  {reads[key]?.agentRegistryOwner ?? agent?.address ?? "—"}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <PhasePanel />

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          {
            icon: BadgeCheck,
            title: "ENSIP-25",
            body: "agent-registration[<erc7930 registry>][<agentId>] binds a name to a registry token, not just an address.",
          },
          {
            icon: ShieldCheck,
            title: "ENSIP-28",
            body: "accounts[11155111] publishes a chain-scoped address plus a signed consent proof with an expiry.",
          },
          {
            icon: Fingerprint,
            title: "ENSIP-31",
            body: "payment-preference concatenates ERC-7930 entries, decoded into chain id and token address in the browser.",
          },
        ].map((item) => (
          <div key={item.title} className="rounded-panel border border-line bg-panel p-3">
            <div className="flex items-center gap-2">
              <item.icon size={13} strokeWidth={1.5} className="text-secondary" />
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-primary">
                {item.title}
              </p>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-secondary">{item.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
