"use client";

import { useState } from "react";

interface Props {
  text: string;
  label: string;
  /** What it says for two seconds. */
  done: string;
  className?: string;
}

/** A button that copies `text`. Its words come from outside, so every page can use it. */
export function Copy({ text, label, done, className = "button quiet small" }: Props) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No permission, or a page without https. The text stands on the page, and can be copied by hand.
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button type="button" className={className} onClick={() => void copy()}>
      {copied ? done : label}
    </button>
  );
}
