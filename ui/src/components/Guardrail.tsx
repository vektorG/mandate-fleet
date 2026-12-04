import { useCallback, useEffect, useRef, useState } from "react";
import {
  Ban,
  Check,
  ChevronDown,
  ExternalLink,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { UniswapVerifyResult } from "../../../src/browser";
import { captured, type Attack, type Payload } from "../lib/captured";
import { DEFAULT_FIELDS, runVerifier, type EditableFields } from "../lib/verifier";
import { shortHash } from "../lib/format";
import { Pipeline, PIPELINE_STEPS } from "./Pipeline";
import { DiffTable } from "./DiffTable";
import { CopyButton, Prov } from "./Provenance";

type Selection = { kind: "raw" } | { kind: "hardened" } | { kind: "attack"; id: string };

interface RunState {
  selection: Selection;
  calldata: string;
  decoded: Payload["decoded"] | Attack["decoded"];
  result: UniswapVerifyResult;
  fields: EditableFields;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function verdictLabel(result: UniswapVerifyResult): string {
  return result.ok ? "ALLOWS" : result.code;
}

function TracePanel({ result }: { result: UniswapVerifyResult }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);

  useEffect(() => {
    const node = scrollRef.current;
    if (node === null || pausedRef.current) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [result.trace.length]);

  return (
    <div
      ref={scrollRef}
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
      className="scroll-thin mt-3 max-h-48 overflow-y-auto rounded-field border border-line bg-bg p-1.5"
    >
      <div className="space-y-0.5">
        {result.trace.map((event) => (
          <div
            key={`${event.step}-${event.ts}`}
            className="trace-row flex items-start gap-2.5 rounded-field px-2 py-1.5 text-[11.5px] transition-colors hover:bg-surface-2"
          >
            <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full" aria-hidden>
              <span
                className={`block h-1.5 w-1.5 rounded-full ${
                  event.verdict === "pass"
                    ? "bg-passed"
                    : event.verdict === "fail"
                      ? "bg-blocked"
                      : "bg-idle"
                }`}
              />
            </span>
            <span className="w-20 shrink-0 capitalize text-secondary">{event.step}</span>
            <span
              className={`shrink-0 font-mono text-[11px] ${
                event.verdict === "fail"
                  ? "text-blocked"
                  : event.verdict === "pass"
                    ? "text-passed"
                    : "text-muted"
              }`}
            >
              {event.code ?? event.verdict}
            </span>
            {event.details !== undefined ? (
              <span className="min-w-0 truncate text-muted" title={JSON.stringify(event.details)}>
                {JSON.stringify(event.details)}
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function CallCard({ payload, title }: { payload: Payload; title: string }) {
  const blocked = !payload.verdict.ok;
  return (
    <article className="overflow-hidden rounded-panel border border-line bg-surface">
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-[14px] font-medium text-primary">{title}</h2>
          <p className="mt-0.5 text-[12px] text-secondary">
            {payload.label === "Raw API payload" ? "straight from /v1/swap" : "one field rebuilt"}
          </p>
        </div>
        <Prov kind="RECORDED" meta={payload.provenance} />
      </div>

      <div className="grid grid-cols-2 divide-x divide-line border-b border-line">
        <div className="min-w-0 px-4 py-3.5">
          <p className="text-[12px] text-secondary">Chain call</p>
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-primary">
            <Check size={13} strokeWidth={2} className="text-passed" />
            {payload.chainCall}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">eth_call simulation</p>
        </div>
        <div className="min-w-0 px-4 py-3.5">
          <p className="text-[12px] text-secondary">MandateFleet</p>
          <p
            className={`mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium ${
              blocked ? "text-blocked" : "text-passed"
            }`}
          >
            {blocked ? (
              <Ban size={13} strokeWidth={2} />
            ) : (
              <ShieldCheck size={13} strokeWidth={2} />
            )}
            {blocked ? "BLOCKS" : "ALLOWS"}
          </p>
          <p className={`mt-0.5 truncate text-[12px] ${blocked ? "text-blocked/80" : "text-muted"}`}>
            {blocked ? payload.verdict.code : "all 8 checks pass"}
          </p>
        </div>
      </div>

      <div className="px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] text-secondary">minHopPriceX36</p>
          <span className="text-[12px] text-muted">
            {payload.broadcast ? "broadcast" : "never broadcast"}
          </span>
        </div>
        <p
          className={`mt-2 break-all font-mono text-[11.5px] leading-relaxed ${
            blocked ? "text-blocked" : "text-primary"
          }`}
        >
          {payload.decoded.minHopPriceX36.length === 0
            ? "[]"
            : `[${payload.decoded.minHopPriceX36[0]}]`}
        </p>
        {payload.txHash && payload.explorer ? (
          <span className="mt-2.5 inline-flex items-center gap-1.5 font-mono text-[11px]">
            <a
              href={payload.explorer}
              target="_blank"
              rel="noreferrer"
              title={payload.txHash}
              className="inline-flex items-center gap-1 text-secondary transition-colors hover:text-primary"
            >
              {shortHash(payload.txHash)}
              <ExternalLink size={10} strokeWidth={1.5} />
            </a>
            <CopyButton value={payload.txHash} />
          </span>
        ) : (
          <p className="mt-2.5 text-[12px] text-muted">Raw payload never signed or sent</p>
        )}
      </div>
    </article>
  );
}

function LiveWidget({
  run,
  running,
  activeStep,
  onRunValid,
  onRunAttack,
}: {
  run: RunState | null;
  running: boolean;
  activeStep: number;
  onRunValid: () => void;
  onRunAttack: (attack: Attack) => void;
}) {
  const result = run?.result;
  const selection = run?.selection ?? { kind: "hardened" as const };
  const attack =
    selection.kind === "attack"
      ? captured.attacks.find((item) => item.id === selection.id)
      : undefined;
  const sourceLabel = attack
    ? `Attack · ${attack.label}`
    : selection.kind === "raw"
      ? "Raw API payload"
      : "Hardened payload";
  const quick = captured.attacks.slice(0, 3);

  return (
    <div className="min-w-0 rounded-panel border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-secondary">Live verifier</p>
        <Prov kind="SIMULATED" meta="identical backend module" />
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[12px] text-muted">{sourceLabel}</p>
          <p
            className={`mt-1.5 inline-flex items-center gap-2 text-[22px] font-semibold leading-none ${
              result === undefined
                ? "text-muted"
                : result.ok
                  ? "text-passed"
                  : "text-blocked"
            }`}
          >
            {result === undefined ? null : result.ok ? (
              <ShieldCheck size={18} strokeWidth={1.75} />
            ) : (
              <ShieldAlert size={18} strokeWidth={1.75} />
            )}
            {result === undefined ? "—" : verdictLabel(result)}
          </p>
          {result !== undefined && !result.ok ? (
            <p className="mt-1.5 truncate font-mono text-[10px] text-blocked" title={result.details}>
              {result.details}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onRunValid}
          disabled={running}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-control border border-accent/40 bg-accent/10 px-2.5 py-1.5 text-[12px] font-medium text-accent transition-colors hover:bg-accent/15 disabled:opacity-50"
        >
          <Play size={11} strokeWidth={1.75} />
          Run valid
        </button>
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <Pipeline running={running} activeIndex={activeStep} trace={result?.trace} compact />
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[12px] text-secondary">Quick attacks</p>
          <p className="text-[11px] text-muted">One click, one violation</p>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {quick.map((item) => {
            const active = selection.kind === "attack" && selection.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onRunAttack(item)}
                disabled={running}
                title={`${item.label} · ${item.expected}`}
                className={`min-w-0 rounded-control border px-2 py-1.5 text-left transition-colors disabled:opacity-50 ${
                  active
                    ? "border-blocked/50 bg-blocked/10"
                    : "border-line bg-surface-2 hover:border-blocked/35 hover:bg-blocked/[0.06]"
                }`}
              >
                <span className="block truncate text-[11px] text-primary">{item.label}</span>
                <span className="mt-0.5 block truncate font-mono text-[9px] text-muted">
                  {item.expected}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function VerdictPanel({
  run,
  running,
  activeStep,
  onRunValid,
  onRunAttack,
  onSelect,
}: {
  run: RunState | null;
  running: boolean;
  activeStep: number;
  onRunValid: () => void;
  onRunAttack: (attack: Attack) => void;
  onSelect: (selection: Selection) => void;
}) {
  const attackById = new Map(captured.attacks.map((attack) => [attack.id, attack]));
  const attack = run?.selection.kind === "attack" ? attackById.get(run.selection.id) : undefined;
  const result = run?.result;
  const selection = run?.selection ?? { kind: "hardened" as const };
  const passed = result?.trace.filter((event) => event.verdict === "pass").length ?? 0;
  const total = PIPELINE_STEPS.length;
  const failed = result?.trace.filter((event) => event.verdict === "fail").length ?? 0;
  const sourceLabel = attack
    ? `Attack · ${attack.label}`
    : selection.kind === "raw"
      ? "Raw API payload"
      : "Hardened payload";

  return (
    <div className="min-w-0 rounded-panel border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[14px] font-medium text-primary">Verifier run</h2>
          <Prov kind="SIMULATED" meta="identical backend module" />
        </div>
        <div className="flex items-center gap-1 rounded-control border border-line bg-bg p-0.5">
          {(["raw", "hardened"] as const).map((kind) => {
            const active = selection.kind === kind;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => onSelect({ kind })}
                className={`rounded-field px-2.5 py-1 text-[12px] transition-colors ${
                  active
                    ? kind === "raw"
                      ? "bg-blocked/10 text-blocked"
                      : "bg-accent/10 text-accent"
                    : "text-secondary hover:text-primary"
                }`}
              >
                {kind === "raw" ? "Raw" : "Hardened"}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-5 p-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="text-[12px] text-secondary">{sourceLabel}</p>
            <div className="mt-1.5 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
              {result === undefined ? (
                <span className="text-[24px] text-muted">—</span>
              ) : (
                <span
                  key={`${verdictLabel(result)}-${run?.calldata.slice(0, 10)}`}
                  className={`animate-verdict inline-flex items-center gap-2 text-[24px] font-semibold leading-none ${
                    result.ok ? "text-passed" : "text-blocked"
                  }`}
                >
                  {result.ok ? (
                    <ShieldCheck size={20} strokeWidth={1.75} />
                  ) : (
                    <ShieldAlert size={20} strokeWidth={1.75} />
                  )}
                  {verdictLabel(result)}
                </span>
              )}
              {attack ? (
                <span className="text-[12px] text-secondary">
                  expected <span className="font-mono text-secondary">{attack.expected}</span>
                </span>
              ) : null}
            </div>
            {result !== undefined && !result.ok ? (
              <p className="reason-fade mt-2 max-w-2xl break-words text-[12.5px] leading-relaxed text-secondary">
                {result.details}
              </p>
            ) : (
              <p className="mt-2 text-[12.5px] text-secondary">
                Every guardrail check ran against this exact calldata.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onRunValid}
            disabled={running}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-control border border-accent/40 bg-accent/10 px-3.5 py-2 text-[13px] font-medium text-accent transition-colors hover:bg-accent/15 disabled:opacity-50"
          >
            <Play size={13} strokeWidth={1.75} />
            Run valid
          </button>
        </div>

        <div className="border-t border-line pt-5">
          <Pipeline running={running} activeIndex={activeStep} trace={result?.trace} />
        </div>

        <details className="group border-t border-line pt-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-[12.5px] text-secondary transition-colors hover:text-primary">
            <ChevronDown
              size={14}
              strokeWidth={1.75}
              className="transition-transform group-open:rotate-180"
            />
            Verification trace
            <span className="text-muted">
              {passed}/{total} passed{failed > 0 ? ` · ${failed} blocked` : ""}
            </span>
          </summary>
          {result === undefined ? (
            <p className="mt-3 rounded-field border border-line bg-bg px-3 py-2 text-[12px] text-muted">
              No run yet
            </p>
          ) : (
            <TracePanel result={result} />
          )}
        </details>

        <div className="border-t border-line pt-5">
          <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[12.5px] text-primary">Attack console</p>
            <p className="text-[12px] text-muted">One click, one violation</p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {captured.attacks.map((item) => {
              const active = selection.kind === "attack" && selection.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onRunAttack(item)}
                  disabled={running}
                  className={`flex flex-col items-start gap-1 rounded-control border px-3 py-2 text-left transition-colors disabled:opacity-50 ${
                    active
                      ? "border-blocked/50 bg-blocked/10"
                      : "border-line bg-surface-2 hover:border-blocked/35 hover:bg-blocked/[0.06]"
                  }`}
                >
                  <span className="text-[12.5px] text-primary">{item.label}</span>
                  <span className="font-mono text-[10px] text-muted">{item.expected}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Guardrail() {
  const [fields, setFields] = useState<EditableFields>(DEFAULT_FIELDS);
  const [rawResult, setRawResult] = useState<UniswapVerifyResult | null>(null);
  const [hardenedResult, setHardenedResult] = useState<UniswapVerifyResult | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  const [running, setRunning] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const stepTimer = useRef<number | null>(null);

  const clearStepTimer = useCallback(() => {
    if (stepTimer.current !== null) {
      window.clearInterval(stepTimer.current);
      stepTimer.current = null;
    }
  }, []);

  const execute = useCallback(
    async (selection: Selection, nextFields: EditableFields, apiQuoteAmountOut?: string) => {
      clearStepTimer();
      setRunning(true);
      setActiveStep(0);
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const stepMs = reduceMotion ? 40 : 500;
      const travelMs = reduceMotion ? 320 : (PIPELINE_STEPS.length - 1) * stepMs + 500;
      let step = 0;
      stepTimer.current = window.setInterval(() => {
        step = Math.min(step + 1, PIPELINE_STEPS.length - 1);
        setActiveStep(step);
      }, stepMs);

      const attack = selection.kind === "attack"
        ? captured.attacks.find((item) => item.id === selection.id)
        : undefined;
      const payload =
        selection.kind === "raw"
          ? captured.raw
          : selection.kind === "hardened"
            ? captured.hardened
            : attack;
      if (payload === undefined) return;

      try {
        const [result] = await Promise.all([
          runVerifier({
            calldata: payload.calldata,
            fields: nextFields,
            ...(apiQuoteAmountOut !== undefined ? { apiQuoteAmountOut } : {}),
          }),
          delay(travelMs),
        ]);
        setRun({ selection, calldata: payload.calldata, decoded: payload.decoded, result, fields: nextFields });
        if (selection.kind === "raw") setRawResult(result);
        if (selection.kind === "hardened") setHardenedResult(result);
      } catch (error) {
        const failure: UniswapVerifyResult = {
          ok: false,
          code: "DECODE_FAILED" as never,
          details: error instanceof Error ? error.message : String(error),
          trace: [],
          diagnostics: [],
        };
        setRun({ selection, calldata: payload.calldata, decoded: payload.decoded, result: failure, fields: nextFields });
      } finally {
        clearStepTimer();
        setActiveStep(PIPELINE_STEPS.length);
        setRunning(false);
      }
    },
    [clearStepTimer],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      runVerifier({ calldata: captured.raw.calldata, fields: DEFAULT_FIELDS }),
      runVerifier({ calldata: captured.hardened.calldata, fields: DEFAULT_FIELDS }),
    ]).then(([raw, hardened]) => {
      if (cancelled) return;
      setRawResult(raw);
      setHardenedResult(hardened);
      setRun({
        selection: { kind: "hardened" },
        calldata: captured.hardened.calldata,
        decoded: captured.hardened.decoded,
        result: hardened,
        fields: DEFAULT_FIELDS,
      });
    });
    return () => {
      cancelled = true;
      clearStepTimer();
    };
  }, [clearStepTimer]);

  const runAttack = (attack: Attack) => {
    void execute(
      { kind: "attack", id: attack.id },
      fields,
      attack.apiQuote?.amountOut,
    );
  };

  const changed = (key: keyof EditableFields) => (value: string) =>
    setFields((previous) => ({ ...previous, [key]: value }));

  const floorBefore = captured.raw.decoded.minHopPriceX36;
  const floorAfter = captured.hardened.decoded.minHopPriceX36;

  return (
    <div className="space-y-16">
      <section className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-start">
        <div className="min-w-0">
          <p className="text-[13px] text-secondary">Pre-sign verification on Sepolia</p>
          <h1 className="mt-3 max-w-[30ch] text-[30px] font-semibold leading-[1.1] tracking-[-0.02em] text-primary sm:text-[38px]">
            The payload the chain accepts is not the one you signed.
          </h1>
          <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-secondary">
            Universal Router 2.1.2 has an <span className="text-primary">amountOutMin</span> safety
            net but no per-hop price floor, so MandateFleet adds the missing field and verifies the
            exact calldata before the agent sends it.
          </p>
          <div className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-panel border border-line bg-line">
            {[
              { label: "checks", value: "8" },
              { label: "attacks blocked", value: "9/9" },
              { label: "signing calls", value: "0" },
            ].map((stat) => (
              <div key={stat.label} className="min-w-0 bg-surface px-3 py-4">
                <p className="text-[26px] font-semibold leading-none tracking-tight text-primary">
                  {stat.value}
                </p>
                <p className="mt-1.5 text-[12px] leading-snug text-secondary">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
        <LiveWidget
          run={run}
          running={running}
          activeStep={activeStep}
          onRunValid={() => void execute({ kind: "hardened" }, fields)}
          onRunAttack={runAttack}
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <CallCard
          payload={{
            ...captured.raw,
            verdict: rawResult ?? captured.raw.verdict,
          }}
          title="Raw payload"
        />
        <CallCard
          payload={{
            ...captured.hardened,
            verdict: hardenedResult ?? captured.hardened.verdict,
          }}
          title="Hardened payload"
        />
      </section>

      <section className="border-t border-line pt-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="text-[13px] font-medium text-primary">One-field diff</p>
          <span className="font-mono text-[11px] text-secondary">
            {captured.hardened.diff?.command ?? "V3_SWAP_EXACT_IN"}.
            {captured.hardened.diff?.field ?? "minHopPriceX36"}
          </span>
          <Prov kind="RECORDED" meta={captured.hardened.provenance} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-1.5 text-[12px] text-secondary">Recorded payload</p>
            <code className="block max-w-full break-all rounded-field border border-blocked/30 bg-blocked/10 px-2.5 py-1.5 font-mono text-[11px] text-blocked">
              [{floorBefore.join(", ")}]
            </code>
          </div>
          <div className="min-w-0">
            <p className="mb-1.5 text-[12px] text-secondary">Hardened payload</p>
            <code className="block max-w-full break-all rounded-field border border-passed/30 bg-passed/10 px-2.5 py-1.5 font-mono text-[11px] text-passed">
              [{floorAfter.join(", ")}]
            </code>
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <VerdictPanel
          run={run}
          running={running}
          activeStep={activeStep}
          onRunValid={() => void execute({ kind: "hardened" }, fields)}
          onRunAttack={runAttack}
          onSelect={(selection) => void execute(selection, fields)}
        />

        <div className="min-w-0 rounded-panel border border-line bg-surface">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
            <h2 className="text-[14px] font-medium text-primary">Editable mandate</h2>
            <button
              type="button"
              onClick={() => {
                setFields(DEFAULT_FIELDS);
                void execute({ kind: "hardened" }, DEFAULT_FIELDS);
              }}
              className="inline-flex items-center gap-1.5 text-[12px] text-secondary transition-colors hover:text-primary"
            >
              <RotateCcw size={11} strokeWidth={1.75} />
              Reset
            </button>
          </div>
          <div className="grid gap-2.5 p-4">
            <Field label="maxAmountIn (USDC base)" value={fields.maxAmountIn} onChange={changed("maxAmountIn")} />
            <Field label="minAmountOut (WETH wei)" value={fields.minAmountOut} onChange={changed("minAmountOut")} />
            <Field label="recipient" value={fields.recipient} onChange={changed("recipient")} mono />
            <Field label="tokenIn" value={fields.tokenIn} onChange={changed("tokenIn")} mono />
            <Field label="tokenOut" value={fields.tokenOut} onChange={changed("tokenOut")} mono />
            <Field label="fee tiers" value={fields.feeTiers} onChange={changed("feeTiers")} />
            <Field label="deadline (unix)" value={fields.deadline} onChange={changed("deadline")} />
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="daily cap" value={fields.dailyCap} onChange={changed("dailyCap")} />
              <Field label="spent today" value={fields.spentToday} onChange={changed("spentToday")} />
            </div>
          </div>

          <div className="border-t border-line p-4">
            <h2 className="text-[13px] font-medium text-primary">No keys in the browser</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-secondary">
              This console imports the verifier only. It never asks for a private key, never signs,
              and never broadcasts.
            </p>
            <div className="mt-3 grid grid-cols-2 divide-x divide-line border-t border-line pt-3">
              <div className="pr-3">
                <p className="text-[12px] text-secondary">Signing calls</p>
                <p className="mt-0.5 text-[16px] font-medium text-primary">0</p>
              </div>
              <div className="pl-3">
                <p className="text-[12px] text-secondary">Broadcast calls</p>
                <p className="mt-0.5 text-[16px] font-medium text-primary">0</p>
              </div>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
              The build scan also fails on any private key or API key in dist.
            </p>
          </div>
        </div>
      </section>

      {run !== null && run.selection.kind === "attack" ? (
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="min-w-0">
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-medium text-primary">Payload diff</h2>
              <p className="text-[12px] text-muted">Hardened vs tampered</p>
            </div>
            <DiffTable before={captured.hardened.decoded} after={run.decoded} />
          </div>
          <div className="min-w-0 rounded-panel border border-line bg-surface p-4">
            <h2 className="text-[13px] font-medium text-primary">Tampered calldata</h2>
            <pre className="scroll-thin mt-2.5 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-field border border-line bg-bg p-3 font-mono text-[10px] leading-relaxed text-secondary">
              {run.calldata}
            </pre>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  mono = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  mono?: boolean;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12px] text-secondary">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        title={value}
        autoComplete="off"
        className={`w-full min-w-0 rounded-field border border-line bg-surface-2 px-2.5 py-1.5 text-primary outline-none transition-colors focus:border-accent/50 ${
          mono ? "font-mono text-[10.5px]" : "text-[12px]"
        }`}
      />
    </label>
  );
}
