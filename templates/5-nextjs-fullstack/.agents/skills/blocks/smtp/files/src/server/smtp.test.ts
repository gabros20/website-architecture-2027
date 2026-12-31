import { afterAll, beforeEach, expect, test } from "bun:test";
import { createServer, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { sendBySmtp } from "./smtp.server.ts";

let heard: string[] = [];
let refuses = false;
/** As much of a mail server as one mail needs. */
function talk(socket: Socket) {
  let inText = false;
  // A mail can come in several pieces, also in the middle of its end.
  let mail = "";
  const say = (line: string) => void socket.write(`${line}\r\n`);
  say("220 test");
  socket.on("error", () => {});
  socket.on("data", (data) => {
    const said = data.toString();
    heard.push(said);
    if (inText) {
      mail += said;
      if (!mail.endsWith("\r\n.\r\n")) return;
      inText = false;
      mail = "";
      say("250 taken");
    } else if (/^EHLO/i.test(said)) say("250-test\r\n250 AUTH PLAIN");
    else if (/^AUTH/i.test(said)) say("235 in");
    else if (/^RCPT/i.test(said) && refuses) say("550 no ada@example.com here");
    else if (/^DATA/i.test(said)) {
      inText = true;
      say("354 go on");
    } else if (/^QUIT/i.test(said)) socket.end("221 bye\r\n");
    else say("250 ok");
  });
}
const server = createServer(talk);
const { port } = await new Promise<AddressInfo>((ready) =>
  server.listen(0, "localhost", () => ready(server.address() as AddressInfo)),
);
beforeEach(() => {
  heard = [];
  refuses = false;
});
afterAll(() => void server.close());

const mail = { to: "ada@example.com", subject: "Hello", text: "How are you?", replyTo: "ben@example.com", key: "k1" };
const from = "Shop <shop@example.com>";
const send = (more = {}) => sendBySmtp(`smtp://shop@localhost:${port}`, "s3cret", from, { ...mail, ...more });

test("a mail goes out with its id and the address for an answer", async () => {
  await send();
  const all = heard.join("");
  expect(all).toContain("RCPT TO:<ada@example.com>");
  expect(all).toContain("Reply-To: ben@example.com");
  expect(all).toContain("Message-ID: <k1@example.com>");
  expect(all).toContain("How are you?");
});

test("a line break can't smuggle in a second line of the head", async () => {
  await send({ subject: "Hello\r\nBcc: eve@example.com" });
  expect(heard.join("")).not.toMatch(/^Bcc:/m);
  expect(heard.join("")).not.toContain("RCPT TO:<eve@");
});

test("an entry for the calendar is one file that says what to do with it", async () => {
  await send({ calendar: { method: "CANCEL", file: "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n" } });
  const all = heard.join("");
  expect(all).toMatch(/^Content-Type: text\/calendar; charset=utf-8; method=CANCEL/m);
  expect(all.match(/filename=/g)).toHaveLength(1);
});

test("a refusal is an error that names nobody", async () => {
  refuses = true;
  const error = await send().catch((e: unknown) => String(e));
  expect(error).toContain("550");
  expect(error).not.toContain("ada");
});

test("without encryption nothing is sent to another computer", async () => {
  const other = sendBySmtp(`smtp://shop@127.0.0.1:${port}`, "s3cret", from, mail);
  await expect(other).rejects.toThrow("The mail server said");
  expect(heard.join("")).not.toContain("AUTH PLAIN");
});
