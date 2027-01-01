# Files from people

Somebody adds files at `/uploads`, sees how far each one is, stops it or sends it again, gets it back and deletes it. The files go straight from the browser to a file store (S3, R2, Garage on your own server, and others that speak the same language). Your server signs the address and never sees the file, so a big one costs it nothing. `aws4fetch` does the signing: 3 KB, no dependencies.

- **Nothing lies in the store that nobody knows of.** The row is written before the upload and goes after the file. What nobody finishes is deleted after a day.
- **A confirmed file can't be swapped.** The browser sends to `new/<id>`. `confirm` asks the store for the size and the type, and copies exactly what it saw to `kept/<id>`. The address of the upload doesn't open that name.
- **The id is the name in the store.** What the person calls it is only a text in the table.
- **Never show an uploaded file from your own address.** An SVG or HTML file could act as your page. `addressOf` gives an address of the store that saves it, for one minute.
- **Whoever deletes their account takes their files along,** through `server/leaving.ts`. The clock deletes them in the store, and tries again while it is away.
- Someone may have one gigabyte, with what isn't finished yet. `MOST` in `store.server.ts` says how much.

The settings of the store: the bucket stays private. Allow `PUT` from your address in its CORS settings, with the header `content-type`. The security policy lets the browser send to `FILES_ADDRESS` by itself. Showing pictures from it on a page needs a line with `img-src` in `src/lib/policy.ts` too.

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](../jobs/README.md) |
| Pages | `/uploads` (signed in) |
| Addresses | `/api/uploads/<id>` |
| Tables | `uploads` |
| Settings | `FILES_ADDRESS`, `FILES_KEY`, `FILES_KEY_ID`, `FILES_REGION` |
| To call from your code | `addressOf`, `begin`, `clearUploads`, `confirm`, `remove`, `removeAllOf`, `uploadsOf` |
| Adds itself to | `server/rounds.ts`, `server/leaving.ts` |
| Tests | `src/features/uploads/race.test.ts`, `src/features/uploads/sign.test.ts`, `src/features/uploads/store.test.ts`, `tests/e2e/uploads.spec.ts` |

## Where it stops

- The page is for the files of one person. What a file belongs to is yours.
- It sends one file after another, and each from its beginning when it broke off.
- It allows JPEG, PNG, WebP and PDF up to 20 MB, in one piece.
- It makes no smaller pictures, and it doesn't look for viruses. The store sees type and size and never looks inside. A PDF can be anything that calls itself one.
- On Vercel's free plan the clock comes once an hour and deletes twenty files each time. Nobody gets a removed file in the meantime.
- Tested against a stand-in that answers like S3, and the signature with Amazon's own example. No real store was asked yet.

## While a page is open

- **The connection breaks off:** the file can go again. When it had arrived and only the answer got lost, it isn't sent twice.
- **They leave while a file is on its way:** the browser asks first. What came halfway is deleted after a day.
- **The file was deleted in another tab:** its link finds nothing any more.

## Build on it

- **Files somewhere else,** such as beside an invoice: `useUploads` has everything except the looks, and `Uploads.tsx` shows how it is used. The way of a file has three steps there: `startUpload` tells the server and gets an address, `send` sends to it, and `keepUpload` has the server look for it in the store.
- **What the file belongs to** is a table of yours with the id of the upload: an invoice, an answer, a profile. When yours goes, call `remove` in the same transaction.
- **Files of a team** have the owner `team:<id>`. Ask `heldRole` of [teams](../teams/README.md) first, and call `removeAllOf` before you delete the team.
- **Another type or size** is in `input.ts`, and in the sentences of `words/uploads.en.ts`. Leave out what a browser would run, such as SVG and HTML.
- **Smaller pictures** are a job from [jobs](../jobs/README.md) after `confirm`, or a service of your host in front of the store.
- **Large films** need a service that is made for them. [Forms and media](https://github.com/gabros20/website-architecture-2027/blob/main/docs/forms-and-media.md) compares some.
- **Keep:** the row comes before the upload and goes after the file. Never copy without the mark that `lookAt` gave.

## In your files

```json into="package.json"
{ "dependencies": { "aws4fetch": "1.0.20" } }
```

```sh into=".env.example"
# Where files from people are kept, with the bucket at the end: https://<account>.r2.cloudflarestorage.com/<bucket>
FILES_ADDRESS=
# "auto" for R2. For the others the region that they say.
FILES_REGION=
# A key for this bucket only, with the right to read, write and delete.
FILES_KEY_ID=
FILES_KEY=
```

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { uploadProblems, uploadWords } from "./uploads.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  uploads: uploadWords,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...uploadProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { uploadProblems, uploadWords } from "./uploads.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  uploads: uploadWords,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...uploadProblems,
```

The browser sends to the store itself, so the policy has to know it:

```ts into="src/lib/policy.ts" before="    // Sound that the page has made"
    `connect-src 'self' ${process.env.FILES_ADDRESS ? new URL(process.env.FILES_ADDRESS).origin : ""}`.trim(),
```

```ts into="scripts/preview.ts" after='import { mailbox } from "./mailbox.ts";'
import { storeStandIn } from "./store.ts";
```

```ts into="scripts/preview.ts" after="const mail = mailbox(Number(port) + 10);"
// Sixty higher: the ones before it belong to the mailbox, 7-ai-agents and the stand-in for Stripe.
const files = storeStandIn({ port: Number(port) + 60, site: `http://localhost:${port}` });
```

```ts into="scripts/preview.ts" after="    MAIL_URL: mail.url.href,"
    FILES_ADDRESS: files.address,
    FILES_KEY_ID: "id",
    FILES_KEY: "secret",
```
