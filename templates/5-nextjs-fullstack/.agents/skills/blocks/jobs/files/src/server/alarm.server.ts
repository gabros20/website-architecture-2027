import { env } from "./env.server.ts";
import { sendMail } from "./mail.server.ts";

/** Tells the people who run this. Never put in what a visitor wrote: it is read in a chat, and stays there. */
export async function alarm(text: string) {
  console.error(`ALARM: ${text}`);
  await shout(text);
}

/** Sends a line to a chat, to an address, or to both. One of them is enough: the other may be what is broken. */
export async function shout(text: string) {
  const { ALARM_URL, ALARM_TO, SITE_URL } = env();
  const line = `${new URL(SITE_URL).host}: ${text}`;
  const ways: Promise<void>[] = [];
  if (ALARM_URL) ways.push(chat(ALARM_URL, line));
  if (ALARM_TO) ways.push(sendMail({ to: ALARM_TO, subject: line.split("\n")[0]!.slice(0, 150), text: line }));
  const failed = (await Promise.allSettled(ways)).filter((way) => way.status === "rejected");
  for (const { reason } of failed) console.error(reason);
  if (ways.length && failed.length === ways.length) throw new Error("The alarm reached nobody");
}

async function chat(url: string, text: string) {
  const answer = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!answer.ok) throw new Error(`ALARM_URL answered ${answer.status}`);
}
