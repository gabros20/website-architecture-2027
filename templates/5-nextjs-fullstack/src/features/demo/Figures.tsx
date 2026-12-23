"use client";

import { useEffect, useState } from "react";
import type { Words } from "../../words/index.ts";

/** What this visit cost, from the browser's own records. Empty until the page has loaded. */
type Props = { t: Words["home"]["figures"]; machines: number; booked: number };

export function Figures({ t, machines, booked }: Props) {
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
        [t.script, visit.script],
        [t.wait, visit.wait],
        [t.machines, machines],
        [t.booked, booked],
      ].map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value === "" ? "…" : value}</dd>
        </div>
      ))}
    </dl>
  );
}
