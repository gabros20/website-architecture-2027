# Mail through any server

The template sends mail with one HTTP request to Resend. SMTP is the way that every provider speaks, and so does a mail server of your own: Postmark, Amazon SES, Mailgun, Brevo, Scaleway, Stalwart, the mailbox of your domain.

- The same three settings: `MAIL_URL=smtps://user@mail.example` (or `smtp://user@mail.example:587`), `MAIL_KEY` is the password, `MAIL_FROM` the sender.
- Without encryption nothing is sent to another computer.
- Vercel and most hosts close port 25. Use 465 or 587.
- **SMTP can't promise that a mail goes out once.** After a lost answer the second try is a second mail, with the same `Message-ID`. Resend over HTTP remembers the key of a mail for 24 hours, so stay with it when that matters more than the choice.

## What is in it

| | |
| --- | --- |
| Pages | none |
| Settings | `MAIL_URL` |
| To call from your code | `sendBySmtp` |
| Tests | `src/server/smtp.test.ts` |

## Where it stops

- One mail goes to one address, as text. The calendar entry of [booking.md](booking.md) is the only file that it takes along.
- It doesn't hear about mails that came back. Look at your provider, or let it call you with [webhooks.md](webhooks.md).
- Thousands of newsletters need a service that is made for them, because a mailbox that sends so many is blocked.

## Build on it

- **HTML in a mail** is one more field in `Mail`, here and in the request to Resend. Keep the text beside it.
- **Keep:** the rest of the app calls `sendMail` and doesn't know which way it goes.

## The code

```ts title="src/server/smtp.server.ts"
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
```

```ts into="src/server/mail.server.ts" after='import { env } from "./env.server.ts";'
import { sendBySmtp } from "./smtp.server.ts";
```

```ts into="src/server/mail.server.ts" before="  const answer = await fetch(MAIL_URL, {"
  if (MAIL_URL.startsWith("smtp")) {
    await sendBySmtp(MAIL_URL, MAIL_KEY, MAIL_FROM!, { to, subject, text, replyTo, key, calendar });
    return;
  }
```

```sh into=".env.example"
# Another way for mail than Resend: smtps://user@mail.example, or smtp://user@mail.example:587. MAIL_KEY is its password.
MAIL_URL=
```

```json into="package.json"
{ "dependencies": { "nodemailer": "11.2.0" } }
```

```ts title="src/server/smtp.test.ts"
import { afterAll, beforeEach, expect, test } from "bun:test";
import { createServer, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { sendBySmtp } from "./smtp.server.ts";

let heard: string[] = [];
let refuses = false;
/** As much of a mail server as one mail needs. */
function talk(socket: Socket) {
  let inText = false;
  // A mail can come in several pieces, also in the middle of its end.
  let mail = "";
  const say = (line: string) => void socket.write(`${line}\r\n`);
  say("220 test");
  socket.on("error", () => {});
  socket.on("data", (data) => {
    const said = data.toString();
    heard.push(said);
    if (inText) {
      mail += said;
      if (!mail.endsWith("\r\n.\r\n")) return;
      inText = false;
      mail = "";
      say("250 taken");
    } else if (/^EHLO/i.test(said)) say("250-test\r\n250 AUTH PLAIN");
    else if (/^AUTH/i.test(said)) say("235 in");
    else if (/^RCPT/i.test(said) && refuses) say("550 no ada@example.com here");
    else if (/^DATA/i.test(said)) {
      inText = true;
      say("354 go on");
    } else if (/^QUIT/i.test(said)) socket.end("221 bye\r\n");
    else say("250 ok");
  });
}
const server = createServer(talk);
const { port } = await new Promise<AddressInfo>((ready) =>
  server.listen(0, "localhost", () => ready(server.address() as AddressInfo)),
);
beforeEach(() => {
  heard = [];
  refuses = false;
});
afterAll(() => void server.close());

const mail = { to: "ada@example.com", subject: "Hello", text: "How are you?", replyTo: "ben@example.com", key: "k1" };
const from = "Shop <shop@example.com>";
const send = (more = {}) => sendBySmtp(`smtp://shop@localhost:${port}`, "s3cret", from, { ...mail, ...more });

test("a mail goes out with its id and the address for an answer", async () => {
  await send();
  const all = heard.join("");
  expect(all).toContain("RCPT TO:<ada@example.com>");
  expect(all).toContain("Reply-To: ben@example.com");
  expect(all).toContain("Message-ID: <k1@example.com>");
  expect(all).toContain("How are you?");
});

test("a line break can't smuggle in a second line of the head", async () => {
  await send({ subject: "Hello\r\nBcc: eve@example.com" });
  expect(heard.join("")).not.toMatch(/^Bcc:/m);
  expect(heard.join("")).not.toContain("RCPT TO:<eve@");
});

test("an entry for the calendar is one file that says what to do with it", async () => {
  await send({ calendar: { method: "CANCEL", file: "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n" } });
  const all = heard.join("");
  expect(all).toMatch(/^Content-Type: text\/calendar; charset=utf-8; method=CANCEL/m);
  expect(all.match(/filename=/g)).toHaveLength(1);
});

test("a refusal is an error that names nobody", async () => {
  refuses = true;
  const error = await send().catch((e: unknown) => String(e));
  expect(error).toContain("550");
  expect(error).not.toContain("ada");
});

test("without encryption nothing is sent to another computer", async () => {
  const other = sendBySmtp(`smtp://shop@127.0.0.1:${port}`, "s3cret", from, mail);
  await expect(other).rejects.toThrow("The mail server said");
  expect(heard.join("")).not.toContain("AUTH PLAIN");
});
```

It uses [Nodemailer](https://nodemailer.com), which has no dependencies but gets a security release every few days, mostly for reading addresses and connection addresses. This code gives it neither to read. Keep it up to date all the same.
