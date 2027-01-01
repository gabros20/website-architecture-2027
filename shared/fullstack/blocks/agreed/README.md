# Who agreed to what, and when

A newsletter, the terms of a tool, "I want it now and give up my 14 days". Sooner or later somebody asks: did this person agree, to which words, and when? A checkbox in a form that nobody writes down is no answer. In the EU the proof is your job, and taking it back has to be as easy as agreeing.

- **The words themselves are kept,** in the language that was shown, and not only "version 3". So it can be shown years later, whatever the page says by then.
- **A new row for each time.** Agreeing again after taking it back, or to new terms, doesn't cover up what was before.
- **Ask in the query:** `agrees(db, who, "newsletter")` goes into the `where` of everything you send.
- **New terms are a new name,** such as `terms:2027-01`. Whoever has no row for it is asked again.
- **The owner is a name,** as in [access](../access/README.md): `user:…`, or `mail:` with the hash of an address for somebody without an account.
- For a newsletter, write the row when the link in the first mail is opened, and not when the form is sent: anybody can type any address.
- It stays when an account is deleted, with the id and no name. How long you need the proof is a question for your lawyer. Then give it a line in `keep.server.ts`.

```ts
import { user } from "../account/tables.server.ts";

const words = t.newsletter.agree; // "Send me the newsletter. I can stop it in every mail."
await agree(tx, `user:${userId}`, "newsletter", words);

const readers = await db.select({ email: user.email }).from(user)
  .where(and(eq(user.emailVerified, true), agrees(db, sql`'user:' || ${user.id}`, "newsletter")));
```

## What is in it

| | |
| --- | --- |
| Pages | none |
| Tables | `agreed` |
| To call from your code | `agree`, `agreedBy`, `agrees`, `takeBack` |
| Tests | `src/features/agreed/agreed.test.ts` |

## Where it stops

- It has no page, no checkbox and no mail. It is the proof, and the form around it is yours.
- It isn't a cookie banner.
- Which words you need, and how long you keep them, is a question for your lawyer.

## Build on it

- **A newsletter** takes four pieces: a form from [forms](../forms/README.md), a first mail with `later` from [jobs](../jobs/README.md), `agree` when its link is opened, and `agrees` in the query that sends. Put a link to `takeBack` into every mail.
- **A page that shows a person what they agreed to** is `agreedBy(db, who)`: the words, when, and whether they took it back.
- **New terms** get a new name and a page that asks everybody who has no row for it.
- **Keep:** save the words that the person saw, taken from the words file at that moment.
