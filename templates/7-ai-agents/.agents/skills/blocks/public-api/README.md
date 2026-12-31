# A public API and API keys

Your own pages use server functions or actions. An address in `api/` is for programs: scripts of your customers, other services, a phone app.

Needs [teams](../teams/README.md), [lists](../lists/README.md) and [limits](../limits/README.md) for its example.

- A key works like the person who made it, so everything goes through the same `store.server.ts` with that person's id.
- Show a key once and keep only its hash. A copy of your database then opens nothing.
- The key goes into the `Authorization` header. A cookie never counts here, so no other site can use it.
- What you publish stays. Put `/v1/` into the address, add fields freely, never rename or remove one.
- **A phone app** signs people in with the `bearer` plugin of Better Auth in `auth.server.ts`. The answer to a sign-in carries the token in `set-auth-token`, the app keeps it in the keychain and sends it as `Authorization: Bearer …`. `getSession` then knows the person, and so does everything built on it.

## What is in it

| | |
| --- | --- |
| Brings along | [limits](../limits/README.md), [lists](../lists/README.md), [teams](../teams/README.md) |
| Pages | none |
| Tables | `api_keys` |
| To call from your code | `createKey`, `deleteKey`, `keysOf`, `personOf` |
| Tests | `src/features/api/projects.test.ts` |

## Where it stops

- One address stands here as the example, for the projects of a team.
- There is no page to make a key. `createKey`, `keysOf` and `deleteKey` wait for yours.
- A key may do whatever its person may do, and it doesn't run out.
- It answers when it is asked. It tells other services nothing by itself.

## Build on it

- **Another address:** copy `projects.server.ts`. Person, limit, input, then the same `store.server.ts` that your pages use.
- **A key that only reads** is a column in `api_keys` that `personOf` gives back with the person, and a question in each address that writes.
- **A key that ends** is a date in the same table and in the `where` of `personOf`.
- **Telling others** is a job for each receiver, signed as in [webhooks](../webhooks/README.md), so a receiver that is down gets it later.
- **Keep:** what is under `/v1/` only grows, and every address asks `personOf`: it also knows who is suspended.
