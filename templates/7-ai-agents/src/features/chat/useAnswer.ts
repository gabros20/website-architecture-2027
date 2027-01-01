import { useCallback, useEffect, useRef, useState } from "react";
import { readEvents } from "../../lib/sse.ts";
import { addPart, type Part } from "./part.ts";
import type { Turn } from "./view.ts";

/** How often a lost connection is tried again before the page says so. */
const TRIES = 6;

const nothing = () => {};

/** It is being made, by the assistant or by its helpers. */
const isBusy = (turn?: Turn) => turn?.status === "working" || turn?.status === "away";

/** Something else instead of a yes or no: what waited for it is over. */
const over = (turn: Turn): Turn => (turn.status === "waiting" ? { ...turn, status: "stopped" } : turn);

/**
 * The turns of a conversation, and a way to ask. One that is still being answered continues by itself: after a reload,
 * a lost connection, or on another device.
 */
export function useAnswer(threadId: string, saved: Turn[], onEnd: () => void) {
  const [turns, setTurns] = useState(saved);
  /** The answer that was being made when the page opened. */
  const [open] = useState(() => saved.findLast((turn) => isBusy(turn))?.id);
  const [failed, setFailed] = useState<string | null>(null);
  const reading = useRef<AbortController | null>(null);
  /** The server has the newest question, or has refused it. */
  const begun = useRef<Promise<unknown>>(Promise.resolve());

  /** Reads one answer to its end. When the connection breaks it starts again from the beginning of the answer. Until the
   * server has said anything, `first` is what is tried again. */
  const read = useCallback(async (id: string, first: () => Promise<Response>, onTaken?: () => void) => {
    const change = (to: (turn: Turn) => Turn) =>
      setTurns((all) => all.map((turn) => (turn.id === id ? to(turn) : turn)));
    const stop = (reading.current = new AbortController());
    const again = () => fetch(`/api/chat?run=${id}`, { signal: stop.signal });
    let taken = false;
    for (let tries = 0; tries <= TRIES; tries++) {
      let [ended, away] = [false, false];
      try {
        const response = await (taken ? again() : first());
        if (!response.ok) {
          const { code } = (await response.json().catch(() => ({}))) as { code?: string };
          // Our own answer about this question. Trying again would not change it.
          if (code) {
            change((turn) => ({ ...turn, status: "interrupted" }));
            return code;
          }
          throw new Error("failed");
        }
        taken = true;
        onTaken?.();
        change((turn) => ({ ...turn, parts: [] }));
        for await (const part of readEvents<Part>(response)) {
          if (stop.signal.aborted) return null;
          // The server is there. When it stops in the middle, the answer goes on within a minute.
          tries = 0;
          // While its helpers work the answer has no end. The next connection hears how it goes on.
          if (part.type === "end") [ended, away] = [part.status !== "away", part.status === "away"];
          change((turn) =>
            part.type === "end" ? { ...turn, status: part.status } : { ...turn, parts: addPart([...turn.parts], part) },
          );
        }
      } catch {
        if (stop.signal.aborted) return null;
      }
      if (ended) return null;
      if (away) continue;
      await new Promise((done) => setTimeout(done, 500 * 2 ** tries));
      if (stop.signal.aborted) return null;
    }
    change((turn) => ({ ...turn, status: "interrupted" }));
    return "offline";
  }, []);

  /** After a yes or a no the answer goes on. */
  const goOn = async (id: string) => {
    setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, status: "working" } : turn)));
    setFailed(await read(id, () => fetch(`/api/chat?run=${id}`)));
    onEnd();
  };

  // Another page of the app, or another conversation: stop listening. The answer is made to its end anyway.
  useEffect(() => {
    async function listen(id: string) {
      setFailed(await read(id, () => fetch(`/api/chat?run=${id}`)));
      onEnd();
    }
    if (open) void listen(open);
    return () => reading.current?.abort();
  }, [open, read, onEnd]);

  const send = async (text: string, model?: string, files: { id: string; name: string }[] = []) => {
    const id = crypto.randomUUID();
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setFailed(null);
    setTurns((all) => [
      ...all.map(over),
      { id, question: text, files: files.map((f) => f.name), parts: [], status: "working" },
    ]);
    const body = JSON.stringify({ id, threadId, text, model, zone, files: files.map((f) => f.id) });
    // With the same id it starts nothing twice, so a question that got lost is sent again.
    const post = () => fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    let taken = false;
    let arrived = nothing;
    begun.current = new Promise<void>((done) => (arrived = done));
    const code = await read(id, post, () => {
      taken = true;
      arrived();
    });
    arrived();
    if (code && !taken) setTurns((all) => all.filter((turn) => turn.id !== id));
    setFailed(code);
    onEnd();
    // Once the server has the question, it stays in the conversation, even if its answer can't be read now.
    return taken || !code;
  };

  return { turns, failed, send, begun, goOn, busy: isBusy(turns.at(-1)) };
}
