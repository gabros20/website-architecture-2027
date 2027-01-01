/** After so long a look counts as lost. What it did goes on, and two at once do no harm: a job is taken by one. */
const LOST = 5 * 60_000;

/** Looks for jobs every five seconds, on a server that stays on. Vercel runs nothing between two visits: there a
 * schedule calls the same address, see vercel.json. */
export function startClock(call: (path: string, init: RequestInit) => Promise<Response>) {
  if (process.env.VERCEL) {
    if (!process.env.CRON_SECRET) throw new Error("Missing or wrong settings: CRON_SECRET");
    return;
  }
  // When nobody else calls, only this process needs to know it.
  process.env.CRON_SECRET ||= crypto.randomUUID();
  const headers = { authorization: `Bearer ${process.env.CRON_SECRET}` };
  let busy = 0;
  const look = async () => {
    const now = Date.now();
    if (now - busy < LOST) return;
    if (busy) console.error(new Error("A look for jobs never came back"));
    busy = now;
    // 503 says that a job is late, and the alarm has told that already.
    await call("/api/jobs", { headers }).catch((error: unknown) => console.error(error));
    if (busy === now) busy = 0;
  };
  setInterval(() => void look(), 5_000).unref();
}
