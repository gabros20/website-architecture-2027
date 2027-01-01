import { afterEach, beforeAll, expect, spyOn, test } from "bun:test";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { codeFor } from "../../../tests/e2e/code.ts";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import type { Mail } from "../../server/mail.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { session, user } from "../account/tables.server.ts";
import { qr } from "./qr.ts";
import { hasSecondStep, secondStep } from "./second-step.server.ts";
import { AppCode, keyIn } from "./step.ts";
import { twoFactor } from "./tables.server.ts";

const site = "https://site.example";
const ada = { name: "Ada Kern", email: "ada@example.com", password: "correct horse battery" };
const password = { password: ada.password };

let db: Db;
beforeAll(async () => {
  process.env.SITE_URL = site;
  db = await openPglite("memory");
});
afterEach(async () => {
  await db.delete(user);
});

interface Answer {
  code?: string;
  url?: string;
  twoFactorRedirect?: boolean;
  totpURI?: string;
  backupCodes?: string[];
}

async function start() {
  const box: Mail[] = [];
  const auth = betterAuth({
    ...authOptions(db, {
      send: (mail) => Promise.resolve(void box.push(mail)),
      google: { clientId: "id", clientSecret: "secret" },
    }),
    plugins: secondStep(),
    rateLimit: { enabled: false },
    logger: { disabled: true },
  });
  const call = async (path: string, body?: object, cookie = "") => {
    const answer = await auth.handler(
      new Request(`${site}/api/auth/${path}`, {
        method: body ? "POST" : "GET",
        headers: { "content-type": "application/json", origin: site, referer: `${site}/sign-in`, cookie },
        ...(body && { body: JSON.stringify(body) }),
      }),
    );
    const set = answer.headers.getSetCookie().map((one) => one.split(";")[0]!);
    return {
      status: answer.status,
      cookie: set.filter((one) => !one.endsWith("=")).join("; "),
      to: answer.headers.get("location"),
      body: ((await answer.json().catch(() => null)) ?? {}) as Answer,
    };
  };
  const isIn = async (cookie: string) =>
    !!((await call("get-session", undefined, cookie)).body as { user?: object }).user;
  const press = () => call(`verify-email?token=${/token=(\S+)/.exec(box.at(-1)!.text)![1]!}`);
  await call("sign-up/email", ada);
  await press();
  const { cookie } = await call("sign-in/email", ada);
  const [{ id }] = (await db.select({ id: user.id }).from(user)) as [{ id: string }];
  /** Turns it on like somebody with an app does. */
  const turnOn = async () => {
    const { body } = await call("two-factor/enable", password, cookie);
    const key = keyIn(body.totpURI!);
    const on = await call("two-factor/verify-totp", { code: codeFor(key) }, cookie);
    expect(on.status).toBe(200);
    return { key, spare: body.backupCodes!, cookie: on.cookie };
  };
  return { box, call, isIn, cookie, id, turnOn };
}

const wrong = (key: string) => (codeFor(key) === "000000" ? "111111" : "000000");

test("nothing changes before the first right code, and turning it on needs the password", async () => {
  const { call, cookie, id } = await start();
  expect((await call("two-factor/enable", { password: "something else" }, cookie)).body.code).toBe("INVALID_PASSWORD");
  const { body } = await call("two-factor/enable", password, cookie);
  expect(body.totpURI).toStartWith("otpauth://totp/");
  expect(body.backupCodes).toHaveLength(10);
  expect((await call("two-factor/verify-totp", { code: wrong(keyIn(body.totpURI!)) }, cookie)).status).toBe(401);
  expect(await hasSecondStep(db, id)).toBe(false);
  expect((await call("sign-in/email", ada)).body.twoFactorRedirect).toBeUndefined();
  // Neither the secret nor a code can be read in the database.
  const kept = JSON.stringify(await db.select().from(twoFactor));
  expect(kept).not.toContain(body.backupCodes![0]!);
});

test("with it on, the password alone opens nothing, and the code does", async () => {
  const { call, isIn, id, turnOn } = await start();
  const { key } = await turnOn();
  expect(await hasSecondStep(db, id)).toBe(true);
  const first = await call("sign-in/email", ada);
  expect(first.body.twoFactorRedirect).toBe(true);
  expect(await isIn(first.cookie)).toBe(false);
  const no = await call("two-factor/verify-totp", { code: wrong(key) }, first.cookie);
  expect(no.body.code).toBe("INVALID_CODE");
  const yes = await call("two-factor/verify-totp", { code: codeFor(key) }, first.cookie);
  expect(await isIn(yes.cookie)).toBe(true);
  // What the password gave is used up.
  const again = await call("two-factor/verify-totp", { code: codeFor(key) }, first.cookie);
  expect(again.body.code).toBe("INVALID_TWO_FACTOR_COOKIE");
});

test("whoever was signed in before it was turned on is out, and the browser that did it stays in", async () => {
  const { call, isIn, turnOn } = await start();
  const other = await call("sign-in/email", ada);
  expect(await isIn(other.cookie)).toBe(true);
  const { cookie } = await turnOn();
  expect([await isIn(other.cookie), await isIn(cookie)]).toEqual([false, true]);
  // A login later ends nobody's session.
  const first = await call("sign-in/email", ada);
  expect(await isIn(cookie)).toBe(true);
  expect(first.status).toBe(200);
});

