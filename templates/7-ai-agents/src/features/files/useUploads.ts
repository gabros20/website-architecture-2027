import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { MOST } from "./kinds.ts";

export interface Upload {
  id: string;
  name: string;
  /** What went wrong, as a code. */
  failed?: string;
  ready?: boolean;
  /** Which scanned page it is at, such as 3/40. */
  at?: string;
}

async function send(id: string, file: File, how: { language: string; tell: (done: number, all: number) => void }) {
  // This line keeps the readers out of the server.
  if (import.meta.env.SSR) return;
  // Loaded with the first file. The readers behind it are bigger than the rest of the app.
  const { readFile } = await import("./read.ts");
  const body = JSON.stringify({ id, name: file.name, ...(await readFile(file, how)) });
  if (new Blob([body]).size > MOST) throw new Error("fileLong");
  const response = await fetch("/api/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  }).catch(() => {
    throw new Error("offline");
  });
  if (response.ok) return;
  const { code = "failed" } = (await response.json().catch(() => ({}))) as { code?: string };
  throw new Error(code);
}

/** Reads files in the browser and sends their text, one after the other. */
export function useUploads(onReady?: () => void) {
  const language = useRouter().options.context.locale;
  const [uploads, setUploads] = useState<Upload[]>([]);
  const change = (id: string, to: Partial<Upload>) =>
    setUploads((all) => all.map((u) => (u.id === id ? { ...u, ...to } : u)));

  async function add(files: Iterable<File>) {
    const added = [...files].map((file) => ({ file, id: crypto.randomUUID() }));
    setUploads((all) => [...all, ...added.map(({ id, file }) => ({ id, name: file.name }))]);
    for (const { id, file } of added)
      try {
        await send(id, file, { language, tell: (done, all) => change(id, { at: `${done}/${all}` }) });
        change(id, { ready: true });
        onReady?.();
      } catch (error) {
        change(id, { failed: error instanceof Error ? error.message : "failed" });
      }
  }
  return {
    uploads,
    add,
    leaveOut: (id: string) => setUploads((all) => all.filter((u) => u.id !== id)),
    /** Empties the list, or puts back what was in it. */
    set: (to: Upload[]) => setUploads(to),
    busy: uploads.some((u) => !u.ready && !u.failed),
  };
}
