# Files from visitors

Files go straight from the browser to a file store (S3, R2, Supabase, or Garage on your own server). Your server only signs the address, so a big file never passes through it. `aws4fetch` does that: 3 KB, no dependencies.

- **You choose the name in the store**, never the visitor. Their name is only a text in your table.
- **The signature fixes the type and the size.** The store refuses anything else.
- **Never show an uploaded file from your own address.** An SVG or HTML file could act as your page. `downloadAddress` makes the browser save it. For pictures use the address of the store.
- The bucket stays private. Allow `PUT` from your address in its CORS settings, with the header `content-type`.
- Add the address of the store to `connect-src` in the security policy, or the browser refuses the upload. Showing pictures from it needs `img-src` too.
- Write the row after the upload arrived. A rule of the store can delete files under `new/` after a day, and a job moves the ones you keep. Deleting an account has to delete its files: add a job for that in `beforeLeaving` (auth.server.ts).

## What is in it

| | |
| --- | --- |
| Pages | none |
| To call from your code | `downloadAddress`, `sign`, `uploadAddress` |
| Tests | `src/features/uploads/store.test.ts` |

## Where it stops

- It signs addresses. The table for your files, the button and the settings of the store are yours.
- It allows JPEG, PNG, WebP and PDF up to 20 MB, in one piece.
- It makes no smaller pictures, and it doesn't look for viruses.
- The store sees type and size and never looks inside. A PDF can be anything that calls itself one.

## Build on it

- **Another type or size** is in `NewFile`. Leave out what a browser would run, such as SVG and HTML.
- **Your table** has the key, the owner, the name that the visitor gave and the size. Ask it who may have the file, then call `downloadAddress`.
- **Smaller pictures** are a job from [jobs](../jobs/README.md) after the upload, or a service of your host in front of the store.
- **Large films** need a service that is made for them. [Forms and media](https://github.com/gabros20/website-architecture-2027/blob/main/docs/forms-and-media.md) compares some.
- **Keep:** the name in the store is made here, and deleting an account deletes its files.

## In your files

```json into="package.json"
{ "dependencies": { "aws4fetch": "1.0.20" } }
```
