# Limits for visitors and people

For everything that costs you money or can be abused: forms, mails, AI answers, exports, your API. "20 a minute."

- One statement counts and decides, so clicks at the same moment can't slip past, and it holds across several servers.
- `visitorOf(request)` stands for somebody without an account. The database gets a hash that nobody can turn back into an address.
- The address comes from `X-Forwarded-For`, which the proxies of `deploy/` and Vercel write themselves. Another server in front of them has to be in `TRUSTED_PROXIES`, or all visitors share one count.
- What somebody paid for is not a limit but a balance: [access](../access/README.md).

## What is in it

| | |
| --- | --- |
| Used by | [ai](../ai/README.md), [booking](../booking/README.md), [forms](../forms/README.md), [ops](../ops/README.md), [public-api](../public-api/README.md), [selling](../selling/README.md), [teams](../teams/README.md) |
| Pages | none |
| Tables | `limits` |
| To call from your code | `allow`, `visitorOf` |
| Adds itself to | `server/keep.ts` |
| Tests | `src/features/limits/store.test.ts` |

## Where it stops

- The count begins anew when its time is over. So around that moment somebody can do twice as much for a short time.
- Every try is a write in your database. It protects your money and your mailbox. Against a flood of thousands of requests a second take the protection of your host or proxy.
- Many people behind one address, such as a school, share one count.

## Build on it

- **Another limit** is one line at the place that costs something: ``allow(db, `export:${userId}`, { most: 5, seconds: 3600 })``. The key says who shares it.
- **Two at once,** one for the visitor and one for everybody, are two calls. The second one also stops many visitors together.
- **More for people who pay:** ask `may` from [access](../access/README.md) first, and choose the number.
- **Keep:** ask before the work, and in one call. Reading first and counting later lets clicks at the same moment through.
