import { useEffect, useMemo, useRef, useState } from "react";

type Parts = { numbers: number[]; separators: string[] };

function parse(text: string): Parts | null {
  const tokens = text.match(/\d+/g);
  if (tokens === null || tokens.length === 0) return null;
  const numbers = tokens.map((token) => Number.parseInt(token, 10));
  const separators: string[] = [];
  let cursor = 0;
  for (const token of tokens) {
    const at = text.indexOf(token, cursor);
    separators.push(text.slice(cursor, at));
    cursor = at + token.length;
  }
  separators.push(text.slice(cursor));
  return { numbers, separators };
}

function render(parts: Parts, values: number[]): string {
  let out = parts.separators[0] ?? "";
  values.forEach((value, index) => {
    out += `${value}${parts.separators[index + 1] ?? ""}`;
  });
  return out;
}

/**
 * Counts a stat up once, the first time it enters the viewport. The final value
 * is the initial text, so the number is never hidden while JavaScript loads.
 */
export function CountUp({ text, duration = 900 }: { text: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(text);
  const parts = useMemo(() => parse(text), [text]);

  useEffect(() => {
    const node = ref.current;
    if (node === null || parts === null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let started = false;

    const run = () => {
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(
          render(
            parts,
            parts.numbers.map((value) => Math.round(value * eased)),
          ),
        );
        if (progress < 1) frame = window.requestAnimationFrame(tick);
      };
      frame = window.requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry !== undefined && entry.isIntersecting && !started) {
          started = true;
          observer.disconnect();
          run();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(node);

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [parts, duration]);

  return (
    <span ref={ref} className="tabular-nums">
      {display}
    </span>
  );
}
