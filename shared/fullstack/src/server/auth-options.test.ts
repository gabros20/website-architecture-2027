import { afterEach, beforeAll, expect, setSystemTime, spyOn, test } from "bun:test";
import { betterAuth } from "better-auth";
import { getIP } from "better-auth/api";
import { hasPassword } from "../features/account/store.server.ts";
import { authOptions } from "./auth-options.server.ts";
import type { Db } from "./db.server.ts";
import { env } from "./env.server.ts";
import type { Mail } from "./mail.server.ts";
import { openPglite } from "./pglite.server.ts";
import { account, session, user } from "./schema.ts";

process.env.TRUSTED_PROXIES = "10.0.0.0/8";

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
    ...authOptions(db, { send: mail ? send : undefined, google: { clientId: "id", clientSecret: "secret" } }),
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
      to: answer.headers.get("location"),
      body: (await answer.json().catch(() => null)) as {
        token?: string;
        code?: string;
        user?: object;
        url?: string;
      } | null,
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
  /** Goes to Google and comes back as this person. Google's own answer is the only part that is made up. */
  const google = async (person: { email: string; email_verified?: boolean; name?: string }) => {
    const back = "/sign-in?next=%2Faccount";
    const leave = await call("sign-in/social", { provider: "google", callbackURL: "/account", errorCallbackURL: back });
    const at = new URL(leave.body!.url!);
    const claims = { sub: `google-${person.email}`, name: "Ada at Google", email_verified: true, ...person };
    const id_token = ["{}", JSON.stringify(claims), ""]
      .map((part) => Buffer.from(part).toString("base64url"))
      .join(".");
    const answer = Response.json({
      id_token,
      access_token: "a-token-of-google",
      token_type: "Bearer",
      expires_in: 3600,
    });
    const fetched = spyOn(globalThis, "fetch").mockImplementation((() => Promise.resolve(answer)) as never);
    const state = encodeURIComponent(at.searchParams.get("state")!);
    const arrived = await call(`callback/google?code=code&state=${state}`, undefined, { cookie: leave.cookie });
    fetched.mockRestore();
    return { at, ...arrived };
  };
  return { auth, box, call, link, token, signedIn, join, google };
}

test("only what a server of ours wrote counts as the address of a visitor", () => {
  const { advanced } = authOptions(db);
  const who = (addresses: string) => getIP(new Headers({ "x-forwarded-for": addresses }), { advanced });
  expect(who("203.0.113.7, 10.0.0.2")).toBe("203.0.113.7");
  // The first one came from the visitor, who can write anything.
  expect(who("198.51.100.1, 203.0.113.7, 10.0.0.2")).toBe("203.0.113.7");
});

