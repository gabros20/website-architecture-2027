# Selling: courses, subscriptions, credits, and knowing when something breaks

How our templates can sell digital things and access to them, and which pieces that needs. Written 29 December 2026, one step in our [building blocks](building-blocks.md). **Status: designed, nothing of it is built.** `tried` means we ran it, `read` means official docs, source code or the text of a law, `opinion` is a judgement.

## 1. The answer

**The payment is the small part. The missing piece is who may use what, and until when.** A course that was bought once, a subscription, a gift, a seat in a webinar and a free month from support all end in the same question. We call that atom `access`, and it knows nothing of Stripe.

| Piece | Level | Its promise | Today |
| --- | --- | --- | --- |
| **`access`** | Atom | Whoever has a right to something gets in, and nobody else, whatever the right came from | **Missing** |
| **`credits`** | Atom | Nobody spends more than they have, and every credit has an origin | Recipe, but only one number per person. Needs a new version |
| **`watch`** | Atom | When something that must never happen has happened, somebody hears of it | Only for late jobs |
| **`faults`** | Atom | An error in the app is counted, and a new one is told once | **Missing.** Errors go to a log that nobody reads |
| **`history`** | Atom | For a person or a purchase you can see what happened, and who did it | Only for staff who suspend somebody |
| **`selling`** | Block | Paid once means access once. Not paid means none | **Missing** |

Everything else is there: `once` for an event that comes twice, `later` for work that must happen, `send`, `limit`, `forget`, `hold` for places in a webinar, and the alarm.

```text
Stripe ─┐
gift  ──┤            ┌─ course page, download, film
bank  ──┼─▶ access ──┼─ limits of the AI chat
shop  ──┘   credits  └─ pictures, exports, minutes
                │
   watch, faults, history ──▶ alarm ──▶ you, or the agent first
```

Left of `access` anything can change without touching what is on its right. That is our way out of a provider, and there is no layer "to be able to swap Stripe".

## 2. What people sell, and which pieces it takes

| | Paid | `access` | `credits` | Also |
| --- | --- | --- | --- | --- |
| Course, e-book, template | Once | `course:astro`, no end | | Files or films with signed addresses |
| Membership, premium articles | Monthly | `plan:member`, to the end of the period | | |
| Webinar | Once | `event:42` | | `hold` for the places, reminder and calendar entry from [booking](booking.md) |
| AI chat | Monthly | `plan:pro`, which gives higher limits | Extra credits when the limit is used up | The limits in `6-ai-chat` stay, their numbers depend on the plan |
| Picture tool | Credits | | 100 pictures, some with an end date | Take before the work, give back when it fails |
| A team pays | Monthly | The owner is the team | The team's | Recipe `teams` |

## 3. `access`

One table and three functions.

```ts
grant(db, source, owner, ["course:astro"], { until? })  // sets everything this source gives, in one step
end(db, source, why)
may(owner, "course:astro")                              // for the `where` of any query
```

- **Every right has a source,** such as `stripe:sub_123` or `gift:anna`. Somebody who bought a course and has a subscription with the same course keeps it when the subscription ends. With a single field `plan` on the account they would lose it.
- **`grant` sets, it doesn't add.** The same call twice changes nothing, so an event that comes twice does no harm.
- **Rows are ended and never deleted.** "Why did my access stop on Tuesday" has an answer.
- **A subscription is granted to the end of its period, and three days more.** When our server hears nothing from Stripe, a subscription ends late and never runs for free forever.
- **The check is in the query of the content,** as with teams, and not only in the page. A film or a file gets a signed address that ends after some minutes.

**Why not Stripe's own Entitlements?** They follow subscriptions, and the guide says nothing of things paid once (read). Gifts, bank transfers and staff wouldn't be there either, and Stripe itself advises to keep a copy.

## 4. `selling`

What is on offer stands in one file. Prices, taxes, discounts and texts of the checkout stay at Stripe, found by a name that is the same in the test account and in the real one.

```ts
export const products = {
  astro_course: { gives: ["course:astro"] },
  pro_monthly:  { gives: ["plan:pro"], credits: 500 },
  pictures_100: { credits: 100 },
} as const;
```

The path of a purchase:

1. **The page asks for a checkout.** The app checks first: does this person have it already, or a subscription that isn't over? Then they go to the portal of Stripe, not to a second payment.
2. **Stripe's own page takes the money.** No card number comes near us. Our pages load no script of Stripe.
3. **The event arrives.** Signature, `once`, and a job "look at this customer" in the same transaction. The answer goes out at once.
4. **The job asks Stripe how things are** and sets `access` and `credits` from that. What the event itself said doesn't count, because events come in any order.
5. **The page after the payment starts the same job.** So nobody waits for the event, and it is no second way.
6. **Once a day the app compares** what was paid with what was given. That finds the events which never came.

