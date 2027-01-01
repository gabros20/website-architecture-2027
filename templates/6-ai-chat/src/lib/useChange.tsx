"use client";

import { useEffect, useRef, useState } from "react";
import { useProblem } from "../words/client.tsx";
import { focusPage } from "./focus.ts";
import { Progress } from "./Progress.tsx";
import { useReady } from "./ready.ts";
import { type Run, useCall } from "./useCall.ts";

/** Nothing on the page has the focus. */
const isNowhere = () => document.activeElement === document.body;

/** A long form has its error above the part that is in view. */
const show = (here: HTMLElement | null) => here?.scrollIntoView({ block: "nearest" });

/**
 * For buttons and forms that change something on the server. `change` runs one, shows the new state of the page and
 * says whether it worked. `off` is for `disabled`, and `wrong` shows that it is still
 * running, or what went wrong. With `leaves` another page follows, and until it is there nothing can be pressed.
 */
export function useChange() {
  const call = useCall();
  const say = useProblem();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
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
  async function change(run: Run, { leaves = false } = {}) {
    from.current = isNowhere() ? null : (document.activeElement as HTMLElement);
    setBusy(true);
    setFailed(null);
    const problem = await call(run, { leaves });
    setFailed(problem);
    if (problem || !leaves) setBusy(false);
    return !problem;
  }
  const wrong = busy ? (
    <Progress />
  ) : failed ? (
    <p className="notice danger" role="alert" ref={show}>
      {say(failed)}
    </p>
  ) : null;
  return { change, off: !useReady() || busy, wrong, fail: setFailed };
}
