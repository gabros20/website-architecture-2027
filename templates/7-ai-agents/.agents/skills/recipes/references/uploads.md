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
- **Smaller pictures** are a job from [jobs.md](jobs.md) after the upload, or a service of your host in front of the store.
- **Large films** need a service that is made for them. [Forms and media](https://github.com/gabros20/website-architecture-2027/blob/main/docs/forms-and-media.md) compares some.
- **Keep:** the name in the store is made here, and deleting an account deletes its files.

## The code

```json into="package.json"
{ "dependencies": { "aws4fetch": "1.0.20" } }
```

```ts title="src/features/uploads/store.server.ts"
import { AwsV4Signer } from "aws4fetch";
import { z } from "../../lib/zod.ts";

/** From the settings of the store. `address` includes the bucket: https://<account>.r2.cloudflarestorage.com/<bucket> */
export interface FileStore {
  address: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export const NewFile = z.object({
  type: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  size: z.int().check(z.gte(1), z.lte(20_000_000)),
});

interface Wanted {
  method: "GET" | "PUT";
  headers?: Record<string, string>;
  seconds: number;
  query?: Record<string, string>;
  now?: Date;
}

/** An address that allows exactly this, for a short time. */
export async function sign(
  store: FileStore,
  key: string,
  { method, headers = {}, seconds, query, now = new Date() }: Wanted,
) {
  const url = new URL(`${store.address}/${key}`);
  for (const [name, value] of Object.entries({ ...query, "X-Amz-Expires": String(seconds) }))
    url.searchParams.set(name, value);
  const signer = new AwsV4Signer({
    accessKeyId: store.accessKeyId,
    secretAccessKey: store.secretAccessKey,
    region: store.region,
    service: "s3",
    url: url.href,
    method,
    headers,
    signQuery: true,
    // Without this the size and the type would not be part of the signature.
    allHeaders: true,
    datetime: now.toISOString().replace(/[:-]|\.\d{3}/g, ""),
  });
  return (await signer.sign()).url.href;
}

/** The browser sends the file with fetch(url, { method: "PUT", headers: { "content-type": type }, body: file }). */
export async function uploadAddress(store: FileStore, userId: string, file: z.infer<typeof NewFile>) {
  // Here too. What is signed is allowed, whoever forgot to ask before.
  const { type, size } = NewFile.parse(file);
  const key = `new/${userId}/${crypto.randomUUID()}`;
  const headers = { "content-type": type, "content-length": String(size) };
  return { key, url: await sign(store, key, { method: "PUT", headers, seconds: 300 }) };
}

/** Check first that this person may have the file. The address works for everybody who has it. */
export const downloadAddress = (store: FileStore, key: string, name: string) =>
  sign(store, key, {
    method: "GET",
    seconds: 60,
    query: { "response-content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` },
  });
```

```ts title="src/features/uploads/store.test.ts"
import { expect, test } from "bun:test";
import { downloadAddress, NewFile, sign, uploadAddress } from "./store.server.ts";

// The example from the documentation of Amazon S3, with the signature it says is right.
const store = {
  address: "https://examplebucket.s3.amazonaws.com",
  region: "us-east-1",
  accessKeyId: "AKIAIOSFODNN7EXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
};

test("signs like Amazon does", async () => {
  const now = new Date("2013-05-24T00:00:00Z");
  const url = new URL(await sign(store, "test.txt", { method: "GET", seconds: 86_400, now }));
  expect(url.searchParams.get("X-Amz-Signature")).toBe(
    "aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
  );
});

test("an upload is tied to its size, its type and a name of ours", async () => {
  const { key, url } = await uploadAddress(store, "ada", { type: "image/png", size: 1234 });
  expect(key).toMatch(/^new\/ada\/[0-9a-f-]{36}$/);
  expect(new URL(url).searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
});

test("types that can act as a page, and files that are too big, are refused", async () => {
  expect(NewFile.safeParse({ type: "image/svg+xml", size: 10 }).success).toBe(false);
  expect(NewFile.safeParse({ type: "text/html", size: 10 }).success).toBe(false);
  expect(NewFile.safeParse({ type: "image/png", size: 20_000_001 }).success).toBe(false);
  // Also when somebody forgot to ask before.
  const page = { type: "text/html", size: 10 } as never;
  await expect(uploadAddress(store, "ada", page)).rejects.toThrow();
});

test("a download is saved under the name the person gave", async () => {
  const url = new URL(await downloadAddress(store, "x", 'Számla "1".pdf'));
  expect(url.searchParams.get("response-content-disposition")).toBe(
    "attachment; filename*=UTF-8''Sz%C3%A1mla%20%221%22.pdf",
  );
});
```
