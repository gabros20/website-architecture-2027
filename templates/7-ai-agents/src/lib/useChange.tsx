import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { problem, useWords } from "../words/index.ts";
import { focusPage } from "./focus.ts";
import { Progress } from "./Progress.tsx";
import { useReady } from "./ready.ts";

/** Nothing on the page has the focus. */
const isNowhere = () => document.activeElement === document.body;

/** A long form has its error above the part that is in view. */
const show = (here: HTMLElement | null) => here?.scrollIntoView({ block: "nearest" });

/**
 * For buttons and forms that change something on the server. `change` runs one, shows the new state of the page and
 * says whether it worked. `off` is for `disabled`, and `wrong` shows that it is still
 * running, or what went wrong.
 */
export function useChange() {
  const router = useRouter();
  const words = useWords();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  // A button loses the focus when it is switched off, so it gets it back. When it goes with what was deleted, now or with
  // the next data, the page goes on from its top.
  const from = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!busy && isNowhere() && from.current?.isConnected) from.current.focus();
  }, [busy]);
  useEffect(() => {
    if (busy || !from.current || from.current.isConnected) return;
    if (isNowhere()) focusPage();
    from.current = null;
  });
  useEffect(
    () => () => {
      if (from.current && isNowhere()) focusPage();
    },
    [],
  );
  async function change(run: () => Promise<unknown>) {
    from.current = isNowhere() ? null : (document.activeElement as HTMLElement);
    setBusy(true);
    setFailed(null);
    try {
      await run();
      await router.invalidate();
      return true;
    } catch (error) {
      setFailed(error);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const wrong = busy ? (
    <Progress />
  ) : failed ? (
    <p className="notice danger" role="alert" ref={show}>
      {problem(words, failed)}
    </p>
  ) : null;
  return { change, off: !useReady() || busy, wrong, fail: setFailed };
}
