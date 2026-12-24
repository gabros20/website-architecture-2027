import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { problem, useWords } from "../words/index.ts";
import { Progress } from "./Progress.tsx";
import { useReady } from "./ready.ts";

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
  async function change(run: () => Promise<unknown>) {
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
    <p className="notice danger" role="alert">
      {problem(words, failed)}
    </p>
  ) : null;
  return { change, off: !useReady() || busy, wrong, fail: setFailed };
}
