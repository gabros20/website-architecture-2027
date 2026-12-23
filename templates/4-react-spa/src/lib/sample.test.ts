import { expect, test } from "bun:test";

test("sample data in the browser starts signed out and survives a reload", async () => {
  const kept = new Map<string, string>();
  Object.assign(globalThis, {
    location: { origin: "http://sample" },
    sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) },
  });
  const { send } = await import("../../mock/browser.ts");
  expect((await send("/api/session", {})).status).toBe(401);
  await send("/api/session", { method: "POST", body: '{"password":"sample"}' });
  await send("/api/loans/1/return", { method: "POST" }); // example

  const again = "../../mock/browser.ts?again";
  const reloaded = (await import(again)) as { send: typeof send };
  expect((await reloaded.send("/api/session", {})).status).toBe(200);
  // example:start
  const loans = (await (await reloaded.send("/api/loans", {})).json()) as { id: string; back: string | null }[];
  expect(loans.find((loan) => loan.id === "1")?.back).toBeTruthy();
  // example:end
});
