import { useEffect, useState } from "react";
import { useWords } from "../../words/index.ts";

/** What this visit cost, from the browser's own records. Empty until the page has loaded. */
export function Figures({ machines, booked }: { machines: number; booked: number }) {
  const { figures } = useWords().home;
  const [visit, setVisit] = useState({ script: "", wait: "" });

  useEffect(() => {
    const measure = () => {
      const files = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const bytes = files.filter((f) => f.name.endsWith(".js")).reduce((sum, f) => sum + f.encodedBodySize, 0);
      const [page] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
      setVisit({
        script: `${(bytes / 1024).toFixed(0)} KB`,
        wait: page ? `${Math.max(1, Math.round(page.responseStart - page.requestStart))} ms` : "",
      });
    };
    if (document.readyState === "complete") measure();
    else addEventListener("load", measure, { once: true });
    return () => removeEventListener("load", measure);
  }, []);

  return (
    <dl className="figures">
      {[
        [figures.script, visit.script],
        [figures.wait, visit.wait],
        [figures.machines, machines],
        [figures.booked, booked],
      ].map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value === "" ? "…" : value}</dd>
        </div>
      ))}
    </dl>
  );
}
