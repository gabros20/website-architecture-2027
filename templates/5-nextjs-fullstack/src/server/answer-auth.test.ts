import { expect, test } from "bun:test";
import { answerAuth } from "./answer-auth.server.ts";

const ask = (path: string, stillThere: unknown = null) => {
  let reached = false;
  const auth = {
    handler: () => {
      reached = true;
      return Promise.resolve(new Response("{}", { headers: { "set-cookie": "session=; Max-Age=0" } }));
    },
    api: { getSession: () => Promise.resolve(stillThere) },
  };
  const request = new Request(`https://site.example/api/auth/${path}`, { method: "POST" });
  return answerAuth(request, () => Promise.resolve(auth)).then((answer) => ({ answer, reached: () => reached }));
};

test("a made-up address is refused before the login service counts it", async () => {
  const { answer, reached } = await ask("made-up-1");
  expect(answer.status).toBe(404);
  expect(reached()).toBe(false);
});

test("a sign-out is only a success when the session is gone on the server too", async () => {
  expect((await ask("sign-out")).answer.status).toBe(200);
  const { answer } = await ask("sign-out", { user: { id: "ada" } });
  expect(answer.status).toBe(500);
  expect(answer.headers.get("set-cookie")).toBeNull();
});
