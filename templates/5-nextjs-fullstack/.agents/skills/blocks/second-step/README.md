# A second step when somebody signs in

After the password the login asks for six digits from an app. A password that leaked, or that somebody has typed into the wrong page, opens nothing by itself any more.

- Everybody can turn it on for themselves, on the account page. **Staff must:** [staff](../staff/README.md) brings this block along, and nobody is staff without it.
- Turning it on needs the password, and nothing changes before the first right code. An app with a wrong key would lock its owner out.
- When it goes on, every other session ends. Whoever was in the account before never showed a code.
- **With it on, there is no other way in.** The plugin of Better Auth asks after a password only, so a login with Google would go past it. Here every session that doesn't begin with the code is refused, also from a way in that you add later.
- Ten codes for the day when the phone is gone. They are shown once, and each works once.
- Five wrong codes need the password again, and ten close this way for a quarter of an hour.
- The secret and the ten codes are encrypted in the database. The picture for the app is drawn in the browser, so no other service ever sees the key.

## What is in it

| | |
| --- | --- |
| Used by | [staff](../staff/README.md) |
| Pages | `/second-step` |
| Tables | `two_factor` |
| Tests | `src/features/second-step/second-step.test.ts`, `tests/e2e/second-step.spec.ts` |

## Where it stops

- **Phone and codes both gone:** nobody gets in through a page. Be sure who is asking, by a way that you have written down, and then turn it off in the database: `delete from two_factor where user_id = (select id from "user" where email = '…')` and `update "user" set two_factor_enabled = false where email = '…'`, both in one transaction.
- **A new `BETTER_AUTH_SECRET` makes the secrets unreadable.** Everybody with a second step then needs the two lines above, staff too.
- It stops somebody with a password. It doesn't stop a copy of our login page that passes the code on within half a minute, and a code that somebody has just watched works once more in that time. Passkeys stop both.
- No browser is remembered. A session lasts a week, so that is how often somebody types a code.
- An account that only came with Google has to set a password first, and comes in with that from then on.
- API keys and connected apps work without it. They were made by somebody who was signed in.
- No mail says that it was turned on or off.

## While a page is open

- **It is turned on somewhere else:** every other page is signed out with its next click.
- **The page for the code stays open for ten minutes:** the next code is refused, and the page says to start again with the password.
- **Two pages turn it on at once:** the key that was asked for last is the right one, and the first right code for it counts.

## Build on it

- **Passkeys** are another plugin of Better Auth. Add its address to `doors` in `second-step.server.ts`, or nobody with a second step gets in that way.
- **Somebody else who must have it,** such as the owner of a team: ask `hasSecondStep(db, userId)` in the query or the guard, as `asStaff` does.
- **A mail when it changes** goes into `user.update.after` in the same file.
- **Your own browser tests** get the six digits with `codeFor(key)` from `tests/e2e/code.ts`.
- **Keep:** a session begins at one of the `doors` or nowhere, and turning it on ends all others.

## In your files

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { secondStepProblems, secondStepWords } from "./second-step.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  secondStep: secondStepWords,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...secondStepProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { secondStepProblems, secondStepWords } from "./second-step.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  secondStep: secondStepWords,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...secondStepProblems,
```

```ts into="src/features/account/tables.server.ts" after='  emailVerified: boolean("email_verified").default(false).notNull(),'
  twoFactorEnabled: boolean("two_factor_enabled").default(false).notNull(),
```

```ts into="src/features/account/account.ts" before='import { fallback, z } from "../../lib/zod.ts";'
import { toSecondStep } from "../second-step/step.ts";
```

```ts into="src/features/account/account.ts" after='  "change-password": "POST",'
  "two-factor/enable": "POST",
  "two-factor/disable": "POST",
  "two-factor/verify-totp": "POST",
  "two-factor/verify-backup-code": "POST",
```

```ts into="src/features/account/account.ts" after='const changesWho: AuthCall[] = ["sign-in/email", "sign-up/email", "sign-out", "delete-user"];'
changesWho.push("two-factor/verify-totp", "two-factor/verify-backup-code");
```

```ts into="src/features/account/account.ts" before="  got?.(said);"
  if (said.twoFactorRedirect) return toSecondStep(body);
```

```ts into="src/server/auth.server.ts" before='import { authOptions, googleKeys } from "./auth-options.server.ts";'
import { secondStep } from "../features/second-step/second-step.server.ts";
```

```ts into="src/server/auth.server.ts" after="    plugins: ["
      ...secondStep(),
```

```tsx into="src/routes/_signed-in/account.tsx" before='import { titled } from "../../lib/seo.ts";' only="tanstack"
import { readSecondStep } from "../../features/second-step/functions.ts";
import { SecondStep } from "../../features/second-step/SecondStep.tsx";
```

```tsx into="src/routes/_signed-in/account.tsx" after="      hasPassword," only="tanstack"
      isOn: await readSecondStep(),
```

```tsx into="src/routes/_signed-in/account.tsx" after="      {hasPassword ? <ChangePassword t={t.change} /> : <NoPassword mail={mail} t={t.google} />}" only="tanstack"
      <SecondStep isOn={Route.useLoaderData().isOn} hasPassword={hasPassword} t={words.secondStep} />
```

```tsx into="src/app/[lang]/account/page.tsx" before='import { unlisted } from "../../../lib/seo.ts";' only="nextjs"
import { hasSecondStep } from "../../../features/second-step/second-step.server.ts";
import { SecondStep } from "../../../features/second-step/SecondStep.tsx";
import { getDb } from "../../../server/db.server.ts";
```

```tsx into="src/app/[lang]/account/page.tsx" after="  const hasPassword = await ownPassword();" only="nextjs"
  const isOn = await hasSecondStep(await getDb(), user.id);
```

```tsx into="src/app/[lang]/account/page.tsx" after="      {hasPassword ? <ChangePassword t={t.change} /> : <NoPassword mail={mailWorks()} t={t.google} />}" only="nextjs"
      <SecondStep isOn={isOn} hasPassword={hasPassword} t={words.secondStep} />
```
