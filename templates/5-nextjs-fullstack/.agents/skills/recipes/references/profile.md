# A new name, a new email address

People marry, leave a company and mistype their name on the first day. The account page only shows both.

- A name is only text: check it, store it, done.
- An address is the key to the account, because the link to a new password goes there. So the old address has to agree first. Otherwise somebody at an unlocked computer could take the account for good. Then the new address has to prove that it exists. Only after both does anything change.
- Whoever asks for an address that already has an account gets the same answer, and no mail goes out.
- Somebody who can't read the old address any more needs a person: let your staff ([staff.md](staff.md)) do it, after a check that you have written down.
- Paid plans and newsletters keep their own copy of the address. Change it there too, in `afterEmailVerification` of `emailVerification`.

## What is in it

| | |
| --- | --- |
| Pages | none |
| Tests | `src/features/profile/profile.test.ts` |

## Where it stops

- The forms are yours, see "Put it in place" below. Here are the two calls and the mail.
- A new address needs mail that works, and somebody who can still read the old one.
- There is no picture, and nothing about a person but name and address.

## Build on it

- **More about a person,** such as a phone number or a company, goes into a table of its own with the id of the account. The login doesn't load it then, and no call to the login service can change it.
- **A picture** is a file from [uploads.md](uploads.md) and its key in that table.
- **Keep:** the old address agrees first, then the new one proves that it exists.

## The code

```ts title="src/features/profile/profile.ts"
import { z } from "../../lib/zod.ts";

export const NewName = z.object({
  name: z.string().check(z.trim(), z.minLength(2, "name"), z.maxLength(100, "longName")),
});
export const NewEmail = z.object({ newEmail: z.email("email") });
```

```ts title="src/features/profile/profile.server.ts"
import { eq } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import type { Mail } from "../../server/mail.server.ts";
import { user } from "../account/tables.server.ts";

/** `userId` is whoever asks, never something from the form. */
export const rename = (db: Db, userId: string, name: string) =>
  db.update(user).set({ name }).where(eq(user.id, userId));

/** For `user.changeEmail` of the login service. This mail goes to the address of today. After a click on its page the
 * service writes to the new one, with the mail that every new account gets. */
export const movable = (send: (mail: Mail) => Promise<void>) => ({
  enabled: true,
  sendChangeEmailConfirmation: ({ user: { email }, token }: { user: { email: string }; token: string }) =>
    send({
      to: email,
      subject: "Do you want to change your email address?",
      text: `Somebody asked to use another email address for your account. If it was you, go on here:\n\n${env().SITE_URL}/confirm-email?${new URLSearchParams({ token })}\n\nIf it wasn't you, change your password. Nothing has changed yet.`,
    }),
});
```

```ts title="src/features/profile/profile.test.ts"
import { afterEach, beforeAll, expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { authOptions } from "../../server/auth-options.server.ts";
import type { Db } from "../../server/db.server.ts";
import type { Mail } from "../../server/mail.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import { user } from "../account/tables.server.ts";
import { movable, rename } from "./profile.server.ts";
import { NewName } from "./profile.ts";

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

async function start() {
  const box: Mail[] = [];
  const send = (mail: Mail) => Promise.resolve(void box.push(mail));
  const options = authOptions(db, { send });
  const auth = betterAuth({
    ...options,
    user: { ...options.user, changeEmail: movable(send) },
    rateLimit: { enabled: false },
    logger: { disabled: true },
  });
  const call = async (path: string, body?: object, cookie = "") => {
    const answer = await auth.handler(
      new Request(`${site}/api/auth/${path}`, {
        method: body ? "POST" : "GET",
        headers: { "content-type": "application/json", origin: site, cookie },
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
  return { box, call, press, cookie };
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

test("a name is checked and changes for one person only", async () => {
  await start();
  await db.insert(user).values({ id: "ben", name: "Ben", email: "ben@example.com" });
  for (const name of [" ", "x", "x".repeat(101)]) expect(NewName.safeParse({ name }).success).toBe(false);
  await rename(db, "ben", NewName.parse({ name: " Ben Lind " }).name);
  expect((await db.select().from(user).where(eq(user.id, "ben")))[0]?.name).toBe("Ben Lind");
  expect((await people()).map(({ name }) => name).toSorted()).toEqual(["Ada Kern", "Ben Lind"]);
});
```

## Put it in place

1. In `create` of `src/server/auth.server.ts`, when mail works: `user: { ...options.user, changeEmail: movable(sendMail) }`, where `options` is what `authOptions` gave.
2. `"change-email": "POST"` in `authCalls` of `features/account/account.ts`. Give it the same limit as `/change-password` in `customRules` of `auth-options.server.ts`: each call sends a mail.
3. The form of the address on the account page is an `AuthForm` like the others, with `call="change-email"` and `schema={NewEmail}`. When it is done, say that a mail went to the address of today.
4. The form of the name calls `rename` with the id of whoever is signed in: through `change(NewName, …)` in Next.js, through a server function with `[signedIn]` in TanStack Start.
5. Move the text of the mail into `words/mails.ts`, in every language.
