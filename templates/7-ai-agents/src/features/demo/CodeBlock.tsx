import { highlight } from "./highlight.ts";

/** A piece of code in colour. It scrolls sideways, so the keyboard can reach it. */
export const CodeBlock = ({ label, source }: { label: string; source: string }) => (
  <pre className="code" role="region" tabIndex={0} aria-label={label} lang="en">
    {highlight(source).map(({ kind, text, at }) => (
      <span key={at} className={kind || undefined}>
        {text}
      </span>
    ))}
  </pre>
);
