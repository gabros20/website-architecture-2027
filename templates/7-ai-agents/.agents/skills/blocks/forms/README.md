# Forms that anybody may send

A contact page, a booking request, a newsletter sign-up: a message from somebody without an account, that must not get lost. This brings the page `/contact`, the mail about each message, and `/inbox`, where staff read what came in.

- **The message is saved first, and its mail is planned in the same transaction.** When the mail service is down the visitor notices nothing, and the mail goes out later ([jobs](../jobs/README.md)).
- **It works without scripts.** A plain HTML form with `action="/api/forms/contact"` is enough. The visitor comes back to the same page at `#sent` or `#unsent`.
- **Nothing is thrown away for looking like spam.** Filled traps, many links and floods wait on a shelf in `/inbox`, and one mail a day says so. Every rule is wrong sometimes, and nobody would notice.
- **The visitor gets no copy.** Anybody could type the address of a stranger and write to them through you.
- The mail goes to `FORM_TO` and an answer to it goes to the visitor. Neither comes from the browser.
- One visitor sends five messages in ten minutes, one form 60 in an hour. The numbers are in `answer.server.ts` and `store.server.ts`.
- Messages are deleted after a year, the shelf after 30 days, and staff can delete one at once. Say the same in your privacy notice.

## One app for the forms of many websites

A static website has nobody who could take a message. This app can do that for all of yours: each website is a line in `features/forms/sites.ts`, with its address, who gets its messages, in which language and for how many days they stay. Its forms have any fields you like:

```html
<form action="https://forms.example.com/api/forms/acme.contact" method="post">
  <input type="hidden" name="_back" value="/contact" />
  <p hidden><label>Leave this field empty <input name="website" tabindex="-1" autocomplete="off" /></label></p>
  <label>Your email <input name="email" type="email" required maxlength="200" /></label>
  <label>Your message <textarea name="message" required maxlength="5000"></textarea></label>
  <button>Send</button>
</form>
<p id="sent">Thank you, your message has arrived.</p>
<p id="unsent">That didn't work. Please try again in a few minutes.</p>
<style>
  #sent:not(:target), #unsent:not(:target) { display: none; }
</style>
```

- `_back` is the path of the page. Browsers tell another website only the domain. It never leads anywhere but to the website in `sites.ts`.
- **The name before the dot chooses who gets the mail.** Nothing that a browser sends can change that.
- A website with a content policy has to allow it: `form-action 'self' https://forms.example.com`. In the static templates that is `"csp": { "form-action": "https://forms.example.com" }` in the `hosting` part of `package.json`.
- With a script, send `Accept: application/json` and you get the problem as a code. Without the header the visitor comes back to `#sent` or `#unsent`.
- The owner of the website gets the mails and needs no account. `/inbox` shows the messages of all websites, so it is for your own staff only.
- Limits count for a website with all its forms, so a flood in one doesn't stop the others.
- **Let the browser send the form straight to this app.** When the server of the website passes it on, all its visitors look like one, and the sixth message in ten minutes is refused.

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](../jobs/README.md), [limits](../limits/README.md), [staff](../staff/README.md) |
| Pages | `/contact`, `/inbox` (signed in) |
| Addresses | `/api/forms/<name>` |
| Tables | `messages` |
| Settings | `FORM_TO` |
| To call from your code | `inbox`, `receive`, `release`, `remove` |
| Adds itself to | `server/jobs.ts`, `server/keep.ts` |
| Tests | `src/features/forms/forms.test.ts`, `tests/e2e/forms.spec.ts` |

## Where it stops

- The page is not linked yet: put it where your visitors look for it. Whoever reads `/inbox` needs a row in `staff`, see [staff](../staff/README.md).
- It takes text. For files add [uploads](../uploads/README.md).
- `/inbox` shows the last 200 that arrived and the last 200 on the shelf, without a search, a status or an answer. You answer from your mailbox.
- Another website is a line in a file, so adding one is a release.
- There is no puzzle against robots. When real spam gets through all of this, add a challenge that you host yourself, such as [ALTCHA](https://github.com/altcha-org/altcha): put its result into `suspicion`, so a wrong answer means the shelf and not a lost message.

## While a page is open

- **The answer got lost, or there is no connection:** the text stays in the form, and the same words on the same day are one message.
- **A colleague was faster in the inbox:** the message is gone from the list, and nothing is mailed twice.

## Build on it

- **Another form** is a line in `form.ts` and its fields on a page. Give it an `email` field, for the answer.
- **Into a CRM or a chat too:** a job of your own beside `formMail`, planned with `later` in the same transaction in `receive`. Then nothing gets lost when that service is down.
- **A newsletter** needs proof: [agreed](../agreed/README.md).
- **A status or an answer in `/inbox`** is a column in `messages`, an `act` in `Move` and a button in `Inbox.tsx`.
- **Keep:** no mail to an address that somebody typed, and no address of a receiver from the browser.

## In your files

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { formProblems, forms } from "./forms.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  forms,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...formProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { formProblems, forms } from "./forms.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  forms,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...formProblems,
```

```ts into="src/start.ts" before='  const from = request.headers.get("sec-fetch-site");' only="tanstack"
  // Forms never look at who is signed in, and some come from other websites: see features/forms/sites.ts.
  if (new URL(request.url).pathname.startsWith("/api/forms/")) return next();
```

```ts into="src/proxy.ts" before="  // A form on another site can't change anything here." only="nextjs"
  // Forms never look at who is signed in, and some come from other websites: see features/forms/sites.ts.
  if (request.nextUrl.pathname.startsWith("/api/forms/")) return NextResponse.next();
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "../features/forms/forms.css";
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "./open-form.css";
```

```ts into="src/routes/sitemap[.]xml.ts" after='sitemap(["/"' only="tanstack"
, "/contact"
```

```ts into="src/app/sitemap.ts" after='const pages = ["/"' only="nextjs"
, "/contact"
```

```json into="package.json"
{
  "config": {
    "pages": ["/contact", "/hu/contact"],
    "preview": { "FORM_TO": "inbox@example.com" }
  }
}
```

```sh into=".env.example"
# Where the messages of the contact form go. An answer to such a mail goes to the visitor.
FORM_TO=
```

```ts into="src/features/staff/places.ts" after='  { path: "/people", name: words.staff.title },'
  { path: "/inbox", name: words.forms.inbox.title },
```
