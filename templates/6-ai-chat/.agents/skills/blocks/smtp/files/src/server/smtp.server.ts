import { createTransport } from "nodemailer";
import type { Mail } from "./mail.server.ts";

/** Sends one mail with SMTP, which every mail provider and every mail server speaks. `server` is MAIL_URL:
 * "smtps://user@mail.example", or "smtp://user@mail.example:587", and nothing is sent there without encryption either. */
export async function sendBySmtp(server: string, password: string, from: string, mail: Mail) {
  const { protocol, hostname, port, username } = new URL(server);
  const secure = protocol === "smtps:";
  const local = hostname === "localhost";
  const transport = createTransport({
    host: hostname,
    port: Number(port) || (secure ? 465 : 587),
    secure,
    requireTLS: !secure && !local,
    ...(username && { auth: { user: decodeURIComponent(username), pass: password } }),
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const { to, subject, text, replyTo, key, calendar } = mail;
  // SMTP has no key against sending twice. With the same id, most mailboxes show two copies as one.
  const messageId = key && `<${key}@${/@([^>\s]+)/.exec(from)?.[1] ?? hostname}>`;
  // One file with its method, not `icalEvent`: that one is in the mail twice, and Apple Mail shows both.
  const attachments = calendar && [
    {
      filename: "calendar.ics",
      content: calendar.file,
      contentType: `text/calendar; charset=utf-8; method=${calendar.method}`,
    },
  ];
  const envelope = { from: /<([^>]+)>/.exec(from)?.[1] ?? from, to };
  const signal = AbortSignal.timeout(10_000);
  const failed = await transport
    .sendMail({ from, to: { name: "", address: to }, envelope, subject, text, replyTo, messageId, attachments, signal })
    .then(
      () => null,
      (error: { code?: string; responseCode?: number }) => error,
    );
  transport.close();
  // The message of the error can name the person, and this ends up in the log.
  if (failed) throw new Error(`The mail server said ${failed.responseCode ?? failed.code ?? "no"}`);
}
