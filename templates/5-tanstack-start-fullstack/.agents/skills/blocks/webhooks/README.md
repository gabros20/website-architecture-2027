# Webhooks

Another service tells you that something happened: a payment, a sent mail, a new commit. Three things go wrong: anybody can send one, the same one comes twice, and yours fails halfway.

- **Check the signature over the text as it came**, before parsing it. This code reads the [Standard Webhooks](https://www.standardwebhooks.com) format, which Resend, Clerk, OpenAI, Polar and many others send. Stripe has its own, and [selling](../selling/README.md) reads it.
- **Do the work and remember the id in one transaction.** A repeat then finds the id. When the work fails, both are gone and the next try starts clean.
- **Answer fast.** Anything slow becomes a job in the same transaction ([jobs](../jobs/README.md)).
- Events come in any order. Read the current state from the service when it matters, such as a subscription.

## What is in it

| | |
| --- | --- |
| Used by | [selling](../selling/README.md) |
| Pages | none |
| Tables | `webhooks` |
| To call from your code | `answerWebhook`, `once`, `saidBy`, `signed` |
| Tests | `src/features/webhooks/http.test.ts` |

## Where it stops

- It receives. Sending events to others is a job of yours, see [public-api](../public-api/README.md).
- It knows one kind of signature, Standard Webhooks.
- The ids of events stay. With [jobs](../jobs/README.md) add `{ column: webhooks.createdAt, days: 40 }` in a `keep.server.ts` of this folder. [selling](../selling/README.md) does it for those of Stripe, and leaves yours alone.

## Build on it

- **Your first service** is an address that gives the request to `answerWebhook(request, { db, from, secret, work })`. `work` gets the transaction and the event.
- **Another service** is another address with its own name in `from`, its own secret and its own `work`. The secret is a line in `env.server.ts`. While it is missing, every event is refused and the log says why.
- **Another signature:** write your own `signed` beside it, read with `saidBy`, and call `once` with `<service>:<id>`. `fromStripe` in [selling](../selling/README.md) is an example.
- **Keep:** no secret means no entry, the signature is checked over the text as it came, and the id is saved in the transaction of the work.
