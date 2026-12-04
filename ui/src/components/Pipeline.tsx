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

function stateOf(step: string, trace?: Trace[]): "idle" | "passed" | "blocked" | "skipped" {
  const event = trace?.find((item) => item.step === step);
  if (event === undefined) return "idle";
  if (event.verdict === "pass") return "passed";
  if (event.verdict === "fail") return "blocked";
  return "skipped";
}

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
    <div className="relative overflow-hidden rounded-lg border border-line bg-panel p-3">
      <div className="flex items-center justify-between gap-1 overflow-x-auto">
        {STEPS.map((step, index) => {
          const state = running
            ? index < activeIndex
              ? "passed"
              : index === activeIndex
                ? "active"
                : "idle"
            : stateOf(step.id, trace);
          return (
            <div key={step.id} className="flex min-w-0 items-center">
              <div className="flex min-w-[70px] flex-col items-center gap-1">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] transition-colors duration-200 ${
                    state === "passed"
                      ? "border-accent/50 bg-accent/10 text-accent"
                      : state === "blocked"
                        ? "border-danger/60 bg-danger/10 text-danger"
                        : state === "active"
                          ? "border-accent bg-accent/15 text-accent"
                          : state === "skipped"
                            ? "border-line bg-raised text-muted/60"
                            : "border-line bg-panel text-muted/50"
                  }`}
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
                <span
                  className={`font-mono text-[10px] uppercase tracking-wide ${
                    state === "blocked" ? "text-danger" : state === "active" ? "text-accent" : "text-muted"
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {index < STEPS.length - 1 ? (
                <div className="relative mx-1 h-px w-6 bg-line sm:w-10">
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
        <div className="pointer-events-none absolute inset-x-3 top-[13px] h-3">
          <span className="pipeline-token" />
        </div>
      ) : null}
    </div>
  );
}

export const PIPELINE_STEPS = STEPS;
