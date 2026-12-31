# Files from people

Files go straight from the browser to a file store (S3, R2, Garage on your own server, and others that speak the same language). Your server signs the address and never sees the file, so a big one costs it nothing. `aws4fetch` does the signing: 3 KB, no dependencies.

- **Nothing lies in the store that nobody knows of.** The row is written before the upload and goes after the file. What nobody finishes is deleted after a day.
- **A confirmed file can't be swapped.** The browser sends to `new/<id>`. `confirm` asks the store for the size and the type, and copies exactly what it saw to `kept/<id>`. The address of the upload doesn't open that name.
- **The id is the name in the store.** What the person calls it is only a text in the table.
- **Never show an uploaded file from your own address.** An SVG or HTML file could act as your page. `addressOf` gives an address of the store that saves it, for one minute.
- **Whoever deletes their account takes their files along,** through `server/leaving.ts`. The clock deletes them in the store, and tries again while it is away.
- Someone may have one gigabyte, with what isn't finished yet. `MOST` in `store.server.ts` says how much.

The settings of the store: the bucket stays private. Allow `PUT` from your address in its CORS settings, with the header `content-type`. Add its address to `connect-src` in your security policy, or the browser refuses the upload. Showing pictures from it needs `img-src` too.

## What is in it

| | |
| --- | --- |
| Brings along | [jobs](../jobs/README.md) |
| Pages | none |
| Tables | `uploads` |
| Settings | `FILES_ADDRESS`, `FILES_KEY`, `FILES_KEY_ID`, `FILES_REGION` |
| To call from your code | `addressOf`, `begin`, `clearUploads`, `confirm`, `remove`, `removeAllOf`, `uploadsOf` |
| Adds itself to | `server/rounds.ts`, `server/leaving.ts` |
| Tests | `src/features/uploads/race.test.ts`, `src/features/uploads/sign.test.ts`, `src/features/uploads/store.test.ts` |

## Where it stops

- There is no page. The button and the list are yours, and so are the server functions around `begin`, `confirm`, `addressOf` and `remove`.
- It allows JPEG, PNG, WebP and PDF up to 20 MB, in one piece.
- It makes no smaller pictures, and it doesn't look for viruses. The store sees type and size and never looks inside. A PDF can be anything that calls itself one.
- On Vercel's free plan the clock comes once an hour and deletes twenty files each time. Nobody gets a removed file in the meantime.
- Tested against a stand-in that answers like S3, and the signature with Amazon's own example. No real store was asked yet.

## Build on it

- **The way of a file** has three steps. In the browser: ask your server for `begin(db, `user:${user.id}`, { name, type, size })`, send the file with `fetch(url, { method: "PUT", headers: { "content-type": file.type }, body: file })`, then ask it for `confirm` with the id. `false` means that it didn't arrive or is something else.
- **What the file belongs to** is a table of yours with the id of the upload: an invoice, an answer, a profile. When yours goes, call `remove` in the same transaction.
- **Files of a team** have the owner `team:<id>`. Ask `heldRole` of [teams](../teams/README.md) first, and call `removeAllOf` before you delete the team.
- **Another type or size** is in `NewFile`. Leave out what a browser would run, such as SVG and HTML.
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

```ts into="src/words/en.ts" after="  problems: {"
    uploadsFull: "There's no room for more files. Delete some that you don't need, then try again.",
```

```ts into="src/words/hu.ts" after="  problems: {"
    uploadsFull: "Nincs több hely a fájljaidnak. Törölj néhányat, amelyikre már nincs szükséged, aztán próbáld újra.",
```