**Cancelling, changing the card, invoices:** the portal of Stripe. We build no pages for it.

### What we found by trying to break it

| Attack | What happens | Our answer |
| --- | --- | --- |
| Two events at the same moment, each asks Stripe and saves the answer. It is the way of the [best known guide](https://github.com/t3dotgg/how-i-stripe) | **The older answer can be saved last.** In 29 of 2,000 simulated customers with four changes in a few milliseconds each (tried) | Every question gets a number from the database before it is asked. An answer to an older question is not saved. 0 of 2,000 (tried) |
| 30 clicks at once on credits from several purchases | 57 credits, 3 for each click: 19 went through for each of 60 people, no sum was wrong (tried) | Rows are locked, the credits that end first go first |
| The card fails, the person buys again | Two subscriptions, both are charged. [Better Auth's plugin has this open](https://github.com/better-auth/better-auth/issues/13666) (read) | `past_due` is not "none". Step 1 |
| Our database is down when the event comes | Saying "received" anyway loses the purchase. [Also open there](https://github.com/better-auth/better-auth/issues/10534) (read) | An error is an error. Stripe tries again for three days, step 6 finds the rest |
| Payment by bank debit | The checkout is "completed" days before the money is there (read) | Access only when Stripe says paid |
| Money back, or the bank takes it back | Access stays | Full refund ends this source only. A dispute ends it and raises an alarm |
| The account is deleted | The subscription goes on and takes money | A job cancels it, in `beforeLeaving`. The purchase stays for the books, without the person |

**Why not the plugin of Better Auth?** It is MIT and does subscriptions, but no single purchases by itself and no credits, and the two open reports above are exactly the hard part. **Why not Autumn, Lago or OpenMeter?** They count usage and bill by it. Each is a service of its own beside the app. We take one when a customer needs contracts, or a price for every token.

## 5. Who is the seller

This decides about taxes and invoices, and it is a switch in the same code (read).

| | You sell, with Stripe | Stripe sells for you ("Managed Payments") |
| --- | --- | --- |
| Costs | The normal fees | 3.5% on top, and the fees of the subscription part |
| VAT in every country | Yours. Stripe Tax only calculates | Stripe's, in more than 80 countries |
| Invoice to the buyer | Yours. In Hungary with a report to NAV, for example through Számlázz.hu or Billingo | From Stripe |
| Refunds and disputes | You decide | Stripe answers buyers, and may refund within 60 days |
| For businesses in Hungary | Yes | Yes |
| For | Anything | Only digital things that run by themselves: courses, software, AI tools, films |
| Not for | | Lessons with a person, consulting, goods. **A live webinar probably isn't covered: ask Stripe first** |

**Our advice (opinion): start with Stripe as the seller** for courses and AI tools sold to private people in several countries. One bill to Stripe in place of an invoice for each buyer is worth 3.5% until the sums get large. Selling mostly to companies in Hungary, sell yourself. Ask your accountant before the first sale, also what your own invoice to Stripe looks like.

## 6. What the law wants on the page

Not legal advice, a list for the lawyer. All of it applies to private buyers in the EU.

- **A button to withdraw, since 19 June 2026.** The Hungarian decree gives the words: „elállás a szerződéstől”, then „elállás megerősítése”. It has to be easy to find during the whole 14 days, and a confirmation with the day and the time has to go out by mail ([45/2014, § 22](https://njt.jog.gov.hu/jogszabaly/2014-45-20-22), read). `selling` brings it, because a portal for cancelling is something else.
- **Giving up the 14 days works for digital content only,** when the buyer agrees before it starts, says that they know what they lose, and gets that confirmed by mail (§ 29, read). The time and the words are kept with the purchase.
- **A subscription is often a digital service, and there it doesn't work.** The European court said so on 9 July 2026 for a streaming service ([C-234/25](https://curia.europa.eu/site/upload/docs/application/pdf/2026-07/cp260097en.pdf), read in summaries). Whether a course is one or the other depends on how it is made. **We don't know, so the default is to give the money back within 14 days.**
- Whether Stripe shows such a button when it is the seller, we didn't find.

## 7. Knowing when something breaks

"Monitoring" is three different things, and one more that we have already.

| Question | Piece | Example |
| --- | --- | --- |
| Did the program fail? | `faults` | "Cannot read id of null, in the checkout, 14 times since 10:05, version 1.4" |
| Is everything as it must be, though nothing failed? | `watch` | "Three people paid and have no access" |
| What happened to this one? | `history` | "Bought, paid, card failed twice, ended, given back by Anna" |
| Is a job late? | `later` | Built |

- **`faults`:** one row for each kind of error, with a count, first and last time and the version. A new one is told at once, a known one again only after a release that should have mended it. The same for errors in the browser, with a limit. No values and no addresses, as in our log today. A flood makes a number bigger and never the table.
- **`watch`:** each feature brings questions that must have no answer, as a query: paid without access, access without a source, credits below zero, no event from Stripe although something was sold. The clock asks them, and anything that comes back is an alarm. **This is the most useful one for money: the worst mistakes throw no error.**
- **`history`:** one line in the same transaction as the change: who, what, about whom. It takes the place of the list that the staff recipe has already. For support and not for statistics, forgotten after a time that you set.

All three end in the alarm we have: a chat, a mail, or first the agent of `ops`, which can then also read faults and watches. Without them it only knows late jobs.

**What an app can't see itself:** that it is down. A service outside that opens `/api/health` stays necessary.

**When it isn't enough:** steps before an error, many servers, or a team that assigns errors. Then a service that takes the format of Sentry: [GlitchTip](https://glitchtip.com) (MIT) or [Bugsink](https://www.bugsink.com) (one program, but its licence forbids offering it as a competing service), both on your own server, or Sentry itself (read).

## 8. When it is a webshop

Take a shop when one of these is true: a cart with several goods, stock, shipping, sizes and colours, returns. Our way ends there on purpose.

| | Take it when |
| --- | --- |
| [Shopify](https://www.shopify.com) | People without a developer run the shop. The default for goods |
| [Medusa](https://github.com/medusajs/medusa) | A shop with rules of its own, on your own server, in TypeScript. MIT, without its enterprise part |
| [Vendure](https://github.com/vendurehq/vendure) | The same, when GPL or a paid licence is fine |

A shop that also sells a course reports the payment, and that becomes a source in `access`. The course doesn't know where the money came from.

## 9. What we challenged, and what we leave out

| The idea | What is wrong with it | Instead |
| --- | --- | --- |
| A payment block that also decides who gets in | A gift, a bank transfer or a seat in a team would have to pretend to be a payment | `access` is an atom of its own |
| An interface for Stripe, Polar and Paddle | Three providers with the least they have in common, and nobody needs two | One file speaks to Stripe. Changing means writing that file again, `access` and all pages stay |
| Stripe's library | It would be the largest part of the block, for about six calls | Try `fetch` first, as with mail. The signature is 15 lines. Take the library when types save more than it costs |
| A course system with lessons, tests and certificates | Every course is different, and nobody asked | Pages with `access`. Progress when the first course needs it |
| Usage sent to Stripe for every answer | Money for the counting, and Stripe doesn't stop anybody at zero | Our own limits and credits |
| One monitoring block | Three promises in one, and most apps want `faults` without payments | Three atoms |

Also left out: selling for others (Stripe Connect), several currencies chosen by us, licence keys, affiliate links, and a price for every seat until a team buys something.

## 10. Order of work

1. **`faults` and `watch`.** Useful in every project from today, also without a payment, and they watch over the rest. No account needed.
2. **`access`, the new `credits`, and `history`.** Tested against a real Postgres with clicks at the same moment. No account needed.
3. **`selling`:** once, monthly, credits, refund, withdrawal, deleted account. Needs a test account at Stripe, because the stand-in we use ([emulate](https://github.com/vercel-labs/emulate)) knows checkouts but no subscriptions and no refunds (read). Real events recorded there become the tests of the gate, so the gate never calls Stripe.
4. **Plans in `6-ai-chat` and `7-ai-agents`:** the limits depend on `plan:…`, credits come after them.
5. **When the first project asks for it:** invoices through Számlázz.hu or Billingo, a course with films, a webinar.

**What would prove this wrong:** when `selling` has to change `access`, or when a page has to know whether something was paid by Stripe.

## Sources

[Stripe: fulfilment](https://docs.stripe.com/checkout/fulfillment), [subscriptions and events](https://docs.stripe.com/billing/subscriptions/webhooks), [order of events](https://docs.stripe.com/webhooks), [Entitlements](https://docs.stripe.com/billing/entitlements), [Managed Payments](https://docs.stripe.com/payments/managed-payments), [who and what it is for](https://docs.stripe.com/payments/managed-payments/eligibility), [its price](https://support.stripe.com/questions/managed-payments-pricing), [Better Auth and Stripe](https://github.com/better-auth/better-auth/blob/main/docs/content/docs/plugins/stripe.mdx), [Autumn](https://docs.useautumn.com/), [Lago](https://github.com/getlago/lago), [OpenMeter](https://github.com/openmeterio/openmeter), [withdrawal button in the EU](https://www.hoganlovells.com/en/publications/eu-consumer-protection-law-update-new-mandatory-withdrawal-button-what-online-traders-need-to-know), [streaming and withdrawal](https://www.insideprivacy.com/consumer-protection/cjeu-decides-when-streaming-subscriptions-are-subject-to-the-right-of-withdrawal/), [Számlázz.hu and NAV](https://szamlazz.hu/nav-online-invoicing).
