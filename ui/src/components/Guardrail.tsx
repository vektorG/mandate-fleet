import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Ban,
  Check,
  CircleSlash,
  ExternalLink,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Timer,
  Zap,
} from "lucide-react";
import type { UniswapVerifyResult } from "../../../src/browser";
import { captured, type Attack, type Payload } from "../lib/captured";
import { DEFAULT_FIELDS, runVerifier, type EditableFields } from "../lib/verifier";
import { shortHash } from "../lib/format";
import { Pipeline, PIPELINE_STEPS } from "./Pipeline";
import { DiffTable } from "./DiffTable";
import { CopyButton, Prov, SourceLine } from "./Provenance";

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
      className="scroll-thin max-h-44 overflow-y-auto rounded-field border border-line bg-bg p-1"
    >
      <div className="space-y-1">
        {result.trace.map((event) => (
          <div
            key={`${event.step}-${event.ts}`}
            className="trace-row flex items-start gap-2 rounded-field border border-transparent px-1 py-1 font-mono text-[10.5px] leading-relaxed transition-colors hover:border-line"
          >
            <span className="mt-[1px] w-14 shrink-0 text-muted">{event.step}</span>
            <span
              className={`mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full ${
                event.verdict === "pass"
                  ? "bg-passed"
                  : event.verdict === "fail"
                    ? "bg-blocked"
                    : "bg-idle"
              }`}
            />
            <span
              className={
                event.verdict === "fail"
                  ? "text-blocked"
                  : event.verdict === "pass"
                    ? "text-passed"
                    : "text-muted"
              }
            >
              {event.code ?? event.verdict}
            </span>
            {event.details !== undefined ? (
              <span className="min-w-0 truncate text-secondary" title={JSON.stringify(event.details)}>
                {JSON.stringify(event.details)}
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function CallCard({
  payload,
  title,
}: {
  payload: Payload;
  title: string;
}) {
  const blocked = !payload.verdict.ok;
  return (
    <div className="overflow-hidden rounded-panel border border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <p className="text-[12px] font-medium text-primary">{title}</p>
          <p className="font-mono text-[10px] text-muted">{payload.label}</p>
        </div>
        <Prov kind="RECORDED" meta={payload.provenance} />
      </div>
      <div className="grid grid-cols-2 divide-x divide-line border-b border-line">
        <div className="px-4 py-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
            Chain call
          </p>
          <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-[12px] text-primary">
            <Check size={12} strokeWidth={2} className="text-secondary" />
            {payload.chainCall}
          </p>
          <p className="mt-0.5 font-mono text-[9px] text-muted">
            eth_call simulation
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
            MandateFleet
          </p>
          <p
            className={`mt-1 inline-flex items-center gap-1.5 font-mono text-[12px] ${
              blocked ? "text-blocked" : "text-passed"
            }`}
          >
            {blocked ? (
              <Ban size={12} strokeWidth={2} />
            ) : (
              <ShieldCheck size={12} strokeWidth={2} />
            )}
            {blocked ? "BLOCKS" : "ALLOWS"}
          </p>
          <p className="mt-0.5 font-mono text-[9px] text-muted">
            {blocked ? payload.verdict.code : "all 8 checks pass"}
          </p>
        </div>
      </div>
      <div className="px-4 py-3">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
            minHopPriceX36
          </p>
          <span className="font-mono text-[9px] text-muted">
            {payload.broadcast ? "broadcast" : "never broadcast"}
          </span>
        </div>
        <p
          className={`mt-1 break-all font-mono text-[11px] leading-relaxed ${
            blocked ? "text-danger" : "text-primary"
          }`}
        >
          {payload.decoded.minHopPriceX36.length === 0
            ? "[]"
            : `[${payload.decoded.minHopPriceX36[0]}]`}
        </p>
        {payload.txHash && payload.explorer ? (
          <span className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10px]">
            <a
              href={payload.explorer}
              target="_blank"
              rel="noreferrer"
              title={payload.txHash}
              className="inline-flex items-center gap-1 text-secondary hover:text-primary hover:underline"
            >
              {shortHash(payload.txHash)}
              <ExternalLink size={9} strokeWidth={1.5} />
            </a>
            <CopyButton value={payload.txHash} />
          </span>
        ) : (
          <p className="mt-2 font-mono text-[10px] text-muted">
            raw payload never signed or sent
          </p>
        )}
        <SourceLine meta={payload.provenance} />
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

  return (
    <div className="rounded-panel border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Terminal size={14} strokeWidth={1.5} className="text-secondary" />
          <p className="text-[12px] font-medium">Verifier run</p>
          <Prov kind="SIMULATED" meta="identical backend module" />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelect({ kind: "raw" })}
            className={`rounded border px-2 py-1 font-mono text-[10px] transition-colors ${
              selection.kind === "raw"
                ? "border-danger/50 bg-danger/10 text-danger"
                : "border-line text-muted hover:text-primary"
            }`}
          >
            raw
          </button>
          <button
            type="button"
            onClick={() => onSelect({ kind: "hardened" })}
            className={`rounded border px-2 py-1 font-mono text-[10px] transition-colors ${
              selection.kind === "hardened"
                ? "border-accent/50 bg-accent/10 text-accent"
                : "border-line text-muted hover:text-primary"
            }`}
          >
            hardened
          </button>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <Pipeline running={running} activeIndex={activeStep} trace={result?.trace} />

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
              {attack ? `attack · ${attack.label}` : selection.kind === "raw" ? "raw API payload" : "hardened payload"}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              {result === undefined ? (
                <span className="font-mono text-[18px] text-muted">—</span>
              ) : (
                <span
                  key={`${verdictLabel(result)}-${run?.calldata.slice(0, 10)}`}
                  className={`animate-verdict inline-flex items-center gap-2 font-mono text-[18px] font-semibold ${
                    result.ok ? "text-passed" : "text-blocked"
                  }`}
                >
                  {result.ok ? (
                    <ShieldCheck size={18} strokeWidth={1.5} />
                  ) : (
                    <ShieldAlert size={18} strokeWidth={1.5} />
                  )}
                  {verdictLabel(result)}
                </span>
              )}
              {attack ? (
                <span className="font-mono text-[10px] text-muted">
                  expected <span className="text-warn">{attack.expected}</span>
                </span>
              ) : null}
            </div>
            {result !== undefined && !result.ok ? (
              <p className="reason-fade mt-1 break-words font-mono text-[10.5px] leading-relaxed text-secondary">
                {result.details}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onRunValid}
            disabled={running}
            className="inline-flex items-center justify-center gap-2 rounded border border-accent/40 bg-accent/10 px-3 py-2 text-[12px] font-medium text-accent transition-colors hover:bg-accent/15 disabled:opacity-50"
          >
            <Play size={13} strokeWidth={1.5} />
            Run valid
          </button>
        </div>

        <div>
          <p className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
            Trace · {PIPELINE_STEPS.length} checks
          </p>
          {result === undefined ? (
            <div className="rounded-field border border-line bg-bg p-1">
              <p className="p-2 font-mono text-[10px] text-muted">no run yet</p>
            </div>
          ) : (
            <TracePanel result={result} />
          )}
        </div>

        <div>
          <p className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
            Attack payloads · run each against the same verifier
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {captured.attacks.map((item) => {
              const active = selection.kind === "attack" && selection.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onRunAttack(item)}
                  disabled={running}
                  className={`flex items-center justify-between gap-2 rounded border px-2 py-1.5 text-left transition-colors disabled:opacity-50 ${
                    active
                      ? "border-danger/50 bg-danger/10"
                      : "border-line bg-raised hover:border-danger/30 hover:bg-raised"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[11px] text-primary">{item.label}</span>
                    <span className="block font-mono text-[9px] text-muted">{item.expected}</span>
                  </span>
                  <Zap size={11} strokeWidth={1.5} className={active ? "text-danger" : "text-muted"} />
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
      let step = 0;
      stepTimer.current = window.setInterval(() => {
        step = Math.min(step + 1, PIPELINE_STEPS.length - 1);
        setActiveStep(step);
      }, 90);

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
          delay(700),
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
    <div className="space-y-6">
      <section className="grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-secondary">
            Pre-sign verification · TASK #3
          </p>
          <h1 className="mt-2 max-w-xl text-[26px] font-semibold leading-[1.15] tracking-tight sm:text-[32px]">
            The payload the chain accepts
            <br />
            is not the payload you signed.
          </h1>
          <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-secondary">
            Universal Router 2.1.2 has an <span className="text-primary">amountOutMin</span> safety net,
            but no per-hop price floor. MandateFleet adds the missing field, then verifies
            the exact calldata the agent will send — with the same TypeScript module that runs
            in CI.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: "checks", value: "8" },
            { label: "attacks blocked", value: "9/9" },
            { label: "signing calls", value: "0" },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-line bg-panel px-3 py-3">
              <p className="font-mono text-[18px] font-semibold text-primary">{stat.value}</p>
              <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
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

      <section className="rounded-panel border border-line bg-panel px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
            one-field diff
          </p>
          <Prov kind="RECORDED" meta={captured.hardened.provenance} />
          <span className="font-mono text-[10px] text-muted">
            {captured.hardened.diff?.command ?? "V3_SWAP_EXACT_IN"}.{captured.hardened.diff?.field ?? "minHopPriceX36"}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <code className="rounded-field border border-blocked/30 bg-blocked/10 px-2 py-1 text-blocked">
            [{floorBefore.join(", ")}]
          </code>
          <ArrowRight size={13} strokeWidth={1.5} className="text-muted" />
          <code className="max-w-full overflow-x-auto rounded-field border border-passed/30 bg-passed/10 px-2 py-1 text-passed">
            [{floorAfter.join(", ")}]
          </code>
          <span className="font-mono text-[9px] text-muted">
            nothing else changes
          </span>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <VerdictPanel
          run={run}
          running={running}
          activeStep={activeStep}
          onRunValid={() => void execute({ kind: "hardened" }, fields)}
          onRunAttack={runAttack}
          onSelect={(selection) => void execute(selection, fields)}
        />

        <div className="space-y-3">
          <div className="rounded-panel border border-line bg-panel">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <RotateCcw size={13} strokeWidth={1.5} className="text-secondary" />
                <p className="text-[12px] font-medium">Editable mandate</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFields(DEFAULT_FIELDS);
                  void execute({ kind: "hardened" }, DEFAULT_FIELDS);
                }}
                className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted hover:text-primary"
              >
                reset
              </button>
            </div>
            <div className="grid gap-2 p-3">
              <Field label="maxAmountIn (USDC base)" value={fields.maxAmountIn} onChange={changed("maxAmountIn")} />
              <Field label="minAmountOut (WETH wei)" value={fields.minAmountOut} onChange={changed("minAmountOut")} />
              <Field label="recipient" value={fields.recipient} onChange={changed("recipient")} mono />
              <Field label="tokenIn" value={fields.tokenIn} onChange={changed("tokenIn")} mono />
              <Field label="tokenOut" value={fields.tokenOut} onChange={changed("tokenOut")} mono />
              <Field label="fee tiers" value={fields.feeTiers} onChange={changed("feeTiers")} />
              <Field label="deadline (unix)" value={fields.deadline} onChange={changed("deadline")} />
              <div className="grid grid-cols-2 gap-2">
                <Field label="daily cap" value={fields.dailyCap} onChange={changed("dailyCap")} />
                <Field label="spent today" value={fields.spentToday} onChange={changed("spentToday")} />
              </div>
            </div>
          </div>

          <div className="rounded-panel border border-line bg-panel p-3">
            <div className="flex items-center gap-2">
              <CircleSlash size={13} strokeWidth={1.5} className="text-secondary" />
              <p className="text-[11px] font-medium">No keys in the browser</p>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-secondary">
              This console imports the verifier only. It never asks for a private key,
              never signs, and never broadcasts.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="rounded border border-line bg-bg px-2 py-1.5 font-mono text-[10px]">
                <span className="text-muted">signing calls: </span>
                <span className="text-secondary">0</span>
              </div>
              <div className="rounded border border-line bg-bg px-2 py-1.5 font-mono text-[10px]">
                <span className="text-muted">broadcast calls: </span>
                <span className="text-secondary">0</span>
              </div>
            </div>
            <p className="mt-2 font-mono text-[9px] text-muted">
              build scan also fails on any private key or API key in dist
            </p>
          </div>
        </div>
      </section>

      {run !== null && run.selection.kind === "attack" ? (
        <section className="grid gap-3 lg:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Timer size={13} strokeWidth={1.5} className="text-muted" />
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                hardened → tampered
              </p>
            </div>
            <DiffTable before={captured.hardened.decoded} after={run.decoded} />
          </div>
          <div className="rounded-panel border border-line bg-panel p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
              tampered calldata
            </p>
            <pre className="scroll-thin mt-2 max-h-44 overflow-auto whitespace-pre-wrap break-all rounded border border-line bg-bg p-2 font-mono text-[9.5px] leading-relaxed text-secondary">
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
    <label className="block">
      <span className="mb-1 block font-mono text-[9px] uppercase tracking-[0.1em] text-secondary">
        {label}
      </span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        className={`w-full rounded-field border border-line bg-surface-2 px-2 py-1.5 text-[11px] text-primary outline-none transition-colors focus:border-accent/50 ${
          mono ? "font-mono" : "font-mono"
        }`}
      />
    </label>
  );
}
