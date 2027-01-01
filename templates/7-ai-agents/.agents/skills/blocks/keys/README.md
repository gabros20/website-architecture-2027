# API keys

A program works for a person and can't sign in: a script, another service, a tool of an agent. It gets a key, and the key is that person, for reading only or for everything, and for a year.

- A key works like the person who made it, so everything goes through the same `store.server.ts` with that person's id.
- A new password through a link in the mailbox ends all keys: somebody who was in the account may have made one. Changing the password while signed in keeps them, so your page with the keys belongs beside that form.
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
| Pages | none |
| Tables | `api_keys` |
| To call from your code | `createKey`, `deleteKey`, `dropKeys`, `keysOf`, `personOf` |
| Adds itself to | `server/keep.ts` |
| Tests | `src/features/keys/store.test.ts` |

## Where it stops

- There is no page to make a key. `createKey`, `keysOf` and `deleteKey` wait for yours.
- There are two rights, `read` and `write`. Whoever may write may do whatever the person may do.
- An address answers 401 for every key that doesn't fit, whether it is wrong, over or may only read.
- It knows people and no teams. What a team owns is reached through somebody who is in it, and stops when they leave.

## Build on it

- **More rights,** such as one for invoices: another word in `may`, and the comparison in `personOf`. Wait until two addresses really need different ones.
- **A new key for an old one** is `createKey`, then `deleteKey` when the script has it. Both work in between.
- **Your page** has `usedAt`: a key that nobody has used for months can go.
- **An address that takes one:** [public-api](../public-api/README.md).
- **Keep:** every address asks `personOf` and says what it is about to do. It also knows who is suspended and which keys are over.

## In your files

```ts into="src/server/auth-options.server.ts" after='import { leave } from "../features/account/acting.server.ts";'
import { dropKeys } from "../features/keys/store.server.ts";
```

```ts into="src/server/auth-options.server.ts" after="          await dropLinks(user.id);"
          await dropKeys(db, user.id);
```
