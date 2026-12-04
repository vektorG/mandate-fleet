import type { DecodedPayload } from "../lib/captured";

type Row = {
  field: string;
  before: string;
  after: string;
  changed: boolean;
};

function rowsOf(before: DecodedPayload, after: DecodedPayload): Row[] {
  const feeOf = (payload: DecodedPayload) =>
    payload.path.map((hop) => `${hop.fee}`).join(",") || "—";
  return [
    { field: "amountIn", before: before.amountIn, after: after.amountIn },
    { field: "amountOutMin", before: before.amountOutMin, after: after.amountOutMin },
    { field: "recipient", before: before.recipient, after: after.recipient },
    { field: "path fee", before: feeOf(before), after: feeOf(after) },
    {
      field: "minHopPriceX36",
      before: before.minHopPriceX36.length === 0 ? "[]" : `[${before.minHopPriceX36[0]}…]`,
      after: after.minHopPriceX36.length === 0 ? "[]" : `[${after.minHopPriceX36[0]}…]`,
    },
    { field: "execute deadline", before: before.deadline, after: after.deadline },
  ].map((row) => ({ ...row, changed: row.before !== row.after }));
}

export function DiffTable({
  before,
  after,
  animate = true,
}: {
  before: DecodedPayload;
  after: DecodedPayload;
  animate?: boolean;
}) {
  const rows = rowsOf(before, after);
  return (
    <div className="overflow-hidden rounded-panel border border-line">
      <div className="grid grid-cols-[112px_minmax(0,1fr)_minmax(0,1fr)] border-b border-line bg-surface-2 px-3 py-2 text-[12px] text-secondary">
        <span>Field</span>
        <span>Recorded</span>
        <span>Offered</span>
      </div>
      {rows.map((row, index) => (
        <div
          key={row.field}
          className={`diff-row grid grid-cols-[112px_minmax(0,1fr)_minmax(0,1fr)] items-start gap-2 border-b border-line px-3 py-2 text-[11px] last:border-0 ${
            row.changed ? "bg-accent/[0.06]" : ""
          }`}
          style={animate ? { animationDelay: `${index * 60}ms` } : undefined}
        >
          <span className={`min-w-0 ${row.changed ? "text-accent" : "text-secondary"}`}>{row.field}</span>
          <span className="min-w-0 truncate font-mono text-muted" title={row.before}>
            {row.before}
          </span>
          <span
            className={`min-w-0 truncate font-mono ${row.changed ? "text-primary" : "text-muted"}`}
            title={row.after}
          >
            {row.after}
          </span>
        </div>
      ))}
    </div>
  );
}
