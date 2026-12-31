import { expect, test } from "@playwright/test";

test("the address is there, and closed without a key", async ({ request }) => {
  for (const method of ["GET", "POST"]) {
    const answer = await request.fetch("/api/v1/projects", { method });
    expect(answer.status()).toBe(401);
    expect(answer.headers()["cache-control"]).toBe("private, no-store");
  }
});
