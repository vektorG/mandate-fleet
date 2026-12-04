import {
  ArrowUpRight,
  Boxes,
  Braces,
  ClipboardCheck,
  Code2,
  ExternalLink,
  Github,
  GitPullRequestArrow,
  Landmark,
  PenLine,
  Send,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import { captured } from "../lib/captured";

const ARCHITECTURE = [
  {
    icon: PenLine,
    title: "Intent",
    body: "Agent proposes token, amount, recipient, deadline.",
    tag: "input",
  },
  {
    icon: ShieldCheck,
    title: "Mandate",
    body: "Owner-signed policy bounds the intent; EIP-712 signature is checked.",
    tag: "policy",
  },
  {
    icon: Braces,
    title: "Hardening",
    body: "Missing minHopPriceX36 floors are derived and injected — one field, nothing else.",
    tag: "calldata",
  },
  {
    icon: Workflow,
    title: "Verify ×8",
    body: "Same verifier module in the browser, CI, and the backend: fail-closed trace.",
    tag: "gate",
  },
  {
    icon: Send,
    title: "Broadcast",
    body: "Only an allowed verdict can leave the system; the console itself never sends.",
    tag: "chain",
  },
];

const ROADMAP = [
  {
    state: "shipped",
    title: "PATCH #2b",
    body: "Raw payload blocked, hardened payload executed, nine attacks recorded with expected codes.",
  },
  {
    state: "shipped",
    title: "ENS identity",
    body: "ENSIP-25 / 28 / 31 records live on Sepolia; AgentRegistry ownerOf read back.",
  },
  {
    state: "shipped",
    title: "Browser parity",
    body: "The UI imports src/browser.ts; a parity test proves identical verdicts to the backend.",
  },
  {
    state: "next",
    title: "More venues",
    body: "SwapRouter02 fallback is verified; next is a second router family and permit2 batch flows.",
  },
  {
    state: "next",
    title: "Policy registry",
    body: "Per-agent mandates stored as ENS records with revocation and rotation.",
  },
];

const TEAM = [
  {
    initials: "AE",
    role: "Agentic execution",
    body: "Universal Router calldata, Permit2 approvals, Sepolia evidence.",
  },
  {
    initials: "VP",
    role: "Verification & policy",
    body: "Eight-step trace, fail-closed reason codes, parity and provenance tests.",
  },
  {
    initials: "UI",
    role: "Interface & evidence",
    body: "Read-only console, live ENS reads, public deployment and build scan.",
  },
];

export function BelowFold() {
  return (
    <div className="mt-10 space-y-8 border-t border-line pt-8">
      <section>
        <div className="flex items-center gap-2">
          <Boxes size={14} strokeWidth={1.5} className="text-secondary" />
          <h2 className="text-[13px] font-semibold">Architecture</h2>
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
            one verifier, two runtimes
          </span>
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-5">
          {ARCHITECTURE.map((item, index) => (
            <div key={item.title} className="relative rounded-lg border border-line bg-panel p-3">
              <div className="flex items-center justify-between">
                <span className="flex h-6 w-6 items-center justify-center rounded border border-line bg-raised text-secondary">
                  <item.icon size={12} strokeWidth={1.5} />
                </span>
                <span className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-muted">
                  {item.tag}
                </span>
              </div>
              <p className="mt-2 text-[11.5px] font-medium text-primary">{item.title}</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-secondary">{item.body}</p>
              {index < ARCHITECTURE.length - 1 ? (
                <GitPullRequestArrow
                  size={12}
                  strokeWidth={1.5}
                  className="absolute -right-[9px] top-5 z-10 hidden text-muted md:block"
                />
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck size={14} strokeWidth={1.5} className="text-secondary" />
            <h2 className="text-[13px] font-semibold">Roadmap</h2>
          </div>
          <div className="mt-3 space-y-1.5">
            {ROADMAP.map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-lg border border-line bg-panel px-3 py-2"
              >
                <span
                  className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                    item.state === "shipped" ? "bg-accent" : "bg-warn"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <p className="text-[11.5px] font-medium text-primary">{item.title}</p>
                    <span className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-muted">
                      {item.state}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-secondary">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2">
            <Code2 size={14} strokeWidth={1.5} className="text-secondary" />
            <h2 className="text-[13px] font-semibold">Team</h2>
            <span className="font-mono text-[9px] text-muted">roles, not avatars</span>
          </div>
          <div className="mt-3 space-y-1.5">
            {TEAM.map((member) => (
              <div key={member.role} className="flex items-start gap-2.5 rounded-lg border border-line bg-panel px-3 py-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-raised font-mono text-[9px] text-secondary">
                  {member.initials}
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-primary">{member.role}</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-secondary">{member.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="flex items-center gap-2">
          <Landmark size={14} strokeWidth={1.5} className="text-secondary" />
          <h2 className="text-[13px] font-semibold">Links</h2>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Github,
              label: "Source",
              value: "github.com/vektorG/mandate-fleet",
              href: captured.links.github,
            },
            {
              icon: ExternalLink,
              label: "ENS app",
              value: captured.ens.names[0]?.name ?? "mfleet-alpha.eth",
              href: `https://sepolia.app.ens.domains/${captured.ens.names[0]?.name ?? ""}`,
            },
            {
              icon: Landmark,
              label: "AgentRegistry",
              value: captured.ens.agentRegistry.address,
              href: `https://sepolia.etherscan.io/address/${captured.ens.agentRegistry.address}`,
            },
            {
              icon: ShieldCheck,
              label: "Hardened swap",
              value: captured.hardened.txHash ?? "",
              href: captured.hardened.explorer ?? "#",
            },
          ].map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noreferrer"
              className="group rounded-lg border border-line bg-panel p-3 transition-colors hover:border-accent/40"
            >
              <div className="flex items-center justify-between">
                <link.icon size={13} strokeWidth={1.5} className="text-muted group-hover:text-secondary" />
                <ArrowUpRight size={11} strokeWidth={1.5} className="text-muted" />
              </div>
              <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                {link.label}
              </p>
              <p className="mt-0.5 truncate font-mono text-[10px] text-primary">{link.value}</p>
            </a>
          ))}
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
          MandateFleet · pre-sign guardrails · Sepolia 11155111
        </p>
        <p className="font-mono text-[9px] text-muted">
          read-only console · no keys · no signing · no broadcast
        </p>
      </footer>
    </div>
  );
}
