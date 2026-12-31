/** Calls `ask` every `seconds` while somebody looks at the page, and at once when they come back to it. After a failure
 * it waits longer, up to five minutes, so a server in trouble gets less to do. Returns the way to stop. */
export function whileVisible(ask: () => unknown, seconds: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wait = seconds;
  let busy = false;
  let stopped = false;
  const looking = () => !stopped && document.visibilityState === "visible";

  async function run() {
    if (busy) return;
    busy = true;
    try {
      await ask();
      wait = seconds;
    } catch {
      wait = Math.max(seconds, Math.min(wait * 2, 300));
    }
    busy = false;
    plan();
  }
  function plan() {
    clearTimeout(timer);
    if (looking()) timer = setTimeout(() => void run(), wait * 1000);
  }
  const changed = () => {
    clearTimeout(timer);
    if (looking()) void run();
  };

  document.addEventListener("visibilitychange", changed);
  plan();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", changed);
  };
}
