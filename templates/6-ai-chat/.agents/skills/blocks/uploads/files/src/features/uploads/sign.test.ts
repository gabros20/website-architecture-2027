import { expect, test } from "bun:test";
import { NewFile } from "./input.ts";
import { downloadAddress, sign, uploadAddress } from "./sign.server.ts";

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
  const url = await uploadAddress(store, "new/7", { type: "image/png", size: 1234 });
  expect(new URL(url).pathname).toBe("/new/7");
  expect(new URL(url).searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
});

test("types that can act as a page, and files that are too big, are refused", async () => {
  expect(NewFile.safeParse({ type: "image/svg+xml", size: 10 }).success).toBe(false);
  expect(NewFile.safeParse({ type: "text/html", size: 10 }).success).toBe(false);
  expect(NewFile.safeParse({ type: "image/png", size: 20_000_001 }).success).toBe(false);
  // Also when somebody forgot to ask before.
  const page = { type: "text/html", size: 10 } as never;
  await expect((async () => uploadAddress(store, "new/7", page))()).rejects.toThrow();
});

test("a download is saved under the name the person gave", async () => {
  const url = new URL(await downloadAddress(store, "x", 'Számla "1".pdf'));
  expect(url.searchParams.get("response-content-disposition")).toBe(
    "attachment; filename*=UTF-8''Sz%C3%A1mla%20%221%22.pdf",
  );
});
