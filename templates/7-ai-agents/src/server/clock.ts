import { serverFetch } from "nitro/app";

/** Every few seconds this server looks for answers that another one left behind, also right after its own start. Nitro
 * starts it with the server. On Vercel nothing runs between two visits, so there a cron calls the same address. */
export default function clock() {
  if (process.env.VERCEL) return;
  // Only this process needs to know it.
  process.env.CRON_SECRET ||= crypto.randomUUID();
  const headers = { Authorization: `Bearer ${process.env.CRON_SECRET}` };
  const look = () => serverFetch("/api/runs", { headers }).catch((error: unknown) => console.error(error));
  setInterval(() => void look(), 5_000).unref();
}
