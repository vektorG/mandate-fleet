import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CircleDollarSign,
  Database,
  Droplets,
  ExternalLink,
  FileWarning,
  Fuel,
  Landmark,
  RefreshCw,
} from "lucide-react";
import { captured } from "../lib/captured";
import { readPoolLiquidity } from "../lib/ens";
import { formatUsdc, formatWeth, shortHash } from "../lib/format";
import { CopyButton, Prov } from "./Provenance";

type PoolRead = { status: "reading" | "live" | "error"; liquidity?: bigint; tick?: number; error?: string };

function TxTable({
  rows,
  empty,
}: {
  rows: { key: string; kind: string; hash: string; block: string; status: string; explorer: string }[];
  empty: string;
}) {
  if (rows.length === 0) {
    return <p className="px-4 py-3 font-mono text-[10px] text-muted">{empty}</p>;
  }
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <thead>
          <tr className="border-b border-line bg-raised font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
            <th className="px-4 py-2 font-normal">transaction</th>
            <th className="px-3 py-2 font-normal">kind</th>
            <th className="px-3 py-2 font-normal">block</th>
            <th className="px-3 py-2 font-normal">status</th>
            <th className="px-4 py-2 text-right font-normal">explorer</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.key}-${row.hash}`} className="border-b border-line last:border-0">
              <td className="px-4 py-2">
                <p className="text-[11px] text-primary">{row.key}</p>
                <span className="flex items-center gap-1">
                  <span className="font-mono text-[9.5px] text-secondary" title={row.hash}>
                    {shortHash(row.hash)}
                  </span>
                  <CopyButton value={row.hash} />
                </span>
              </td>
              <td className="px-3 py-2 font-mono text-[10px] text-muted">{row.kind}</td>
              <td className="px-3 py-2 font-mono text-[10px] text-muted">{row.block}</td>
              <td className="px-3 py-2 font-mono text-[10px]">
                <span
                  className={
                    row.status === "success"
                      ? "text-passed"
                      : row.status === "reverted"
                        ? "text-blocked"
                        : "text-muted"
                  }
                >
                  {row.status}
                </span>
              </td>
              <td className="px-4 py-2 text-right">
                <a
                  href={row.explorer}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-secondary hover:underline"
                >
                  etherscan
                  <ExternalLink size={9} strokeWidth={1.5} />
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  title,
  copy,
}: {
  icon: typeof Fuel;
  label: string;
  value: string;
  sub?: string;
  title?: string;
  copy?: string;
}) {
  return (
    <div className="rounded-panel border border-line bg-panel p-3">
      <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
        <Icon size={11} strokeWidth={1.5} className="text-secondary" />
        {label}
      </div>
      <p className="mt-1 flex items-center gap-1.5 break-all font-mono text-[14px] text-primary">
        <span title={title}>{value}</span>
        {copy ? <CopyButton value={copy} /> : null}
      </p>
      {sub !== undefined ? (
        <p className="mt-0.5 font-mono text-[9px] text-muted">{sub}</p>
      ) : null}
    </div>
  );
}

export function Evidence() {
  const [pools, setPools] = useState<Record<string, PoolRead>>({});
  const [refreshing, setRefreshing] = useState(false);

  const loadPools = async () => {
    setRefreshing(true);
    const next: Record<string, PoolRead> = {};
    await Promise.all(
      captured.pools.map(async (pool) => {
        try {
          const read = await readPoolLiquidity(pool.address);
          next[pool.address] = { status: "live", ...read };
        } catch (error) {
          next[pool.address] = {
            status: "error",
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }),
    );
    setPools(next);
    setRefreshing(false);
  };

  useEffect(() => {
    void loadPools();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const swap = captured.swap;
  const ledger = captured.ledger;
  const allTransactions = [...captured.transactions, ...captured.agentTxs];
  const raw = captured.raw;
  const hardened = captured.hardened;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-secondary">
            Evidence · Sepolia receipts
          </p>
          <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-tight sm:text-[30px]">
            Every value has a source file and a transaction.
          </h1>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-secondary">
            The console never invents a hash. Each row below traces back to
            <span className="text-primary"> data/ens-evidence.json</span> or
            <span className="text-primary"> data/uniswap-evidence.json</span> through the generated
            <span className="text-primary"> captured.json</span> provenance record.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Prov kind="RECORDED" meta={captured.sources.uniswap} />
          <button
            type="button"
            onClick={() => void loadPools()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded border border-line bg-panel px-3 py-2 text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-primary disabled:opacity-50"
          >
            <RefreshCw size={12} strokeWidth={1.5} className={refreshing ? "animate-spin" : ""} />
            re-read liquidity
          </button>
        </div>
      </section>

      <section className="grid gap-2 sm:grid-cols-3">
        <Stat
          icon={Check}
          label="hardened swap"
          value={shortHash(hardened.txHash)}
          title={hardened.txHash}
          copy={hardened.txHash}
          sub={`block ${swap.block} · ${swap.status}`}
        />
        <Stat
          icon={Fuel}
          label="gas paid"
          value={`${(BigInt(swap.gasUsed) * BigInt(swap.effectiveGasPrice)).toString()} wei`}
          sub={`gasUsed ${swap.gasUsed}`}
        />
        <Stat
          icon={CircleDollarSign}
          label="spend ledger"
          value={formatUsdc(ledger.spentAfter)}
          sub={`+${formatUsdc(ledger.added)} on ${ledger.date}`}
        />
      </section>

      <section className="rounded-panel border border-line bg-surface p-4">
        <div className="flex items-start gap-2">
          <Landmark size={15} strokeWidth={1.5} className="mt-0.5 text-secondary" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[12px] font-medium text-primary">The raw payload was never broadcast</p>
              <Prov kind="RECORDED" meta={raw.provenance} />
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-secondary">
              The raw payload simulated successfully on-chain
              (<span className="text-primary">Chain {raw.chainCall}</span>) but MandateFleet blocked it
              with <span className="font-mono text-danger">{raw.verdict.code}</span>, so it was
              never signed and never sent. The only swap transaction is the hardened payload,
              which added the missing per-hop floor:
            </p>
            <a
              href={hardened.explorer ?? "#"}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 break-all font-mono text-[10px] text-secondary hover:underline"
            >
              {hardened.txHash}
              <ExternalLink size={9} strokeWidth={1.5} />
            </a>
          </div>
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-[1fr_340px]">
        <div className="overflow-hidden rounded-panel border border-line bg-panel">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <Droplets size={14} strokeWidth={1.5} className="text-secondary" />
              <p className="text-[12px] font-medium">Swap receipt</p>
            </div>
            <Prov kind="RECORDED" meta={swap.provenance} />
          </div>
          <div className="grid gap-0 sm:grid-cols-2 sm:divide-x sm:divide-line">
            <div className="p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                agent WETH delta
              </p>
              <p className="mt-1 font-mono text-[16px] text-accent">
                {formatWeth(swap.agentBWethDelta)}
              </p>
              <p className="mt-0.5 font-mono text-[9px] text-muted">
                before {formatWeth(swap.agentBWethBefore)} → after {formatWeth(swap.agentBWethAfter)}
              </p>
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                hardened amountOutMin
              </p>
              <p className="mt-1 break-all font-mono text-[10px] text-primary">{swap.minAmountOut}</p>
            </div>
            <div className="border-t border-line p-4 sm:border-t-0">
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                pool state · before / after
              </p>
              <div className="mt-1.5 space-y-1 font-mono text-[10px]">
                <div className="flex justify-between gap-2">
                  <span className="text-muted">address</span>
                  <span className="truncate text-primary">{shortHash(swap.poolBefore.address)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">liquidity</span>
                  <span className="text-primary">
                    {swap.poolBefore.liquidity} → {swap.poolAfter.liquidity}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">tick</span>
                  <span className="text-primary">{swap.poolBefore.tick} → {swap.poolAfter.tick}</span>
                </div>
              </div>
              <a
                href={`https://sepolia.etherscan.io/tx/${swap.hash}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-secondary hover:underline"
              >
                view swap transaction
                <ArrowUpRight size={9} strokeWidth={1.5} />
              </a>
            </div>
          </div>
        </div>

        <div className="rounded-panel border border-line bg-panel">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <CircleDollarSign size={13} strokeWidth={1.5} className="text-secondary" />
            <p className="text-[12px] font-medium">Spend ledger entry</p>
          </div>
          <div className="space-y-1.5 p-4 font-mono text-[10.5px]">
            <div className="flex justify-between gap-2">
              <span className="text-muted">path</span>
              <span className="truncate text-primary" title={ledger.path}>
                {ledger.path.split("/").slice(-2).join("/")}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted">spent before</span>
              <span className="text-primary">{formatUsdc(ledger.spentBefore)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted">added</span>
              <span className="text-warn">+{formatUsdc(ledger.added)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted">spent after</span>
              <span className="text-secondary">{formatUsdc(ledger.spentAfter)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted">date</span>
              <span className="text-primary">{ledger.date}</span>
            </div>
            <div className="pt-1">
              <Prov kind="RECORDED" meta={ledger.provenance} />
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-panel border border-line bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <Database size={14} strokeWidth={1.5} className="text-secondary" />
            <p className="text-[12px] font-medium">Pools · live liquidity() + recorded snapshot</p>
          </div>
          <Prov kind="LIVE" meta="ethereum-sepolia-rpc.publicnode.com" />
        </div>
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-raised font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                <th className="px-4 py-2 font-normal">pool</th>
                <th className="px-3 py-2 font-normal">fee</th>
                <th className="px-3 py-2 font-normal">recorded liquidity</th>
                <th className="px-3 py-2 font-normal">live liquidity</th>
                <th className="px-4 py-2 text-right font-normal">explorer</th>
              </tr>
            </thead>
            <tbody>
              {captured.pools.map((pool) => {
                const live = pools[pool.address];
                return (
                  <tr key={pool.address} className="border-b border-line last:border-0">
                    <td className="px-4 py-2 font-mono text-[10px] text-primary">{pool.address}</td>
                    <td className="px-3 py-2 font-mono text-[10px] text-muted">{pool.fee}</td>
                    <td className="px-3 py-2 font-mono text-[10px] text-muted">{pool.liquidity}</td>
                    <td className="px-3 py-2 font-mono text-[10px]">
                      {live?.status === "live" ? (
                        <span className="inline-flex items-center gap-1.5 text-passed">
                          <span className="h-1.5 w-1.5 rounded-full bg-accent dot-live" />
                          {live.liquidity?.toString()}
                        </span>
                      ) : live?.status === "error" ? (
                        <span className="text-danger" title={live.error}>
                          rpc error
                        </span>
                      ) : (
                        <span className="text-muted">reading…</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <a
                        href={`https://sepolia.etherscan.io/address/${pool.address}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[10px] text-secondary hover:underline"
                      >
                        pool
                        <ExternalLink size={9} strokeWidth={1.5} />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-4 py-2 font-mono text-[9px] leading-relaxed text-secondary">
          The swap used the fee-100 pool. Both pools are read directly; no liquidity value is
          copied into a component.
        </p>
      </section>

      <section className="overflow-hidden rounded-panel border border-line bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <FileWarning size={14} strokeWidth={1.5} className="text-secondary" />
            <p className="text-[12px] font-medium">All recorded transactions</p>
          </div>
          <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
            {allTransactions.length} rows
          </span>
        </div>
        <TxTable rows={allTransactions} empty="no transactions recorded" />
        <div className="border-t border-line px-4 py-2">
          <p className="font-mono text-[9px] leading-relaxed text-secondary">
            All links point at Sepolia Etherscan. Raw payload simulation is not a row because
            it was never broadcast; see the enforcement note above.
          </p>
        </div>
      </section>

      <section className="rounded-panel border border-line bg-panel px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-[12px] font-medium">Provenance sources</p>
          <Prov kind="RECORDED" meta={captured.sources.ens} />
          <Prov kind="RECORDED" meta={captured.sources.uniswap} />
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {Object.entries(captured.sources).map(([key, source]) => (
            <div key={key} className="rounded border border-line bg-bg px-3 py-2 font-mono text-[10px]">
              <p className="text-primary">{source.sourceFile}</p>
              <p className="text-muted">capturedAt {source.capturedAt}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 font-mono text-[9px] text-muted">
          captured.json generatedAt {captured.generatedAt}
        </p>
      </section>

      <section className="rounded-panel border border-line bg-panel p-4">
        <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">Honest accounting</p>
        <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-secondary">
          <li className="flex gap-2">
            <Check size={13} strokeWidth={1.5} className="mt-0.5 shrink-0 text-secondary" />
            Chain simulation and transaction rows are historical Sepolia facts, verified by receipt and explorer link.
          </li>
          <li className="flex gap-2">
            <Check size={13} strokeWidth={1.5} className="mt-0.5 shrink-0 text-secondary" />
            Browser verdicts are computed locally from recorded calldata by the same verifier module used in CI — labelled SIMULATED, not chain execution.
          </li>
          <li className="flex gap-2">
            <Check size={13} strokeWidth={1.5} className="mt-0.5 shrink-0 text-secondary" />
            Live ENS and pool reads are refreshed from the public RPC; if the RPC is down they are labelled errors and never replaced with recorded data under a LIVE badge.
          </li>
          <li className="flex gap-2">
            <Check size={13} strokeWidth={1.5} className="mt-0.5 shrink-0 text-secondary" />
            No private key, API key, signing call, or broadcast path exists in this bundle.
          </li>
        </ul>
      </section>
    </div>
  );
}
