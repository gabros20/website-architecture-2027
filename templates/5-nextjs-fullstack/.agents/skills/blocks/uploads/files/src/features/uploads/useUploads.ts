import { useEffect, useRef, useState } from "react";
import { useCall } from "../../lib/useCall.ts";
import { dropUpload, keepUpload, startUpload } from "./actions.ts";
import { Upload } from "./input.ts";
import { send } from "./send.ts";

export interface Sending {
  key: string;
  file: File;
  /** From 0 to 1. Null: it waits for the ones before it. */
  share: number | null;
  /** Its number at the server, once it has one. */
  id?: string;
  /** The code of what went wrong. Then it can go again. */
  failed?: string;
}

/**
 * Files on their way: one after another, each can be stopped and sent again. The server hears of a file before it is
 * sent, and looks at it in the store afterwards, so nothing counts because a browser says so.
 */
export function useUploads() {
  const call = useCall();
  const [files, setFiles] = useState<Sending[]>([]);
  const queue = useRef(Promise.resolve());
  const stops = useRef(new Map<string, AbortController>());
  const change = (key: string, to: Partial<Sending>) =>
    setFiles((all) => all.map((one) => (one.key === key ? { ...one, ...to } : one)));
  const leaveOut = (key: string) => setFiles((all) => all.filter((one) => one.key !== key));

  const drop = (id: string) => void call(() => dropUpload({ id }));
  async function go({ key, file, id }: Sending, { signal }: AbortController) {
    if (signal.aborted) return;
    change(key, { share: 0 });
    let problem: string | null = null;
    try {
      // Perhaps it arrived, and only the answer got lost. Sent again it would be there twice.
      if (id) problem = await call(() => keepUpload({ id: id! }));
      if (!id || problem === "uploadLost") {
        if (id) drop(id);
        let url = "";
        const said = Upload.safeParse({ name: file.name, type: file.type, size: file.size });
        if (!said.success) throw new Error(said.error.issues[0]!.message);
        // Nothing on the page changes yet, so it isn't asked for again.
        problem = await call(() => startUpload(said.data), { leaves: true, got: (to) => ({ id, url } = to) });
        if (!problem) {
          await send(url, file, signal, (share) => change(key, { share }));
          problem = await call(() => keepUpload({ id: id! }));
        }
      }
    } catch (error) {
      problem = (error as Error).message;
    }
    if (signal.aborted && id) drop(id);
    if (!problem || signal.aborted) return leaveOut(key);
    return change(key, { failed: problem, ...(id && { id }) });
  }
  function start(sending: Sending) {
    const stop = new AbortController();
    stops.current.set(sending.key, stop);
    queue.current = queue.current.then(() => go(sending, stop));
  }

  const isBusy = files.some((one) => !one.failed);
  useEffect(() => {
    if (!isBusy) return undefined;
    // The browser asks whether they really want to go.
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, [isBusy]);
  useEffect(() => {
    const all = stops.current;
    return () => all.forEach((one) => one.abort());
  }, []);

  return {
    files,
    add: (chosen: Iterable<File>) => {
      const more = [...chosen].map((file) => ({ key: crypto.randomUUID(), file, share: null }));
      setFiles((all) => [...all, ...more]);
      more.forEach(start);
    },
    again: (sending: Sending) => {
      const { failed: _, ...rest } = { ...sending, share: null };
      setFiles((all) => all.map((one) => (one.key === sending.key ? rest : one)));
      start(rest);
    },
    /** Stops it, or takes one away that failed. */
    stop: (key: string) => {
      stops.current.get(key)?.abort();
      // What came halfway keeps its place for a day, unless we say that it isn't coming.
      const { failed, id } = files.find((one) => one.key === key) ?? {};
      if (failed && id) drop(id);
      leaveOut(key);
    },
  };
}
