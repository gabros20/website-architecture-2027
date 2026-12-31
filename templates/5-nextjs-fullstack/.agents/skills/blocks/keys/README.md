# API keys

A program works for a person and can't sign in: a script, another service, a tool of an agent. It gets a key, and the key is that person.

- A key works like the person who made it, so everything goes through the same `store.server.ts` with that person's id.
- Show a key once and keep only its hash. A copy of your database then opens nothing.
- The key goes into the `Authorization` header. A cookie never counts here, so no other site can use it.

```ts
const userId = await personOf(db, request);
if (!userId) return new Response("", { status: 401 });
```

## What is in it

| | |
| --- | --- |
| Used by | [public-api](../public-api/README.md) |
| Pages | none |
| Tables | `api_keys` |
| To call from your code | `createKey`, `deleteKey`, `keysOf`, `personOf` |
| Tests | `src/features/keys/store.test.ts` |

## Where it stops

- There is no page to make a key. `createKey`, `keysOf` and `deleteKey` wait for yours.
- A key may do whatever its person may do, and it doesn't run out.
- It knows people and no teams. What a team owns is reached through somebody who is in it, and stops when they leave.

## Build on it

- **A key that only reads** is a column in `api_keys` that `personOf` gives back with the person, and a question in each address that writes.
- **A key that ends** is a date in the same table and in the `where` of `personOf`.
- **An address that takes one:** [public-api](../public-api/README.md).
- **Keep:** every address asks `personOf` and nothing else. It also knows who is suspended.
