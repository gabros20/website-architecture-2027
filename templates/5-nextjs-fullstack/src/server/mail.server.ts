import { env } from "./env.server.ts";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  /** Where an answer goes, when not to MAIL_FROM. */
  replyTo?: string | undefined;
  /** The same mail with the same key goes out once, also when it is sent again after a crash. */
  key?: string;
  /** An entry for the calendar of whoever gets it, see lib/ics.ts. */
  calendar?: { method: "REQUEST" | "CANCEL"; file: string } | undefined;
}

/** Whether mail can be sent. Without it nobody confirms an address, and there is no way back from a lost password. */
export const mailWorks = () => !!env().MAIL_KEY || process.env.NODE_ENV !== "production";

/** Sends one mail through Resend. For another service change the request here, nothing else knows about it. */
export async function sendMail({ to, subject, text, replyTo, key, calendar }: Mail) {
  const { MAIL_KEY, MAIL_FROM, MAIL_URL = "https://api.resend.com/emails" } = env();
  if (!MAIL_KEY) {
    // Never in production: the links in these mails open accounts, and logs are read by many.
    if (process.env.NODE_ENV === "production") throw new Error("MAIL_KEY is missing");
    // Development: the mail is in the terminal.
    console.info(`\n── mail to ${to}${replyTo ? `, answers to ${replyTo}` : ""}\n${subject}\n\n${text}\n──\n`);
    return;
  }
  const answer = await fetch(MAIL_URL, {
    method: "POST",
    // Resend refuses requests that don't say who they are.
    headers: {
      authorization: `Bearer ${MAIL_KEY}`,
      "content-type": "application/json",
      "user-agent": "site/1.0",
      ...(key && { "idempotency-key": key }),
    },
    body: JSON.stringify({
      from: MAIL_FROM,
      to,
      subject,
      text,
      reply_to: replyTo,
      attachments: calendar && [
        {
          filename: "calendar.ics",
          content: Buffer.from(calendar.file).toString("base64"),
          content_type: `text/calendar; charset=utf-8; method=${calendar.method}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!answer.ok) throw new Error(await refusal(answer));
}

/** What the log keeps of a refusal. Resend has a word for each reason, like "daily_quota_exceeded". The sentence beside
 * it can name the person, so it stays out. */
export async function refusal(answer: Response) {
  const said = (await answer.json().catch(() => null)) as { name?: unknown } | null;
  const reason = typeof said?.name === "string" && /^[a-z_]{1,40}$/.test(said.name) ? ` (${said.name})` : "";
  return `The mail service answered ${answer.status}${reason}`;
}
