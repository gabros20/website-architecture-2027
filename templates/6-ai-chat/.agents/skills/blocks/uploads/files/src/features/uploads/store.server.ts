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
