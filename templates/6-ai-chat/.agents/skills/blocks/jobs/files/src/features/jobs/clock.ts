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
  let busy = false;
  const look = async () => {
    if (busy) return;
    busy = true;
    // 503 says that a job is late, and the alarm has told that already.
    await call("/api/jobs", { headers }).catch((error: unknown) => console.error(error));
    busy = false;
  };
  setInterval(() => void look(), 5_000).unref();
}
