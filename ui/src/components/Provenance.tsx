import { useState } from "react";
import { ExternalLink, Archive, FlaskConical, Copy, Check } from "lucide-react";
import type { ProvenanceMeta } from "../lib/captured";

export type ProvKind = "LIVE" | "RECORDED" | "SIMULATED";

const STYLES: Record<ProvKind, string> = {
  LIVE: "border-passed/50 text-passed bg-passed/10",
  RECORDED: "border-active/50 text-active bg-active/10",
  SIMULATED: "border-dashed border-line text-secondary bg-surface-2",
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
  const Icon = kind === "LIVE" ? ExternalLink : kind === "RECORDED" ? Archive : FlaskConical;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${STYLES[kind]}`}
      title={title ?? label}
    >
      <Icon size={10} strokeWidth={1.5} />
      {kind === "LIVE" ? "REAL" : kind}
    </span>
  );
}

export function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={value}
      aria-label={`Copy ${value}`}
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1200);
        });
      }}
      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-field text-muted transition-colors hover:text-primary"
    >
      {copied ? <Check size={10} strokeWidth={2} /> : <Copy size={10} strokeWidth={1.5} />}
    </button>
  );
}

export function SourceLine({ meta }: { meta?: ProvenanceMeta }) {
  if (!meta) return null;
  return (
    <p className="mt-1 flex items-center gap-1 font-mono text-[10px] leading-relaxed text-muted">
      <span className="min-w-0 truncate">
        {meta.sourceFile}
        {meta.txHash ? ` · ${shortHash(meta.txHash)}` : ""}
      </span>
      {meta.txHash ? (
        <>
          <span title={meta.txHash} className="sr-only">
            {meta.txHash}
          </span>
          <CopyButton value={meta.txHash} />
        </>
      ) : null}
    </p>
  );
}

export function shortHash(hash: string): string {
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}
