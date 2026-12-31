import { afterAll, beforeEach, expect, spyOn, test } from "bun:test";
import { shout } from "./alarm.server.ts";
import { env } from "./env.server.ts";
import * as mails from "./mail.server.ts";

let [said, isDown]: [string[], boolean] = [[], false];
const chat = Bun.serve({
  port: 0,
  async fetch(request) {
    if (isDown) return new Response(null, { status: 500 });
    said.push(((await request.json()) as { text: string }).text);
    return new Response();
  },
});
const send = spyOn(mails, "sendMail").mockImplementation(() => Promise.resolve());
const quiet = spyOn(console, "error").mockImplementation(() => {});
beforeEach(() => {
  [said, isDown] = [[], false];
  send.mockClear();
  quiet.mockClear();
  Object.assign(env(), { ALARM_URL: chat.url.href, ALARM_TO: "me@example.com" });
});
afterAll(async () => {
  Object.assign(env(), { ALARM_URL: undefined, ALARM_TO: undefined });
  send.mockRestore();
  quiet.mockRestore();
  await chat.stop(true);
});

test("an alarm goes to the chat and to the address", async () => {
  await shout("Jobs are late\nThree of them");
  expect(said[0]).toEndWith(": Jobs are late\nThree of them");
  const [mail] = send.mock.calls[0]!;
  expect(mail.to).toBe("me@example.com");
  expect(mail.subject).toEndWith(": Jobs are late");
});

test("one way that is broken is in the log, and two are an error, so that it is tried again", async () => {
  isDown = true;
  await shout("Late");
  expect(send).toHaveBeenCalledTimes(1);
  expect(quiet).toHaveBeenCalledTimes(1);
  send.mockImplementationOnce(() => Promise.reject(new Error("The mail service answered 503")));
  await expect(shout("Late")).rejects.toThrow("The alarm reached nobody");
});