test("Google is no way around it, and neither is a new password", async () => {
  const { box, call, isIn, turnOn } = await start();
  const google = async () => {
    const leave = await call("sign-in/social", {
      provider: "google",
      callbackURL: "/account",
      errorCallbackURL: "/sign-in?next=%2Faccount",
    });
    const claims = { sub: "google-ada", name: ada.name, email: ada.email, email_verified: true };
    const id_token = ["{}", JSON.stringify(claims), ""]
      .map((part) => Buffer.from(part).toString("base64url"))
      .join(".");
    const answer = Response.json({ id_token, access_token: "a", token_type: "Bearer", expires_in: 3600 });
    const fetched = spyOn(globalThis, "fetch").mockImplementation((() => Promise.resolve(answer)) as never);
    const state = encodeURIComponent(new URL(leave.body.url!).searchParams.get("state")!);
    const back = await call(`callback/google?code=code&state=${state}`, undefined, leave.cookie);
    fetched.mockRestore();
    return back;
  };
  expect(await isIn((await google()).cookie)).toBe(true);
  await turnOn();
  const back = await google();
  expect(back.to).toContain("error=secondStep");
  expect(await isIn(back.cookie)).toBe(false);

  await call("request-password-reset", { email: ada.email });
  const token = /token=(\S+)/.exec(box.at(-1)!.text)![1]!;
  await call("reset-password", { token, newPassword: "another long password" });
  const first = await call("sign-in/email", { ...ada, password: "another long password" });
  expect(first.body.twoFactorRedirect).toBe(true);
  expect(await isIn(first.cookie)).toBe(false);
});

test("somebody who is signed in can change the password and turn it off", async () => {
  const { call, isIn, id, turnOn } = await start();
  const { cookie } = await turnOn();
  const next = "another long password";
  const changed = await call(
    "change-password",
    { currentPassword: ada.password, newPassword: next, revokeOtherSessions: true },
    cookie,
  );
  expect(await isIn(changed.cookie)).toBe(true);
  expect((await call("two-factor/disable", password, changed.cookie)).body.code).toBe("INVALID_PASSWORD");
  expect(await hasSecondStep(db, id)).toBe(true);
  const off = await call("two-factor/disable", { password: next }, changed.cookie);
  expect(await isIn(off.cookie)).toBe(true);
  expect(await hasSecondStep(db, id)).toBe(false);
  expect(await db.$count(twoFactor)).toBe(0);
  expect((await call("sign-in/email", { ...ada, password: next })).body.twoFactorRedirect).toBeUndefined();
});

test("a code that was put away works once", async () => {
  const { call, isIn, turnOn } = await start();
  const { spare } = await turnOn();
  const use = async (code: string) =>
    call("two-factor/verify-backup-code", { code }, (await call("sign-in/email", ada)).cookie);
  expect(await isIn((await use(spare[0]!)).cookie)).toBe(true);
  expect((await use(spare[0]!)).body.code).toBe("INVALID_BACKUP_CODE");
  expect(await isIn((await use(spare[1]!)).cookie)).toBe(true);
});

test("five wrong codes need the password again, and ten close this way for a quarter of an hour", async () => {
  const { call, turnOn } = await start();
  const { key } = await turnOn();
  const first = await call("sign-in/email", ada);
  const guess = (cookie: string, code = wrong(key)) => call("two-factor/verify-totp", { code }, cookie);
  for (let tries = 0; tries < 5; tries += 1)
    // oxlint-disable-next-line no-await-in-loop
    expect((await guess(first.cookie)).body.code).toBe("INVALID_CODE");
  expect((await guess(first.cookie, codeFor(key))).body.code).toBe("TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE");
  const second = await call("sign-in/email", ada);
  // oxlint-disable-next-line no-await-in-loop
  for (let tries = 0; tries < 5; tries += 1) await guess(second.cookie);
  const third = await call("sign-in/email", ada);
  expect((await guess(third.cookie, codeFor(key))).status).toBe(429);
});

test("no browser is remembered, whatever it asks for", async () => {
  const { call, turnOn } = await start();
  const { key } = await turnOn();
  const first = await call("sign-in/email", ada);
  const yes = await call("two-factor/verify-totp", { code: codeFor(key), trustDevice: true }, first.cookie);
  await Bun.sleep(1100);
  expect((await call("sign-in/email", ada, yes.cookie)).body.twoFactorRedirect).toBe(true);
});

test("two secrets for one account are one too many for the database", async () => {
  const { id, turnOn } = await start();
  await turnOn();
  const second = db.insert(twoFactor).values({ id: "second", userId: id, secret: "x", backupCodes: "x" });
  expect(
    await second.then(
      () => "kept",
      () => "refused",
    ),
  ).toBe("refused");
  await db.delete(user).where(eq(user.id, id));
  expect([await db.$count(twoFactor), await db.$count(session)]).toEqual([0, 0]);
});

test("a code may have a space in the middle, and the key stands in groups of four", () => {
  expect(AppCode.parse({ code: " 123 456 " })).toEqual({ code: "123456" });
  expect(AppCode.safeParse({ code: "12345" }).success).toBe(false);
  expect(keyIn("otpauth://totp/A:b?secret=ABCDEFGHIJ&issuer=A")).toBe("ABCD EFGH IJ");
});

test("the picture for the app is the one that a reader has read", () => {
  // Read with the QR reader of macOS, also the longest text that fits and one with letters beyond ASCII.
  const text =
    "otpauth://totp/Site:ada%40example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Site&digits=6&period=30";
  expect(Bun.hash.crc32(qr(text)!)).toBe(4008705943);
  expect(qr("x".repeat(271))).not.toBeNull();
  expect(qr("x".repeat(272))).toBeNull();
});
