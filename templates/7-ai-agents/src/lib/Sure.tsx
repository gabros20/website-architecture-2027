"use client";

import { useId, useState, type ReactNode } from "react";
import { focus } from "./focus.ts";

interface SureProps {
  /** The question, and its two answers. Yes is also what the button says at first. */
  ask: string;
  yes: string;
  no: string;
  /** What the button says at first, when "yes" would be too little. */
  open?: string;
  /** How it looks at first. */
  className?: string;
  /** For screen readers: what would be gone. */
  label?: string;
  off: boolean;
  run: () => unknown;
  /** What stands beside the button until it asks. */
  children?: ReactNode;
}

/** A button for what nobody can take back. It asks first, in its own place. */
export function Sure({ ask, yes, no, open = yes, className = "button quiet", label, off, run, children }: SureProps) {
  const [step, setStep] = useState<"start" | "asks" | "back">("start");
  const id = useId();
  if (step === "asks")
    return (
      <>
        <span id={id}>{ask}</span>
        <button type="button" className="button" disabled={off} aria-describedby={id} onClick={() => void run()}>
          {yes}
        </button>
        {/* The answer that changes nothing has the focus, so a second Enter deletes nothing. */}
        <button
          ref={focus}
          type="button"
          className="button quiet"
          aria-describedby={id}
          onClick={() => setStep("back")}
        >
          {no}
        </button>
      </>
    );
  return (
    <>
      {children}
      <button
        ref={step === "back" ? focus : undefined}
        type="button"
        className={className}
        disabled={off}
        aria-label={label}
        onClick={() => setStep("asks")}
      >
        {open}
      </button>
    </>
  );
}
