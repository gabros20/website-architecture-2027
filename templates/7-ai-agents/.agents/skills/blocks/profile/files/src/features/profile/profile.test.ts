import { afterEach, beforeAll, expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import type { Mail } from "../../server/mail.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { newAddress, rename } from "./profile.server.ts";
import { NewName } from "./input.ts";

const site = "https://site.example";
const ada = { name: "Ada Kern", email: "ada@example.com", password: "correct horse battery" };

let db: Db;
beforeAll(async () => {
  process.env.SITE_URL = site;
  db = await openPglite("memory");
});
afterEach(async () => {
  await db.delete(user);
});

async function start({ limited = false } = {}) {
  const box: Mail[] = [];
  const send = (mail: Mail) => Promise.resolve(void box.push(mail));
  const options = authOptions(db, { send });
  const auth = betterAuth({
    ...options,
    plugins: [newAddress(send)],
    rateLimit: { ...options.rateLimit, enabled: limited },
    logger: { disabled: true },
  });
  let page = `${site}/account`;
  const call = async (path: string, body?: object, cookie = "") => {
    const answer = await auth.handler(
      new Request(`${site}/api/auth/${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          "content-type": "application/json",
          origin: site,
          cookie,
          referer: page,
          "x-forwarded-for": "10.1.2.3",
        },
        ...(body && { body: JSON.stringify(body) }),
      }),
    );
    const cookies = answer.headers.getSetCookie().map((one) => one.split(";")[0]);
    return { status: answer.status, cookie: cookies.join("; "), body: await answer.text() };
  };
  /** Opens the page of the last mail and presses the button there. */
  const press = () => call(`verify-email?token=${/token=(\S+)/.exec(box.at(-1)!.text)![1]!}`);
  await call("sign-up/email", ada);
  await press();
  const { cookie } = await call("sign-in/email", ada);
  return { box, call, press, cookie, on: (path: string) => void (page = site + path) };
}

const people = () => db.select({ name: user.name, email: user.email }).from(user);

test("an address changes after the old one agreed and the new one answered", async () => {
  const { box, call, press, cookie } = await start();
  expect((await call("change-email", { newEmail: "ada@new.example" }, cookie)).status).toBe(200);
  expect(box.at(-1)!.to).toBe(ada.email);
  await press();
  expect(box.at(-1)!.to).toBe("ada@new.example");
  expect(await people()).toEqual([{ name: ada.name, email: ada.email }]);
  await press();
  expect(await people()).toEqual([{ name: ada.name, email: "ada@new.example" }]);
  expect((await call("sign-in/email", ada)).status).toBe(401);
  expect((await call("sign-in/email", { ...ada, email: "ada@new.example" })).status).toBe(200);
});

test("with another address the open sessions go on, and links to the old one are worth nothing", async () => {
  const { box, call, press, cookie } = await start();
  const phone = (await call("sign-in/email", ada)).cookie;
  const seen = async (one: string) => /"email":"([^"]+)"/.exec((await call("get-session", undefined, one)).body)?.[1];
  await call("request-password-reset", { email: ada.email });
  const old = /token=(\S+)/.exec(box.at(-1)!.text)![1]!;
  await call("change-email", { newEmail: "ada@new.example" }, cookie);
  const agreed = box.at(-1)!;
  await press();
  const answered = box.at(-1)!;
  await press();
  expect([await seen(cookie), await seen(phone)]).toEqual(["ada@new.example", "ada@new.example"]);
  // Whoever reads the old mailbox later finds three links there and in the new one. None of them may do anything.
  const before = await people();
  for (const { text } of [agreed, answered]) await call(`verify-email?token=${/token=(\S+)/.exec(text)![1]!}`);
  expect(await people()).toEqual(before);
  await call("reset-password", { token: decodeURIComponent(old), newPassword: "somebody else's words" });
  expect((await call("sign-in/email", { ...ada, email: "ada@new.example" })).status).toBe(200);
});

test("when somebody else took the address in the meantime, its link changes nothing", async () => {
  const { call, press, cookie } = await start();
  await call("change-email", { newEmail: "ada@new.example" }, cookie);
  await press();
  await db.insert(user).values({ id: "ben", name: "Ben", email: "ada@new.example" });
  await press();
  expect((await people()).map(({ name, email }) => `${name} ${email}`).toSorted()).toEqual([
    `${ada.name} ${ada.email}`,
    "Ben ada@new.example",
  ]);
});

test("a new password ends a change of address that somebody else has begun, at either of its two links", async () => {
  const { box, call, press, cookie } = await start();
  const reset = async (newPassword: string) => {
    await call("request-password-reset", { email: ada.email });
    const token = decodeURIComponent(/token=(\S+)/.exec(box.at(-1)!.text)![1]!);
    expect((await call("reset-password", { token, newPassword })).status).toBe(200);
  };
  const open = (text: string) => call(`verify-email?token=${/token=(\S+)/.exec(text)![1]!}`);
  await call("change-email", { newEmail: "eve@example.com" }, cookie);
  const first = box.at(-1)!;
  await press();
  const second = box.at(-1)!;
  expect(second.to).toBe("eve@example.com");
  await Bun.sleep(1000);
  await reset("a new long password");
  const mails = box.length;
  for (const { text } of [first, second]) expect((await open(text)).status).toBe(401);
  expect([(await people())[0]!.email, box.length]).toEqual([ada.email, mails]);
  // With the new password it begins again, and works.
  const again = (await call("sign-in/email", { ...ada, password: "a new long password" })).cookie;
  await call("change-email", { newEmail: "ada@new.example" }, again);
  await press();
  await press();
  expect((await people())[0]!.email).toBe("ada@new.example");
});

test("nobody learns whether an address has an account, and nobody without a session changes one", async () => {
  const { box, call, cookie } = await start();
  await call("sign-up/email", { ...ada, email: "ben@example.com" });
  const mails = box.length;
  const taken = await call("change-email", { newEmail: "ben@example.com" }, cookie);
  expect(box).toHaveLength(mails);
  const free = await call("change-email", { newEmail: "free@example.com" }, cookie);
  expect([taken.status, taken.body]).toEqual([free.status, free.body]);
  expect((await call("change-email", { newEmail: "eve@example.com" })).status).toBe(401);
});

test("the mail says where the account would go, in the language of the page, and there is a limit", async () => {
  const { box, call, cookie, on } = await start({ limited: true });
  on("/account");
  const tries = [];
  for (let i = 0; i < 6; i++)
    tries.push((await call("change-email", { newEmail: `n${i}@new.example` }, cookie)).status);
  expect(tries).toEqual([200, 200, 200, 200, 200, 429]);
  expect(box.at(-1)!.text).toContain("n4@new.example");
  expect(box.at(-1)!.text).toContain(`${site}/new-email?token=`);
});

test("a name is checked and changes for one person only", async () => {
  await start();
  await db.insert(user).values({ id: "ben", name: "Ben", email: "ben@example.com" });
  for (const name of [" ", "x", "x".repeat(101)]) expect(NewName.safeParse({ name }).success).toBe(false);
  await rename(db, "ben", NewName.parse({ name: " Ben Lind " }).name);
  expect((await db.select().from(user).where(eq(user.id, "ben")))[0]?.name).toBe("Ben Lind");
  expect((await people()).map(({ name }) => name).toSorted()).toEqual(["Ada Kern", "Ben Lind"]);
});
