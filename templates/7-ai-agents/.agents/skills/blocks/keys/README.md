# API keys

A program works for a person and can't sign in: a script, another service, a tool of an agent. It gets a key, and the key is that person, for reading only or for everything, and for a year.

- A key works like the person who made it, so everything goes through the same `store.server.ts` with that person's id.
- A new password through a link in the mailbox ends all keys: somebody who was in the account may have made one. Changing the password while signed in keeps them, so the account page has a link to `/keys` beside that form.
- Show a key once and keep only its hash. A copy of your database then opens nothing.
- The key goes into the `Authorization` header. A cookie never counts here, so no other site can use it.

```ts
const userId = await personOf(db, request, "write");
if (!userId) return new Response("", { status: 401 });
```

## What is in it

| | |
| --- | --- |
| Used by | [public-api](../public-api/README.md) |
| Pages | `/keys` (signed in) |
| Tables | `api_keys` |
| To call from your code | `createKey`, `deleteKey`, `dropKeys`, `keysOf`, `personOf` |
| Adds itself to | `server/keep.ts` |
| Tests | `src/features/keys/store.test.ts`, `tests/e2e/keys.spec.ts` |

## Where it stops

- Somebody can have 20 keys, and each has an end: 30 days, 90 days or a year.
- A key outlives the login it was made with. So `/keys` makes one only within five minutes after signing in, and a stolen login can't make itself one for a year.
- Nobody gets a mail when a key is made.
- There are two rights, `read` and `write`. Whoever may write may do whatever the person may do.
- An address answers 401 for every key that doesn't fit, whether it is wrong, over or may only read.
- It knows people and no teams. What a team owns is reached through somebody who is in it, and stops when they leave.

## While a page is open

- **The login gets older than five minutes:** the form says that they have to sign in again, and no key is made.
- **The answer got lost:** the key is in the list, and nobody has seen it. Delete it and make another one.
- **Somebody deleted it in another tab:** the page says that something has changed, and shows the list as it is.

## Build on it

- **More rights,** such as one for invoices: another word in `may`, and the comparison in `personOf`. Wait until two addresses really need different ones.
- **A new key for an old one** is `createKey`, then `deleteKey` when the script has it. Both work in between.
- **A mail about a new key** is a line in `makeKey` and `saveKey`, with `later` from [jobs](../jobs/README.md).
- **Something else that only a fresh login may do** asks `isFresh()` from `features/account/user.server.ts` in the same way.
- **An address that takes one:** [public-api](../public-api/README.md).
- **Keep:** every address asks `personOf` and says what it is about to do. It also knows who is suspended and which keys are over.

## In your files

```ts into="src/server/auth-options.server.ts" after='import { leave } from "../features/account/acting.server.ts";'
import { dropKeys } from "../features/keys/store.server.ts";
```

```ts into="src/server/auth-options.server.ts" after="          await dropLinks(user.id);"
          await dropKeys(db, user.id);
```

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { keyProblems, keyWords } from "./keys.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  keys: keyWords,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...keyProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { keyProblems, keyWords } from "./keys.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  keys: keyWords,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...keyProblems,
```

```tsx into="src/routes/_signed-in/account.tsx" before='import { titled } from "../../lib/seo.ts";' only="tanstack"
import { ToKeys } from "../../features/keys/Keys.tsx";
```

```tsx into="src/routes/_signed-in/account.tsx" before="      <DeleteAccount" only="tanstack"
      <ToKeys t={words.keys} />
```

```tsx into="src/app/[lang]/account/page.tsx" before='import { unlisted } from "../../../lib/seo.ts";' only="nextjs"
import { ToKeys } from "../../../features/keys/Keys.tsx";
```

```tsx into="src/app/[lang]/account/page.tsx" before="      <DeleteAccount" only="nextjs"
      <ToKeys t={words.keys} />
```
