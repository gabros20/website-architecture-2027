// The sample API and the real one have to give answers of the same shape. This always checks the sample.
// To check yours: CONTRACT_URL=https://api.example.com CONTRACT_COOKIE="session=…" bun test contract
import { expect, test } from "bun:test";
import { createApi } from "../../mock/api.ts";
import { Loan } from "../features/loans/loans.ts";
import { Session } from "../features/session/api.ts";
import { Tool } from "../features/tools/api.ts";
import { createHttp } from "./http.ts";
import { z } from "./zod.ts";

const { CONTRACT_URL: url, CONTRACT_COOKIE: cookie = "" } = process.env;
const sample = createApi();
const call = createHttp((path, init) =>
  url ? fetch(url + path, { ...init, headers: { cookie } }) : sample(new Request(`http://sample${path}`, init)),
);

for (const [path, schema] of [
  ["/session", Session],
  ["/loans", z.array(Loan)],
  ["/tools", z.array(Tool)],
] as const)
  test(`${path} of ${url ?? "the sample API"} fits its schema`, async () => {
    expect(await call<unknown>(schema, path)).toBeTruthy();
  });
