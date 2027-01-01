# A new name, a new email address

People marry, leave a company and mistype their name on the first day. The account page only shows both.

- A name is only text: check it, store it, done.
- An address is the key to the account, because the link to a new password goes there. So the old address has to agree first. Otherwise somebody at an unlocked computer could take the account for good. Then the new address has to prove that it exists. Only after both does anything change.
- A new password ends a change that has begun. Otherwise somebody who was in the account for a minute could still take it an hour later.
- Whoever asks for an address that already has an account gets the same answer, and no mail goes out.
- Somebody who can't read the old address any more needs a person: let your staff ([staff](../staff/README.md)) do it, after a check that you have written down.
- The mail to the old address names the new one and says what to do if it wasn't you.
- Paid plans and newsletters keep their own copy of the address. Change it there too, in `afterEmailVerification` of `emailVerification`.

## What is in it

| | |
| --- | --- |
| Pages | `/new-email` |
| Tests | `src/features/profile/profile.test.ts`, `tests/e2e/profile.spec.ts` |

## Where it stops

- Both forms stand on the account page. Without mail the one for the address isn't there, because nobody could prove an address.
- A new address needs mail that works, and somebody who can still read the old one.
- Stripe keeps the address that somebody paid with. Bills go there until they change it on the page of Stripe that [selling](../selling/README.md) opens.
- There is no picture, and nothing about a person but name and address.

## While a page is open

- **The password changes while a link is on its way:** the link is over, whoever asked for it.
- **Somebody else takes the address first:** the link changes nothing.

## Build on it

- **More about a person,** such as a phone number or a company, goes into a table of its own with the id of the account. The login doesn't load it then, and no call to the login service can change it.
- **A picture** is a file from [uploads](../uploads/README.md) and its key in that table.
- **Keep:** the old address agrees first, then the new one proves that it exists, and both links end with the password.

## In your files

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { profileWords } from "./profile.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  profile: profileWords,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { profileWords } from "./profile.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  profile: profileWords,
```

```ts into="src/features/account/account.ts" after='  "change-password": "POST",'
  "change-email": "POST",
```

```ts into="src/server/auth.server.ts" before='import { authOptions, googleKeys } from "./auth-options.server.ts";'
import { newAddress } from "../features/profile/profile.server.ts";
```

```ts into="src/server/auth.server.ts" after="    plugins: ["
      ...(mailWorks() ? [newAddress(sendMail)] : []),
```

```tsx into="src/routes/_signed-in/account.tsx" before='import { titled } from "../../lib/seo.ts";' only="tanstack"
import { Profile } from "../../features/profile/Profile.tsx";
```

```tsx into="src/routes/_signed-in/account.tsx" after="      </dl>" only="tanstack"
      <Profile name={user.name} mail={mail} t={words.profile} />
```

```tsx into="src/app/[lang]/account/page.tsx" before='import { unlisted } from "../../../lib/seo.ts";' only="nextjs"
import { Profile } from "../../../features/profile/Profile.tsx";
```

```tsx into="src/app/[lang]/account/page.tsx" after="      </dl>" only="nextjs"
      <Profile name={user.name} mail={mailWorks()} t={words.profile} />
```
