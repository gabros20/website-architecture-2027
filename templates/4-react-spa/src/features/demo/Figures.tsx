import { useEffect, useState } from "react";

/** What this visit cost, from the browser's own records. Empty until the page has loaded. */
export function Figures() {
  const [visit, setVisit] = useState({ script: "…", paint: "…" });

  useEffect(() => {
    const measure = () => {
      const files = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const bytes = files.filter((f) => f.name.endsWith(".js")).reduce((sum, f) => sum + f.encodedBodySize, 0);
      const paint = performance.getEntriesByName("first-contentful-paint")[0];
      setVisit({
        script: `${(bytes / 1024).toFixed(0)} KB`,
        paint: paint ? `${Math.round(paint.startTime)} ms` : "…",
      });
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
        ["of JavaScript, measured in your browser", visit.script],
        ["until you saw something", visit.paint],
        ["HTML file for every address", "1"],
      ].map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
