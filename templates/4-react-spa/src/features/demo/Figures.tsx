import { useEffect, useState } from "react";
import { number } from "../../words/index.ts";
import { useDemo } from "./words.ts";

/** What this visit cost, from the browser's own records. Empty until the page has loaded. */
export function Figures() {
  const [visit, setVisit] = useState<{ bytes?: number; paint?: number }>({});
  const words = useDemo().figures;

  useEffect(() => {
    const weigh = () => {
      const files = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const bytes = files.filter((f) => f.name.endsWith(".js")).reduce((sum, f) => sum + f.encodedBodySize, 0);
      setVisit((now) => ({ ...now, bytes }));
    };
    if (document.readyState === "complete") weigh();
    else addEventListener("load", weigh, { once: true });
    // The first paint is recorded when the browser has time for it, and on a busy computer that is after the load event.
    const paints = new PerformanceObserver((list) => {
      const paint = list.getEntriesByName("first-contentful-paint")[0];
      if (paint) setVisit((now) => ({ ...now, paint: Math.round(paint.startTime) }));
    });
    paints.observe({ type: "paint", buffered: true });
    return () => {
      removeEventListener("load", weigh);
      paints.disconnect();
    };
  }, []);

  return (
    <dl className="figures">
      {[
        [words.script, visit.bytes === undefined ? "…" : `${number(visit.bytes / 1024)} KB`],
        [words.paint, visit.paint === undefined ? "…" : `${number(visit.paint)} ms`],
        [words.files, "1"],
      ].map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
