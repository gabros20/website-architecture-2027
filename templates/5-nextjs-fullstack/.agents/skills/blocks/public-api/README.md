# A public API

Your own pages use server functions or actions. An address in `api/` is for programs: scripts of your customers, other services, a phone app.

The example is the projects of a team, at `/api/v1/projects`. Who asks is in [keys](../keys/README.md).

- What you publish stays. Put `/v1/` into the address, add fields freely, never rename or remove one.
- **A phone app** signs people in with the `bearer` plugin of Better Auth in `auth.server.ts`. The answer to a sign-in carries the token in `set-auth-token`, the app keeps it in the keychain and sends it as `Authorization: Bearer …`. `getSession` then knows the person, and so does everything built on it.

## What is in it

| | |
| --- | --- |
| Brings along | [keys](../keys/README.md), [limits](../limits/README.md), [lists](../lists/README.md), [teams](../teams/README.md) |
| Pages | none |
| Addresses | `/api/v1/projects` |
| To call from your code | `answerProjects` |
| Tests | `src/features/api/projects.test.ts`, `tests/e2e/public-api.spec.ts` |

## Where it stops

- One address stands here as the example, for the projects of a team.
- It answers when it is asked. It tells other services nothing by itself.

## Build on it

- **Another address:** copy `projects.server.ts` and its route. Person, limit, input, then the same `store.server.ts` that your pages use.
- **Telling others** is a job for each receiver, signed as in [webhooks](../webhooks/README.md), so a receiver that is down gets it later.
- **Keep:** what is under `/v1/` only grows, and every address asks `personOf` before anything else.
