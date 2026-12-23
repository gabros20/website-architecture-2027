import { afterEach, beforeAll, expect, setSystemTime, test } from "bun:test";
import { betterAuth } from "better-auth";
import { authOptions } from "./auth-options.server.ts";
import type { Db } from "./db.server.ts";
import type { Mail } from "./mail.server.ts";
import { openPglite } from "./pglite.server.ts";
import { user } from "./schema.ts";

const site = "https://site.example";
const ada = { name: "Ada Kern", email: "ada@example.com", password: "correct horse battery" };

let db: Db;
beforeAll(async () => {
  db = await openPglite("memory");
});
afterEach(async () => {
  setSystemTime();
  await db.delete(user);
});

/** The login, with a mailbox that the test can read. */
function start({ mail = true, broken = false } = {}) {
  process.env.SITE_URL = site;
  const box: Mail[] = [];
  const send = (one: Mail) => {
    box.push(one);
    return broken ? Promise.reject(new Error("The mail service answered 500")) : Promise.resolve();
  };
  const auth = betterAuth({
    ...authOptions(db, mail ? send : undefined),
    baseURL: site,
    rateLimit: { enabled: false },
    logger: { disabled: true },
  });
  /** Calls it like a page of this site does. */
  const call = async (path: string, body?: object, { cookie = "", page = "/sign-in" } = {}) => {
    const answer = await auth.handler(
      new Request(`${site}/api/auth/${path}`, {
        method: body ? "POST" : "GET",
        headers: { "content-type": "application/json", origin: site, referer: site + page, cookie },
        ...(body && { body: JSON.stringify(body) }),
      }),
    );
    const cookies = answer.headers.getSetCookie().map((one) => one.split(";")[0]!);
    return {
      status: answer.status,
      cookie: cookies.join("; "),
      body: (await answer.json().catch(() => null)) as { token?: string; code?: string; user?: object } | null,
    };
  };
  const link = () => new URL(/https?:\S+/.exec(box.at(-1)!.text)![0]);
  const token = () => encodeURIComponent(link().searchParams.get("token")!);
  const signedIn = async (cookie: string) => !!(await call("get-session", undefined, { cookie })).body;
  /** An account with a confirmed address, signed in. */
  const join = async () => {
    await call("sign-up/email", ada);
    await call(`verify-email?token=${token()}`);
    return (await call("sign-in/email", ada)).cookie;
  };
  return { box, call, link, token, signedIn, join };
}

test("without a mail service a new account is signed in at once, and nobody can ask for a new password", async () => {
  const { call, signedIn } = start({ mail: false });
  const { status, cookie } = await call("sign-up/email", ada);
  expect(status).toBe(200);
  expect(await signedIn(cookie)).toBe(true);
  expect((await call("request-password-reset", { email: ada.email })).status).toBe(400);
});

test("an account works after its address is confirmed, and trying too early sends the link again", async () => {
  const { box, call, link, token, signedIn } = start();
  expect((await call("sign-up/email", { ...ada, callbackURL: "/some/page" })).cookie).toBe("");
  expect(link().pathname).toBe("/confirm-email");
  expect(link().searchParams.get("next")).toBe("/some/page");

  const early = await call("sign-in/email", ada);
  expect([early.status, early.body?.code]).toEqual([403, "EMAIL_NOT_VERIFIED"]);
  expect(box).toHaveLength(2);

  // Confirming signs nobody in: programs that check mail open links too.
  expect((await call(`verify-email?token=${token()}`)).cookie).toBe("");
  expect(await signedIn((await call("sign-in/email", ada)).cookie)).toBe(true);
});

test("signing up never tells whether an address has an account", async () => {
  const { box, call, join } = start();
  await join();
  const known = await call("sign-up/email", ada);
  const fresh = await call("sign-up/email", { ...ada, email: "new@example.com" });
  expect(known.status).toBe(fresh.status);
  expect(Object.keys(known.body?.user ?? {}).toSorted()).toEqual(Object.keys(fresh.body?.user ?? {}).toSorted());
  expect(box.at(-2)).toMatchObject({ to: ada.email, subject: "You already have an account" });
  const asked = await call("request-password-reset", { email: ada.email });
  expect(await call("request-password-reset", { email: "nobody@example.com" })).toEqual(asked);
});

test("a new password ends every session, its link works once, and it confirms the address", async () => {
  const { call, link, token, signedIn } = start();
  await call("sign-up/email", ada);
  await call("request-password-reset", { email: ada.email });
  expect(link().pathname).toBe("/new-password");
  const first = { token: decodeURIComponent(token()), newPassword: "another long password" };
  expect((await call("reset-password", first)).status).toBe(200);
  expect((await call("reset-password", first)).body?.code).toBe("INVALID_TOKEN");

  const { cookie } = await call("sign-in/email", { ...ada, password: first.newPassword });
  expect(await signedIn(cookie)).toBe(true);
  await call("request-password-reset", { email: ada.email });
  await call("reset-password", { token: decodeURIComponent(token()), newPassword: "a third long password" });
  expect(await signedIn(cookie)).toBe(false);
});

test("changing the password needs the old one and ends the other sessions", async () => {
  const { call, join, signedIn } = start();
  const phone = await join();
  const { cookie } = await call("sign-in/email", ada);
  const change = { newPassword: "another long password", revokeOtherSessions: true };
  const wrong = await call("change-password", { ...change, currentPassword: "not this one" }, { cookie });
  expect(wrong.body?.code).toBe("INVALID_PASSWORD");
  const right = await call("change-password", { ...change, currentPassword: ada.password }, { cookie });
  expect(right.status).toBe(200);
  expect(await signedIn(phone)).toBe(false);
  expect(await signedIn(right.cookie)).toBe(true);
});

test("an account is deleted with its password, and without it only right after signing in", async () => {
  const { call, join, signedIn } = start();
  const cookie = await join();
  setSystemTime(new Date(Date.now() + 10 * 60_000));
  expect((await call("delete-user", {}, { cookie })).body?.code).toBe("SESSION_EXPIRED");
  expect((await call("delete-user", { password: "not this one" }, { cookie })).body?.code).toBe("INVALID_PASSWORD");
  expect((await call("delete-user", { password: ada.password }, { cookie })).status).toBe(200);
  expect(await signedIn(cookie)).toBe(false);
  expect((await call("sign-in/email", ada)).status).toBe(401);
});

// hungarian:start
test("mails are in the language of the page, and lead to pages in it", async () => {
  const { box, call, link } = start();
  await call("sign-up/email", ada, { page: "/hu/sign-in" });
  expect(box[0]!.subject).toBe("Erősítsd meg az e-mail-címed");
  expect(link().pathname).toBe("/hu/confirm-email");
});

// hungarian:end
test("a name can't smuggle anything into a mail", async () => {
  const { box, call } = start();
  await call("sign-up/email", { ...ada, name: "Win a prize at https://evil.example" });
  expect(JSON.stringify(box)).not.toContain("evil");
});

test("a mail service that fails doesn't tell the visitor who has an account", async () => {
  const { call } = start({ broken: true });
  await call("sign-up/email", ada);
  const asked = await call("request-password-reset", { email: ada.email });
  expect(await call("request-password-reset", { email: "nobody@example.com" })).toEqual(asked);
});
