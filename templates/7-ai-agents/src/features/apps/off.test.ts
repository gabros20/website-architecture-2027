import { expect, test } from "bun:test";
import { answerKnown, answerLogin, appLogin } from "./login.server.ts";
import { answerApp, answerOther } from "./serve.server.ts";

const ask = (path: string, method = "GET") => new Request(`http://localhost:4408${path}`, { method });
const never = () => Promise.reject(new Error("Nobody may get here"));

test("without APPS=on no app gets in, and the login has nothing for apps", async () => {
  expect((await answerApp(ask("/api/mcp", "POST"), never, never)).status).toBe(404);
  expect((await answerOther(ask("/api/agent", "POST"), never, never)).status).toBe(404);
  expect((await answerKnown(ask("/.well-known/oauth-protected-resource/api/mcp"), never)).status).toBe(404);
  expect((await answerLogin(ask("/api/auth/oauth2/authorize"), never)).status).toBe(404);
  expect(appLogin()).toEqual([]);
});
