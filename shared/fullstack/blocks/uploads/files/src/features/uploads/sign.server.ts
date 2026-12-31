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
  method: "GET" | "PUT" | "HEAD" | "DELETE";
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

/** For how long the browser may begin to send. */
export const UPLOAD_SECONDS = 300;

/** The browser sends the file with fetch(url, { method: "PUT", headers: { "content-type": type }, body: file }). */
export function uploadAddress(store: FileStore, key: string, file: z.infer<typeof NewFile>) {
  // Here too. What is signed is allowed, whoever forgot to ask before.
  const { type, size } = NewFile.parse(file);
  const headers = { "content-type": type, "content-length": String(size) };
  return sign(store, key, { method: "PUT", headers, seconds: UPLOAD_SECONDS });
}

/** Check first that this person may have the file. The address works for everybody who has it. */
export const downloadAddress = (store: FileStore, key: string, name: string) =>
  sign(store, key, {
    method: "GET",
    seconds: 60,
    query: { "response-content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` },
  });

/** Asks the store itself. Null when it has no such file, or another one than `match` says. */
async function ask(store: FileStore, key: string, method: "HEAD" | "DELETE" | "PUT", headers?: Record<string, string>) {
  const url = await sign(store, key, { method, seconds: 60, ...(headers && { headers }) });
  const answer = await fetch(url, { method, signal: AbortSignal.timeout(20_000), ...(headers && { headers }) });
  // The address has the signature in it, so it isn't in the error.
  if (!answer.ok && answer.status !== 404 && answer.status !== 412)
    throw new Error(`The file store answered ${answer.status} to ${method}`);
  return answer;
}

/** What has arrived, as the store sees it. */
export async function lookAt(store: FileStore, key: string) {
  const { ok, headers } = await ask(store, key, "HEAD");
  if (!ok) return null;
  return { size: Number(headers.get("content-length")), type: headers.get("content-type"), mark: headers.get("etag")! };
}

/** To another name, but only what `lookAt` has seen. False when somebody sent another file in the meantime. */
export async function copy(store: FileStore, from: string, to: string, mark: string) {
  const { hostname, pathname } = new URL(store.address);
  const bucket = pathname.slice(1) || hostname.split(".")[0];
  const headers = { "x-amz-copy-source": `/${bucket}/${from}`, "x-amz-copy-source-if-match": mark };
  const answer = await ask(store, to, "PUT", headers);
  if (!answer.ok) return false;
  // A copy that breaks off says so inside of an answer with the number 200.
  if (!(await answer.text()).includes("CopyObjectResult")) throw new Error("The file store didn't finish a copy");
  return true;
}

/** What isn't there is gone already. */
export async function erase(store: FileStore, key: string) {
  await ask(store, key, "DELETE");
}
