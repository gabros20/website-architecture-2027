import { useEffect, useState } from "react";
import { number } from "../../lib/words/index.ts";
import { useDemo } from "./words.ts";

/** What this visit cost, from the browser's own records. Empty until the page has loaded. */
export function Figures() {
  const [visit, setVisit] = useState<{ bytes?: number; paint?: number }>({});
  const words = useDemo().figures;

  useEffect(() => {
    const measure = () => {
      const files = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const bytes = files.filter((f) => f.name.endsWith(".js")).reduce((sum, f) => sum + f.encodedBodySize, 0);
      const paint = performance.getEntriesByName("first-contentful-paint")[0];
      setVisit({ bytes, ...(paint && { paint: Math.round(paint.startTime) }) });
    };
    // The first paint is recorded a moment after the load event.
    const later = () => setTimeout(measure, 300);
    if (document.readyState === "complete") later();
    else addEventListener("load", later, { once: true });
    return () => removeEventListener("load", later);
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
