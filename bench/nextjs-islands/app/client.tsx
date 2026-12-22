"use client";
// The same two React parts as in the Astro template, and the theme button, which is a plain script there.
export { AddButton } from "../from-template/plan/AddButton.tsx";
export { PlanSummary } from "../from-template/plan/PlanSummary.tsx";

export function Theme({ label }: { label: string }) {
  return (
    <button
      className="button quiet"
      onClick={() => {
        const root = document.documentElement;
        const now = root.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
        root.dataset.theme = now === "dark" ? "light" : "dark";
        try {
          localStorage.setItem("theme", root.dataset.theme);
        } catch {}
      }}
    >
      {label}
    </button>
  );
}
