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
  idle: { circle: "border-line bg-surface-2 text-muted", label: "text-muted" },
  active: { circle: "border-active/60 bg-active/10 text-active", label: "text-active" },
  passed: { circle: "border-passed/50 bg-passed/10 text-passed", label: "text-passed" },
  blocked: { circle: "border-blocked/60 bg-blocked/10 text-blocked", label: "text-blocked" },
  skipped: { circle: "border-line bg-surface-2 text-muted", label: "text-muted" },
};

const STATE_WORD: Record<NodeState, string> = {
  idle: "idle",
  active: "active",
  passed: "passed",
  blocked: "blocked",
  skipped: "skipped",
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
  const states = STEPS.map((step, index): NodeState =>
    running
      ? index < activeIndex
        ? "passed"
        : index === activeIndex
          ? "active"
          : "idle"
      : stateOf(step.id, trace),
  );
  const done = states.filter((state) => state === "passed").length;

  return (
    <div className="relative min-w-0">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[12px] text-secondary">Pipeline</p>
        <p className="text-[12px] text-muted">
          {done}/{STEPS.length} passed
        </p>
      </div>
      <div className="relative overflow-hidden rounded-panel border border-line bg-surface px-3 py-4">
        <div className="scroll-thin grid max-w-full grid-cols-4 gap-y-4 md:flex md:items-start md:justify-between md:gap-1 md:overflow-x-auto md:pb-0.5">
          {STEPS.map((step, index) => {
            const state = states[index] ?? "idle";
            const tone = NODE[state];
            return (
              <div key={step.id} className="flex min-w-0 items-start">
                <div className="flex w-full min-w-0 flex-col items-center gap-1.5 md:w-auto md:min-w-[68px]">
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
                      <span>{index + 1}</span>
                    )}
                  </div>
                  <span className={`text-[11px] ${tone.label}`}>{step.label}</span>
                  <span className={`text-[10px] ${tone.label} opacity-80`}>{STATE_WORD[state]}</span>
                </div>
                {index < STEPS.length - 1 ? (
                  <div
                    className="relative mx-0.5 mt-3.5 hidden h-px w-5 shrink-0 bg-line md:block lg:w-9"
                    aria-hidden
                  >
                    <span
                      className={`absolute inset-y-0 left-0 origin-left bg-accent transition-transform duration-500 ease-in-out ${
                        state === "passed" ? "w-full scale-x-100" : "w-full scale-x-0"
                      }`}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {running ? (
          <div className="pointer-events-none absolute inset-x-3 top-[26px] h-2" aria-hidden>
            <span className="pipeline-token" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export const PIPELINE_STEPS = STEPS;
