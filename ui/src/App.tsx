import { useEffect, useState } from "react";
import { Header, type TabId } from "./components/Header";
import { Guardrail } from "./components/Guardrail";
import { Fleet } from "./components/Fleet";
import { Evidence } from "./components/Evidence";
import { BelowFold } from "./components/BelowFold";
import { publicClient } from "./lib/ens";

const TABS: TabId[] = ["guardrail", "fleet", "evidence"];

function initialTab(): TabId {
  const hash = window.location.hash.replace("#", "") as TabId;
  return TABS.includes(hash) ? hash : "guardrail";
}

export function App() {
  const [tab, setTab] = useState<TabId>(initialTab);
  const [rpc, setRpc] = useState<"checking" | "up" | "down">("checking");

  useEffect(() => {
    let cancelled = false;
    publicClient
      .getChainId()
      .then((chainId) => {
        if (!cancelled) setRpc(chainId === 11155111 ? "up" : "down");
      })
      .catch(() => {
        if (!cancelled) setRpc("down");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const changeTab = (next: TabId) => {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen">
      <Header tab={tab} onTab={changeTab} rpc={rpc} />
      <main className="mx-auto w-full max-w-[1240px] px-5 pb-16 pt-8 sm:px-8">
        <div className="relative mx-auto w-full max-w-[1160px]">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 hidden w-px border-l border-dashed border-white/[0.06] sm:block"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 hidden w-px border-l border-dashed border-white/[0.06] sm:block"
          />
          <div key={tab} className="animate-fade-up">
            {tab === "guardrail" ? <Guardrail /> : null}
            {tab === "fleet" ? <Fleet /> : null}
            {tab === "evidence" ? <Evidence /> : null}
          </div>
          <BelowFold />
        </div>
      </main>
    </div>
  );
}
