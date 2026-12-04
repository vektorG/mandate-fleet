import { Radio, Archive, FlaskConical } from "lucide-react";
import type { ProvenanceMeta } from "../lib/captured";

export type ProvKind = "LIVE" | "RECORDED" | "SIMULATED";

const STYLES: Record<ProvKind, string> = {
  LIVE: "border-accent/40 text-accent bg-accent/5",
  RECORDED: "border-line text-muted bg-raised/60",
  SIMULATED: "border-warn/40 text-warn bg-warn/5",
};

export function Prov({
  kind,
  meta,
  title,
}: {
  kind: ProvKind;
  meta?: ProvenanceMeta | string;
  title?: string;
}) {
  const label = typeof meta === "string" ? meta : meta?.sourceFile;
  const Icon = kind === "LIVE" ? Radio : kind === "RECORDED" ? Archive : FlaskConical;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${STYLES[kind]}`}
      title={title ?? label}
    >
      <Icon size={10} strokeWidth={1.5} />
      {kind}
    </span>
  );
}

export function SourceLine({ meta }: { meta?: ProvenanceMeta }) {
  if (!meta) return null;
  return (
    <p className="mt-1 font-mono text-[10px] leading-relaxed text-muted/70">
      {meta.sourceFile}
      {meta.txHash ? ` · ${shortHash(meta.txHash)}` : ""}
    </p>
  );
}

export function shortHash(hash: string): string {
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}
