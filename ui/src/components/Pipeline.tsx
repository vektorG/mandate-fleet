import { Check, X, Minus } from "lucide-react";

const STEPS = [
  { id: "mandate", label: "Mandate" },
  { id: "policy", label: "Policy" },
  { id: "quote", label: "Quote" },
  { id: "envelope", label: "Envelope" },
  { id: "decode", label: "Decode" },
  { id: "commands", label: "Commands" },
  { id: "calldata", label: "Calldata" },
  { id: "slippage", label: "Floors" },
];

type Trace = { step: string; verdict: string; code?: string };

type NodeState = "idle" | "active" | "passed" | "blocked" | "skipped";

function stateOf(step: string, trace?: Trace[]): NodeState {
  const event = trace?.find((item) => item.step === step);
  if (event === undefined) return "idle";
  if (event.verdict === "pass") return "passed";
  if (event.verdict === "fail") return "blocked";
  return "skipped";
}

const NODE: Record<NodeState, { circle: string; label: string }> = {
  idle: { circle: "border-line bg-surface text-muted", label: "text-muted" },
  active: { circle: "border-active/60 bg-active/10 text-active", label: "text-active" },
  passed: { circle: "border-passed/50 bg-passed/10 text-passed", label: "text-passed" },
  blocked: { circle: "border-blocked/60 bg-blocked/10 text-blocked", label: "text-blocked" },
  skipped: { circle: "border-line bg-surface-2 text-muted", label: "text-muted" },
};

export function Pipeline({
  running,
  activeIndex,
  trace,
}: {
  running: boolean;
  activeIndex: number;
  trace?: Trace[];
}) {
  return (
    <div className="relative overflow-hidden rounded-panel border border-line bg-surface p-3">
      <div className="flex items-center justify-between gap-1 overflow-x-auto">
        {STEPS.map((step, index) => {
          const state: NodeState = running
            ? index < activeIndex
              ? "passed"
              : index === activeIndex
                ? "active"
                : "idle"
            : stateOf(step.id, trace);
          const tone = NODE[state];
          return (
            <div key={step.id} className="flex min-w-0 items-center">
              <div className="flex min-w-[70px] flex-col items-center gap-1">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] transition-colors duration-200 ${tone.circle}`}
                >
                  {state === "passed" ? (
                    <Check size={12} strokeWidth={2} />
                  ) : state === "blocked" ? (
                    <X size={12} strokeWidth={2} />
                  ) : state === "skipped" ? (
                    <Minus size={12} strokeWidth={2} />
                  ) : (
                    <span className="font-mono">{index + 1}</span>
                  )}
                </div>
                <span className={`font-mono text-[9px] uppercase tracking-wide ${tone.label}`}>
                  {step.label}
                </span>
                <span className={`font-mono text-[8px] uppercase tracking-[0.08em] ${tone.label}`}>
                  {state}
                </span>
              </div>
              {index < STEPS.length - 1 ? (
                <div className="relative mx-1 mb-6 h-px w-6 bg-line sm:w-10">
                  <span
                    className={`absolute inset-y-0 left-0 bg-accent transition-all duration-500 ease-in-out ${
                      running && index < activeIndex ? "w-full" : "w-0"
                    }`}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {running ? (
        <div className="pointer-events-none absolute inset-x-3 top-[22px] h-3">
          <span className="pipeline-token" />
        </div>
      ) : null}
    </div>
  );
}

export const PIPELINE_STEPS = STEPS;