test("the session travels only over HTTPS, no script can read it, and other sites can't send it along", async () => {
  const { auth, join } = start();
  const cookie = await join();
  const ask = (path: string, origin: string, body: object) =>
    auth.handler(
      new Request(`${site}/api/auth/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin, cookie },
        body: JSON.stringify(body),
      }),
    );
  const { email, password } = ada;
  const fresh = (await ask("sign-in/email", site, { email, password })).headers.getSetCookie();
  const sent = fresh.find((one) => one.includes("session_token="))!;
  expect(sent).toStartWith("__Secure-");
  for (const rule of ["Secure", "HttpOnly", "SameSite=Lax", "Path=/"]) expect(sent).toContain(rule);
  // Without a domain it stays on this host, and a neighbour on the same domain never gets it.
  expect(sent).not.toContain("Domain");
  for (const origin of ["https://evil.example", "http://site.example", "https://x.site.example", "null"])
    expect([origin, (await ask("sign-out", origin, {})).status]).toEqual([origin, 403]);
});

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

test("a session that is over goes when somebody signs in, whoever's it was", async () => {
  const { join, call, signedIn } = start();
  const cookie = await join();
  await db.insert(user).values({ id: "ben", name: "Ben", email: "ben@example.com" });
  const old = { userId: "ben", ipAddress: "203.0.113.7", userAgent: "Old browser" };
  await db.insert(session).values([
    { ...old, id: "over", token: "over", expiresAt: new Date(Date.now() - 1000) },
    { ...old, id: "open", token: "open", expiresAt: new Date(Date.now() + 60_000) },
  ]);
  expect((await call("sign-in/email", ada)).status).toBe(200);
  const left = (await db.select({ id: session.id }).from(session)).map(({ id }) => id);
  expect([left.includes("over"), left.includes("open"), left.length]).toEqual([false, true, 3]);
  expect(await signedIn(cookie)).toBe(true);
});

test("a new password makes every older link worthless, whichever way it was changed", async () => {
  const { call, token, join } = start();
  const cookie = await join();
  const ask = async () => {
    await call("request-password-reset", { email: ada.email });
    return decodeURIComponent(token());
  };
  const reset = async (link: string, newPassword: string) =>
    (await call("reset-password", { token: link, newPassword })).status;
  const [one, two] = [await ask(), await ask()];
  expect(await reset(two, "another long password")).toBe(200);
  expect(await reset(one, "somebody else's words")).toBe(400);
  const { cookie: again } = await call("sign-in/email", { ...ada, password: "another long password" });
  const three = await ask();
  const change = { newPassword: "a third long password", currentPassword: "another long password" };
  expect((await call("change-password", change, { cookie: again })).status).toBe(200);
  expect(await reset(three, "somebody else's words")).toBe(400);
  expect(cookie).not.toBe(again);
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

test("somebody new comes in with Google, and no token of Google can be read in the database", async () => {
  const { google, signedIn, box } = start();
  const { at, to, cookie } = await google({ email: ada.email });
  expect(at.origin).toBe("https://accounts.google.com");
  expect(at.searchParams.get("redirect_uri")).toBe(`${site}/api/auth/callback/google`);
  expect(to).toBe("/account");
  expect(await signedIn(cookie)).toBe(true);
  expect(box).toEqual([]);
  expect(JSON.stringify(await db.select().from(account))).not.toContain("a-token-of-google");
});

test("Google opens the account that has the same confirmed address", async () => {
  const { google, join } = start();
  await join();
  expect((await google({ email: ada.email })).to).toBe("/account");
  expect(await db.$count(user)).toBe(1);
});

test("with SIGN_UP only those addresses get an account, and the answer says nothing about the ones that exist", async () => {
  await start().join();
  env().SIGN_UP = "site.example, guest@elsewhere.example";
  try {
    const { call: later, google: laterGoogle } = start();
    const tries = ["eve@evil.example", "eve@site.example.evil.example", "eve@sub.site.example", ada.email];
    for (const email of tries) {
      const { status, body } = await later("sign-up/email", { ...ada, email });
      expect([email, status, body?.code]).toEqual([email, 403, "signUpClosed"]);
    }
    for (const email of ["ben@Site.example", "GUEST@elsewhere.example"])
      expect([email, (await later("sign-up/email", { ...ada, email })).status]).toEqual([email, 200]);
    const { to } = await laterGoogle({ email: "eve@evil.example" });
    expect(to).toStartWith("/sign-in?next=%2Faccount&error=signUpClosed");
    expect((await laterGoogle({ email: "dora@site.example" })).to).toBe("/account");
    expect((await db.select().from(user)).map((one) => one.email).toSorted()).toEqual(
      [ada.email, "ben@site.example", "dora@site.example", "guest@elsewhere.example"].toSorted(),
    );
    // Whoever had an account before keeps it, whichever way they come in.
    expect((await later("sign-in/email", ada)).status).toBe(200);
    expect((await laterGoogle({ email: ada.email })).to).toBe("/account");
    expect(() => start({ mail: false })).toThrow("SIGN_UP needs a mail service");
  } finally {
    delete env().SIGN_UP;
  }
});

test("one Google account belongs to one person, also when two requests come at once", async () => {
  // With two rows the login doesn't know whose it is, and refuses both for ever.
  const { google } = start();
  await google({ email: ada.email });
  const [{ id: _, ...row }] = (await db.select().from(account)) as [typeof account.$inferSelect];
  const second = db.insert(account).values({ ...row, id: "second" });
  expect(
    await second.then(
      () => "",
      (error: Error) => String(error.cause),
    ),
  ).toContain("unique");
});

test("whoever signs up with your address first does not get you when you come with Google", async () => {
  const { google, call, signedIn, token } = start();
  await call("sign-up/email", ada);
  const refused = await google({ email: ada.email });
  expect(refused.to).toBe("/sign-in?next=%2Faccount&error=account_not_linked");
  expect(await signedIn(refused.cookie)).toBe(false);
  // The way out: a new password proves whose address it is, and locks the other person out.
  await call("request-password-reset", { email: ada.email });
  await call("reset-password", { newPassword: "a password of my own", token: decodeURIComponent(token()) });
  expect((await call("sign-in/email", ada)).status).toBe(401);
  expect((await google({ email: ada.email })).to).toBe("/account");
});

test("an address that Google has not confirmed opens nothing", async () => {
  const { google } = start();
  const { to } = await google({ email: ada.email, email_verified: false });
  expect(to).toStartWith("/sign-in?next=%2Faccount&error=email_not_verified");
  expect(await db.$count(user)).toBe(0);
});

test("somebody without a password can choose one, and can delete their account right after signing in", async () => {
  const { google, call, token, signedIn } = start();
  const { cookie } = await google({ email: ada.email });
  const { id } = (await db.select().from(user))[0]!;
  expect(await hasPassword(db, id)).toBe(false);
  await call("request-password-reset", { email: ada.email });
  await call("reset-password", { newPassword: ada.password, token: decodeURIComponent(token()) });
  expect(await hasPassword(db, id)).toBe(true);
  expect(await signedIn(cookie)).toBe(false);
  const again = await google({ email: ada.email });
  expect((await call("delete-user", {}, { cookie: again.cookie })).status).toBe(200);
  expect(await db.$count(user)).toBe(0);
});

test("the server checks a new account like the form does, and says the same for an address that has one", async () => {
  const { call, join } = start();
  await join();
  for (const wrong of [{ name: "" }, { name: "   " }, { name: "x".repeat(100_000) }, { image: "x".repeat(100_000) }])
    for (const email of [ada.email, "new@example.com"]) {
      const { status, body } = await call("sign-up/email", { ...ada, email, ...wrong });
      expect([status, body?.code]).toEqual([400, "failed"]);
    }
  expect(await db.select().from(user)).toHaveLength(1);
});

test("a long name from Google is cut and does not keep anybody out", async () => {
  const { google, signedIn } = start();
  const { cookie } = await google({ email: "long@example.com", name: ` ${"x".repeat(5000)}` });
  expect(await signedIn(cookie)).toBe(true);
  expect((await db.select().from(user))[0]?.name).toBe("x".repeat(100));
});

test("somebody who comes back within a week stays signed in, and the cookie learns it too", async () => {
  const { call, join } = start();
  const cookie = await join();
  setSystemTime(new Date(Date.now() + 2 * 86_400_000));
  // A page that is being drawn can't send a cookie, so it must not move the end of the session either.
  const quiet = await call("get-session?disableRefresh=true", undefined, { cookie });
  expect([!!quiet.body, quiet.cookie]).toEqual([true, ""]);
  expect((await call("get-session", undefined, { cookie })).cookie).toContain("session_token");
});

test("after a new secret everybody signs in again, passwords stay, and links from before open nothing", async () => {
  const before = start();
  const cookie = await before.join();
  await before.call("sign-up/email", { ...ada, email: "ben@example.com" });
  const old = before.token();
  const known = env().BETTER_AUTH_SECRET;
  env().BETTER_AUTH_SECRET = "another-secret-that-is-long-enough-for-this";
  const after = start();
  env().BETTER_AUTH_SECRET = known;
  expect([await before.signedIn(cookie), await after.signedIn(cookie)]).toEqual([true, false]);
  await after.call(`verify-email?token=${old}`);
  expect((await after.call("sign-in/email", { ...ada, email: "ben@example.com" })).status).toBe(403);
  expect(await after.signedIn((await after.call("sign-in/email", ada)).cookie)).toBe(true);
});
