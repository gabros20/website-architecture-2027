# A new name, a new email address

People marry, leave a company and mistype their name on the first day. The account page only shows both.

- A name is only text: check it, store it, done.
- An address is the key to the account, because the link to a new password goes there. So the old address has to agree first. Otherwise somebody at an unlocked computer could take the account for good. Then the new address has to prove that it exists. Only after both does anything change.
- A new password ends a change that has begun. Otherwise somebody who was in the account for a minute could still take it an hour later.
- Whoever asks for an address that already has an account gets the same answer, and no mail goes out.
- Somebody who can't read the old address any more needs a person: let your staff ([staff](../staff/README.md)) do it, after a check that you have written down.
- Paid plans and newsletters keep their own copy of the address. Change it there too, in `afterEmailVerification` of `emailVerification`.

## What is in it

| | |
| --- | --- |
| Pages | none |
| Tests | `src/features/profile/profile.test.ts` |

## Where it stops

- The forms are yours, see "Put it in place" below. Here are the two calls and the mail.
- A new address needs mail that works, and somebody who can still read the old one.
- Stripe keeps the address that somebody paid with. Bills go there until they change it on the page of Stripe that [selling](../selling/README.md) opens.
- There is no picture, and nothing about a person but name and address.

## Build on it

- **More about a person,** such as a phone number or a company, goes into a table of its own with the id of the account. The login doesn't load it then, and no call to the login service can change it.
- **A picture** is a file from [uploads](../uploads/README.md) and its key in that table.
- **Keep:** the old address agrees first, then the new one proves that it exists, and both links end with the password.

## In your files

These are yours to write, because they stand in the middle of your pages.

1. In `create` of `src/server/auth.server.ts`, when mail works: `user: { ...options.user, changeEmail: movable(sendMail) }`, where `options` is what `authOptions` gave, and `freshLinks()` as the first of its `plugins`.
2. `"change-email": "POST"` in `authCalls` of `features/account/account.ts`. Give it the same limit as `/change-password` in `customRules` of `auth-options.server.ts`: each call sends a mail.
3. The form of the address on the account page is an `AuthForm` like the others, with `call="change-email"` and `schema={NewEmail}`. When it is done, say that a mail went to the address of today.
4. The form of the name calls `rename` with the id of whoever is signed in: through `change(NewName, …)` in Next.js, through a server function with `[signedIn]` in TanStack Start.
5. Move the text of the mail into `words/mails.ts`, in every language.
