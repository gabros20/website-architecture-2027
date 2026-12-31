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

- One mail goes to one address, as text. The calendar entry of [booking](../booking/README.md) is the only file that it takes along.
- It doesn't hear about mails that came back. Look at your provider, or let it call you with [webhooks](../webhooks/README.md).
- Thousands of newsletters need a service that is made for them, because a mailbox that sends so many is blocked.

## Build on it

- **HTML in a mail** is one more field in `Mail`, here and in the request to Resend. Keep the text beside it.
- It uses [Nodemailer](https://nodemailer.com), which has no dependencies but gets a security release every few days, mostly for reading addresses and connection addresses. This code gives it neither to read. Keep it up to date all the same.
- **Keep:** the rest of the app calls `sendMail` and doesn't know which way it goes.

## In your files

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
