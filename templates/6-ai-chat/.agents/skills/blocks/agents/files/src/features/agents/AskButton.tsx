"use client";
import { type ReactNode, useState } from "react";

// The window comes from the service, so the build of this app must leave the address alone.
const load = (from = "/api/ai/chat.js") =>
  import(/* @vite-ignore */ /* turbopackIgnore: true */ from) as Promise<{ open: () => void }>;

/** Opens the chat window. Nothing of it loads before the click. */
export function AskButton({ children, away }: { children: ReactNode; away: string }) {
  const [isAway, setAway] = useState(false);
  const open = async () => {
    try {
      (await load()).open();
    } catch {
      setAway(true);
    }
  };
  return (
    <button type="button" className="button" onClick={() => void open()}>
      {isAway ? away : children}
    </button>
  );
}
