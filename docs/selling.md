# Selling: courses, subscriptions, credits, and knowing when something breaks

How our templates can sell digital things and access to them, and which pieces that needs. Written 29 December 2026, one step in our [building blocks](building-blocks.md). **Status: built as blocks, tested with a stand-in, and tried with a test account at the real Stripe on 30 December 2026 ([what that showed](#what-the-real-stripe-showed)).** `bun run add selling` brings the block, `access`, `agreed`, `faults`, `watch` and `history` can be added alone. `tried` means we ran it, `read` means official docs, source code or the text of a law, `opinion` is a judgement.

## 1. The answer

**The payment is the small part. Whatever somebody sells, the buyer gets one of five things:**

| What the buyer gets | Piece | Examples |
| --- | --- | --- |
| A right for a time, or for good | **`access`** | Course, membership, plan |
| A right that can be counted | **`credits`** | 100 pictures, 5 coaching hours, 10 seats |
| Something that nobody else gets | `hold`, built | An hour with a person, a place in a webinar, number 7 of 100 |
| Work by a person | A task with `later` | A logo review, a commission |
| Nothing but a thank you | `send` | A tip, a donation |

We took 40 formats and tried to say each with these pieces. None needed a sixth, and most are one or two of them. The hard ones ran as tests against a real Postgres ([model](research/selling/model.ts), [28 tests](research/selling/formats.test.ts)).

| Piece | Level | Its promise | Today |
| --- | --- | --- | --- |
| **`access`** | Atom | Whoever has a right gets in, and nobody else, whatever the right came from | Built |
| **`credits`** | Atom | Nobody spends more than there is, and every credit has an origin | Built, in the block `access` |
| **`agreed`** | Atom | We can show who agreed to which words, and when, and they can take it back | Built |
| **`watch`** | Atom | When something that must never happen has happened, somebody hears of it | Built |
| **`faults`** | Atom | An error in the app is counted, and a new one is told once | Built |
| **`history`** | Atom | For a person or a purchase you can see what happened, and who did it | Built |
| **`selling`** | Block | Paid once means given once. Not paid means nothing | Built, tried with a test account at Stripe |

```text
where it comes from            what somebody has            what it opens

Stripe ──┐                 ┌─ access   (until when)  ──▶  pages, files, films, limits of the chat
gift ────┤                 │
trial ───┼──▶  a source ───┼─ credits  (how many)    ──▶  pictures, hours, seats, exports
staff ───┤                 │
a shop ──┘                 └─ hold     (only one)    ──▶  a time, a place, a number

              watch · faults · history  ──▶  alarm  ──▶  you, or the agent first
```

Everything on the left can change without touching what is on the right. That is our way out of a provider, and there is no layer "to be able to swap Stripe".

## 2. Three ideas that carry all of it

1. **Every right has a source,** such as `stripe:sub_123`, `trial:ada` or `staff:anna/sorry`. When a source ends, only what it gave ends. Somebody who bought a course and also has it through a subscription keeps it when the subscription is over. Polar ties each right to an order, a subscription or a person of the staff too (read).
2. **The owner is a name, and not always a person.** `user:ada`, `team:4`, `advert:77`, `everyone`, or `code:7Hq2`. **A code is an owner whose name is a secret.** Whoever opens the link gets what it owns.
3. **A credit can be exchanged for access.** "One year, from the day the gift is opened" is one credit now, and access for a year when it is used.

The second and the third idea save five pieces that we would have built otherwise:

| Looks like a piece of its own | Is |
| --- | --- |
| Gifts, vouchers | A code that owns something |
| Buying without an account | The same. The link comes by mail, and opening it signed in hands it over |
| 20 places for a company | 20 codes |
| A campaign, "the first 100 get a month" | A code that owns 100 credits |
| Seats of a team | Credits of the team. Joining takes one, leaving gives it back |
| Film to rent, 48 hours from the first look | A credit, exchanged for 48 hours |

## 3. Every format, and what it takes

Paid by: **once**, **monthly** (or yearly), **free**. The two columns in brackets are the two atoms. A mirror, a film service and a refill that starts by itself aren't built.

| Format | Paid | (access) | (credits) | Also |
| --- | --- | --- | --- | --- |
| **Things to keep** | | | | |
| E-book, template, preset, sound, font | once | for good | | `file` with a signed address |
| Course, films to watch | once | for good | | Film service with signed addresses |
| Bundle | once | several at once | | |
| Lifetime deal | once | the plan, for good | | |
| Software with a year of updates | once | one year | | A key of your own, made like the ones in `keys`. A version from that year stays usable |
| Preorder | once | begins later | | A mail on the day |
| In instalments | monthly, 3 times | month by month, after the last one for good | | |
| Numbered print, exclusive licence | once | for good | | `hold` with 100 units, or one |
| **Things that go on** | | | | |
| Membership, premium articles | monthly | to the end of the period | | |
| Magazine | monthly | the same | | An issue asks for the day it came out |
| Paid newsletter | monthly | the same | | `later` + `send` for each reader, (`agreed`) |
| Private podcast | monthly | the same | | An address with a key |
| Community on your site | monthly | the same | | `notices` |
| Room on Discord, repository on GitHub | monthly | the same | | (A mirror, section 5) |
| A plan for software | monthly | `plan:pro` | | `limits` ask for the plan |
| A plan for a team | monthly | the team's | seats | Block `teams` |
| **Learning with others** | | | | |
| Course with a start day | once | begins then | | |
| Lessons one after the other | once | counted from its first day | | |
| Webinar, workshop | once | the link, later the recording | | `hold` for the places, reminder and entry from [booking](booking.md) |
| Certificate | in the course | | | Your own table of what is done |
| **Time of a person** | | | | |
| One call | once | | | [booking](booking.md), `hold` with `until` while they pay |
| Five coaching hours | once | | 5 hours | Booking takes one, cancelling in time gives it back |
| Review, commission, work on order | once | | | A task, `later` as reminder, (`watch`: paid and not delivered) |
| Support with an answer in 4 hours | monthly | `support:fast` | | `later` |
| **AI and tools** | | | | |
| AI chat | monthly | `plan:pro` | extra ones after the limit | The limits in `6-ai-chat` |
| Pictures, films, music from a model | credits | | first take, then make | `later`, `file`. A failed one gives them back |
| Voice, phone minutes | credits | | hold the most, give back the rest | |
| Agent that works for hours | credits | | the same | Budget of a task in `8-agent-service` |
| API | monthly or credits | `plan:api` | calls | Key and limit, `keys` and `public-api` |
| Credits every month, and extra ones | both | | each month a source with an end | What ends first is used first |
| Filling up by itself | when low | | | Later. Only one open refill for each person |
| **Ways to begin** | | | | |
| Trial without a card | free | 14 days, source `trial:ada` | or 10 pictures | The source has the person in its name, so there is one |
| Free part, "3 articles a month" | free | | | `limits` |
| Open weekend | free | owner `everyone` | | |
| Gift, voucher, code of a campaign | once, free | owner is a code | owner is a code | `limits` against guessing |
| Discount code, early bird, price by country | | | | Stripe ([why](#whose-codes)) |
| Pay what you want | once | as the thing itself | | Stripe, but not together with other things, and not monthly (read) |
| **Not a person** | | | | |
| Job advert for 30 days, highlighted entry | once | `listed`, owner is the advert | | |
| Place for a sponsor | once | | | `hold` |
| **Nothing in return** | | | | |
| Tip, donation, supporter | once, monthly | perhaps a badge | | `send` |

**For a format that isn't here, five questions are enough:** Who owns it, a person, a team, a thing or a code? For how long, and from when? Can it be counted? Can only one have it? Does a person have to do something? The answers are the pieces.

### What the trial changed

| Our first design | What broke, or was too much | Now |
| --- | --- | --- |
| The owner is an account | An advert, a gift, a guest and "everyone" don't fit | The owner is a name, as the things in `holds` |
| Credits never go below zero, as a rule of the database | A team with 5 people changes to 3 seats | More may be used than there is. Only taking is refused |
| `give` adds what a source gives | **After changing to the small plan people kept the large one** (tried) | It sets: what a source no longer gives is over |
| Each payment names the buyer as owner | **A subscription as a gift went back to the empty code after a break** (tried) | The first owner counts once. Whoever was handed it keeps it |
| One row for each right | An issue that came out during a break was free | After a break a new row begins |

To see whether the tests are any good, we took 14 rules out of the model, one at a time. Nine were noticed at first. After sharper tests all 14 are (tried).

## 4. The two atoms

```ts
// Every call takes the database first, so it can be part of a transaction.
// access
give(source, owner, { access: ["course:astro"], credits: { picture: 100 }, starts?, ends? })
end(source, why, { undo? })          // undo: the money went back, as if it had never been
may([user, team, "everyone"], "course:astro", at?)   // for the `where` of any query
since(owners, what)                  // for lessons that open one after the other
pass(from, to)                       // a code is opened. Works once

// credits
spend(db, { id, owner, kind: "picture", amount: 25 }, work)    // `work` in the same step: a job, or exchange it for access
giveBack(id, { used? })                  // how many it was in the end
left(owner, "picture")
```

- **`give` sets, it doesn't add.** The same call twice changes nothing, also ten times at the same moment.
- **Rows are ended and never deleted.** "Why did my access stop on Tuesday" has an answer.
- **A subscription is given to the end of its period, and three days more.** When our server hears nothing from Stripe, it ends late and never runs for free forever.
- **`spend` takes an id.** A second click on the same picture costs nothing and starts nothing: the work stands inside `spend`. What ends first is used first.
- **The check is in the query of the content,** and not only in the page. A film or a file gets a signed address that ends after some minutes.
- **Credits aren't money.** They can't be paid out or used elsewhere. A wallet with real money falls under the law for payment services (opinion, ask before building one).

**Why not Stripe's own Entitlements?** They follow subscriptions, and the guide says nothing of things paid once (read). Gifts, trials and staff wouldn't be there either.

`agreed` is small: who, which words in which version, when, and when they took it back. A newsletter in the EU has to be able to prove it, giving up the 14 days needs it (section 8), and an AI tool for its terms.

## 5. The same thing in another place

A room on Discord, a repository, a mailing list and a seat in Zoom have one problem in common: **access that ends by time sends no event.** Nobody presses a button on the 30th.

So it isn't "when access ends, remove them there". The clock compares who may with who is there, and what differs becomes a job. That also finds whoever was added by hand. The comparing is one query (tried), the rest is one file for each service. We build it when the first project needs one.

It is the same thought as with Stripe, only the other way round: **don't trust the event, compare the states.**

## 6. `selling`

What is on offer stands in one file. Prices, taxes, discounts and texts of the checkout stay at Stripe, found by a name that is the same in the test account and in the real one.

```ts
export const products = {
  course:   { prices: ["course"], gives: ["course:first"] },
  pro:      { prices: ["pro_monthly", "pro_yearly"], gives: ["plan:pro"], credits: { answer: 500 }, only: "plan" },
  answers:  { prices: ["answers"], credits: { answer: 500 } },
} as const;
```

The path of a purchase:

1. **The page asks for a checkout.** The app checks first: does this person have it already, or a subscription that isn't over? Then they go to their purchases, not to a second payment. Each person has one open checkout for one thing, also in two tabs.
2. **Stripe's own page takes the money.** No card number comes near us. Our pages load no script of Stripe.
3. **The event arrives.** Signature, `once`, and a job "look at this purchase" in the same transaction. The answer goes out at once.
4. **The job asks Stripe how things are** and sets `access` and `credits` from that. What the event itself said doesn't count, because events come in any order.
5. **Whoever has no account gets a link by mail.** The purchase belongs to a code until they open it. A gift is the same: the buyer gets the link and passes it on. Only things paid once can be a gift, because nobody could cancel a subscription that belongs to somebody else.
6. **The page after the payment does the same at once.** It calls the function that the job calls, `look`, so nobody waits for the event, and it is no second way.
7. **Every hour the app asks Stripe which events there were,** and handles those that never came. It notes until when it knows everything, so after an outage it goes on from there, up to 30 days back. After a longer one it asks for every purchase. When a month is over it asks without any event. So the address for events makes things faster, and nothing depends on it. Two watches compare what was paid with what was given, and a third one finds withdrawals without an answer.

**Cancelling, changing the card, invoices:** the portal of Stripe. We build no pages for it.

### What we found by trying to break it

| Attack | What happens | Our answer |
| --- | --- | --- |
| Two events at the same moment, each asks Stripe and saves the answer. It is the way of the [best known guide](https://github.com/t3dotgg/how-i-stripe) | **The older answer can be saved last.** In 23 to 30 of 2,000 simulated customers with four changes in a few milliseconds each (tried) | Every question gets a number from the database before it is asked. An answer to an older question is not saved. 0 of 2,000 (tried) |
| 30 clicks at once on credits from several purchases | 57 credits, 3 for each click: 19 went through for each of 60 people, no sum was wrong (tried, [script](research/selling/race.ts)) | Rows are locked, the credits that end first go first |
| The card fails, the person buys again | Two subscriptions, both are charged. [Better Auth's plugin has this open](https://github.com/better-auth/better-auth/issues/13666) (read) | `past_due` is not "none". Step 1 |
| Our database is down when the event comes | Saying "received" anyway loses the purchase. [Also open there](https://github.com/better-auth/better-auth/issues/10534) (read) | An error is an error. Stripe tries again for three days, step 7 finds the rest |
| Payment by bank debit or voucher | The checkout is "completed" days before the money is there (tried with a voucher) | Access only when Stripe says paid |
| Money back, or the bank takes it back | Access stays | Full refund ends this source only. A dispute raises an alarm and ends what was paid once. A subscription goes on until a person cancels it |
| The account is deleted | The subscription goes on and takes money | The clock finds subscriptions whose account is gone, whichever way it went, and cancels them. The purchase stays for the books |
| The card fails every month | Stripe opens the new month before it is paid, so three days of patience would come back each month | They count from the last month that was paid |
| An event about something else that the same account at Stripe sells | It has no number of ours. **Our first version compared with nothing, and that matched any purchase** (tried) | Without a number and without a payment it is left alone |
| Ten clicks on "buy" at the same moment | Two checkouts stayed open in 5 of 15 runs, so somebody could have paid twice (tried) | A checkout is closed by what the row says now, not by what it said a moment ago. 0 of 15 (tried) |
| Somebody withdraws and uses up the credits before the refund goes out | 500 answers for nothing, and as long as Stripe doesn't answer | Rights end in the transaction of the withdrawal, the money follows |
| The form for withdrawing sends a confirmation to any address | A mailbox can be flooded from many computers | Five a day for each address, no typed name in a mail about an unknown number, and none that a mail program would make a link of |
| Somebody pays in one tab while another one begins a new checkout | Both can be paid | The old one is closed at Stripe first, and "do they have it" is asked with the new row in place |
| A new month is active for an hour, and then the card fails | 500 credits that nobody paid | They end with the news that it failed |
| The clock asks Stripe about a purchase, and the job comes to nothing | Nobody ever asks again | The next day is noted before the job, not after it |
| A year is paid at once | 500 credits for a year, or 6,000 on the first day | Each month is a source of its own and begins where the last one ended, also from the 31st. The next one is written before that, so there is no gap as long as the clock runs once a day |

**Why not the plugin of Better Auth?** It is MIT and does subscriptions, but no single purchases by itself and no credits, and the two open reports above are exactly the hard part. **Why not Autumn, Lago or OpenMeter?** They count usage and bill by it. Each is a service of its own beside the app. We take one when a customer needs contracts, or a price for every token.

### Whose codes

A code either changes a price or gives something. The first belongs to Stripe, the second to us.

| The code | Lives in | Because |
| --- | --- | --- |
| 20 % off, €5 off, three months for half | Stripe | The invoice, the tax, a refund and the next months have to know it |
| Only for the first 100, until Friday, for one product, from a sum on | Stripe | It counts at the moment of paying, also when two people pay at once |
| A free month, 100 answers for a campaign, a gift, 20 seats | `access`, in Postgres | Nothing is paid, so no card and no checkout are needed |

**In our own database** a discount would need the same rules a second time: counting while people pay, giving a place back when somebody doesn't, rounding, tax, and what a renewal costs. Stripe would still need a coupon for every one of them, or the invoice shows another price. The price of leaving it to Stripe is that codes don't move along to another provider.

- **A link brings the code:** `/buy/pro?code=SPRING`. A wrong one is said on our page.
- **The field on Stripe's page is off at first.** Whoever sees one and has no code goes looking for one (opinion). It is one line in `products.ts`.
- **"Only for the first purchase" isn't safe.** Stripe knows somebody only when they have a customer there, and that comes with their first plan. A guest, and also somebody signed in here who has only bought things once, counts as new each time (tried). Make single codes with `max_redemptions=1` for that.

### What the real Stripe showed

Tried on 30 December 2026 with a test account, API `2026-12-16.endive` and Stripe's own payment page.

| Tried | Result |
| --- | --- |
| Course without an account, link by mail, into an account | As planned |
| Yearly plan, bought twice, portal, withdrawn | The second try is refused. Stripe shows €90 given back |
| Card refused, then another one | The buyer stays on Stripe's page and can go on |
| Refund made at Stripe | The right ends within 4 seconds with events, and with the next hourly question without any |
| Two tabs, two prices | One checkout open, the other one expired |
| Period begins, card refused, other card, cancelled for the end, resumed, cancelled | Our state is right each time, access ends three days after what was paid |
| Bank dispute, lost, won, and only a question | An alarm each time. The course is gone when the bank asks for the money, stays gone when lost, comes back when won, and a question changes nothing |
| Five months on Stripe's test clock | Two renewals, a refused card, another card, refused again, the end. Three days of grace each time, and one month of credits at a time |
| Voucher (Multibanco) | The order waits. Paid three minutes later it gives the course, and when the voucher runs out the order is gone |
| Discount code by link: a fifth off, everything off, a free first month | €7.20 instead of €9, and €7.20 back after a withdrawal. Free ones work, and end when somebody withdraws |
| Code that is wrong, used up, for another product, or below its sum | Said on our page each time |

It changed seven things:

- **A refund could fail in silence.** If Stripe listed no payment, the plan ended, no money went back and nobody heard of it. Now that is an error, so the job tries again and then tells somebody.
- **The page of a purchase said "Not paid yet"** after the money had gone back. It says "This purchase has ended".
- **Stripe writes our number on a subscription, but not on its payments.** The stand-in did both, and no longer does.
- **A voucher lost its order.** Stripe calls the checkout complete and the payment `requires_action`, and we only knew `processing`, for debits. The order was deleted, and whoever paid three days later got nothing.
- **So did a dispute that was faster than the event of the payment.** Whoever won it later kept the money, and the buyer had nothing.
- **`stripe listen` wants to know which events.** The command in the block didn't say it.
- **Stripe offers other currencies by itself.** Somebody in Hungary sees forints on Stripe's page and euros on ours.

[emulate](https://github.com/vercel-labs/emulate) 0.15 can't stand in here. It has no events to ask for, refunds, subscriptions, disputes, invoices or portal, it finds no price by its lookup key, and it answered our checkout with 500. For GitHub, Slack and mail we use it.

## 7. Who is the seller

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

## 8. What the law wants on the page

Not legal advice, a list for the lawyer. All of it applies to private buyers in the EU.

- **A button to withdraw, since 19 June 2026.** The Hungarian decree gives the words: „elállás a szerződéstől”, then „elállás megerősítése”. It has to be easy to find during the whole 14 days, and a confirmation with the day and the time has to go out by mail ([45/2014, § 22](https://njt.jog.gov.hu/jogszabaly/2014-45-20-22), read). `selling` brings it, because a portal for cancelling is something else.
- **Giving up the 14 days works for digital content only,** when the buyer agrees before it starts, says that they know what they lose, and gets that confirmed by mail (§ 29, read). `agreed` keeps the time and the words.
- **A subscription is often a digital service, and there it doesn't work.** The European court said so on 9 July 2026 for a streaming service ([C-234/25](https://curia.europa.eu/site/upload/docs/application/pdf/2026-07/cp260097en.pdf), read in summaries). Whether a course is one or the other depends on how it is made. **We don't know, so the default is to give the money back within 14 days.**
- Whether Stripe shows such a button when it is the seller, we didn't find.

## 9. Knowing when something breaks

"Monitoring" is three different things, and one more that we have already.

| Question | Piece | Example |
| --- | --- | --- |
| Did the program fail? | `faults` | "Cannot read id of null, in the checkout, 14 times since 10:05, version 1.4" |
| Is everything as it must be, though nothing failed? | `watch` | "Three people paid and have no access" |
| What happened to this one? | `history` | "Bought, paid, card failed twice, ended, given back by Anna" |
| Is a job late? | `later` | Built |

- **`faults`:** one row for each kind of error, with a count, first and last time and the version. A new one is told at once, a known one again when it was quiet for 14 days, or after somebody marked it as mended. Errors in the browser are left out: most come from extensions and old tabs, and the address for them would be open to everybody. No values and no addresses, as in our log today. A flood makes a number bigger and never the table.
- **`watch`:** each feature brings questions that must have no answer, as a query: paid without access, access without a source, credits below zero, no event from Stripe although something was sold. The clock asks them, and anything that comes back is an alarm. **This is the most useful one for money: the worst mistakes throw no error.**
- **`history`:** one line in the same transaction as the change: who, what, about whom. It takes the place of the list that the staff block has already. For support and not for statistics, forgotten after a time that you set.

All three end in the alarm we have: a chat, a mail, or first the agent of `ops`, which also reads faults and watches. **An error in the code goes to a person at once,** because the agent can start a job again and can't mend code.

**What an app can't see itself:** that it is down. A service outside that opens `/api/health` stays necessary.

**When it isn't enough:** steps before an error, many servers, or a team that assigns errors. Then a service that takes the format of Sentry: [GlitchTip](https://glitchtip.com) (MIT) or [Bugsink](https://www.bugsink.com) (one program, but its licence forbids offering it as a competing service), both on your own server, or Sentry itself (read).

## 10. When it is a webshop

Take a shop when one of these is true: a cart with several goods, stock, shipping, sizes and colours, returns. Our way ends there on purpose.

| | Take it when |
| --- | --- |
| [Shopify](https://www.shopify.com) | People without a developer run the shop. The default for goods |
| [Medusa](https://github.com/medusajs/medusa) | A shop with rules of its own, on your own server, in TypeScript. MIT, without its enterprise part |
| [Vendure](https://github.com/vendurehq/vendure) | The same, when GPL or a paid licence is fine |

A shop that also sells a course reports the payment, and that becomes a source in `access`. The course doesn't know where the money came from.

## 11. What we challenged, and what we leave out

| The idea | What is wrong with it | Instead |
| --- | --- | --- |
| A payment block that also decides who gets in | A gift, a bank transfer or a seat in a team would have to pretend to be a payment | `access` is an atom of its own |
| An interface for Stripe, Polar and Paddle | Three providers with the least they have in common, and nobody needs two | One file speaks to Stripe. Changing means writing that file again, `access` and all pages stay |
| Stripe's library | It would be the largest part of the block, for about six calls | Try `fetch` first, as with mail. The signature is 15 lines. Take the library when types save more than it costs |
| A course system with lessons, tests and certificates | Every course is different, and nobody asked | Pages with `access`. Progress when the first course needs it |
| Usage sent to Stripe for every answer | Money for the counting, and Stripe doesn't stop anybody at zero | Our own limits and credits |
| Pieces for gifts, vouchers, seats, rentals and guests | Five tables with the same content | Names as owners, and credits that turn into access |
| One monitoring block | Three promises in one, and most apps want `faults` without payments | Three atoms |
| A watch for every feature we have, such as a booking without its hour | Both are written in one transaction, so the database keeps that promise already | Watches are for promises that somebody else can break, such as Stripe |

Also left out: selling for others (Stripe Connect), several currencies chosen by us, licence keys, affiliate links, and a price for every seat until a team buys something.

## 12. Order of work

1. ✔ **`faults` and `watch`.**
2. ✔ **`access` with credits, `history` and `agreed`.** `ai` counts with `access` now.
3. ✔ **`selling`:** once, monthly, credits, gift, without an account, refund, dispute, withdrawal, deleted account. 28 tests and three ways through a real browser, in both frameworks. More than 40 rules were taken out one at a time, and a test noticed each. On a real Postgres 40 buyers whose card fails and works again while everything asks at once: at the end everybody has what Stripe says.
   **✔ The same with a test account at Stripe,** in the TanStack template. The stand-in ([scripts/stripe.ts](../shared/fullstack/blocks/selling/files/scripts/stripe.ts)) now does what we saw there, so the gate never calls Stripe.
   **Open:** a debit from a bank account (SEPA), which needs an account number, and the restricted key.
4. ✔ **Plans in `6-ai-chat` and `7-ai-agents`:** `access` puts one into `limitsOf`, and whoever has `plan:pro` may spend five times as much, from the next question on. Bought in a real browser in both. Extra credits after the limit aren't built: limits count money, credits count things, and nobody has asked for the exchange yet.
5. **When the first project asks for it:** invoices through Számlázz.hu or Billingo, a course with films, a webinar.

**What would prove this wrong:** a format that needs a new column in `access`, when `selling` has to change `access`, or when a page has to know whether something was paid by Stripe.

## Sources

All notes, with what we did not find out: [research](research/selling/README.md).

[Stripe: fulfilment](https://docs.stripe.com/checkout/fulfillment), [subscriptions and events](https://docs.stripe.com/billing/subscriptions/webhooks), [order of events](https://docs.stripe.com/webhooks), [Entitlements](https://docs.stripe.com/billing/entitlements), [Managed Payments](https://docs.stripe.com/payments/managed-payments), [who and what it is for](https://docs.stripe.com/payments/managed-payments/eligibility), [its price](https://support.stripe.com/questions/managed-payments-pricing), [Better Auth and Stripe](https://github.com/better-auth/better-auth/blob/main/docs/content/docs/plugins/stripe.mdx), [Autumn](https://docs.useautumn.com/), [Lago](https://github.com/getlago/lago), [OpenMeter](https://github.com/openmeterio/openmeter), [withdrawal button in the EU](https://www.hoganlovells.com/en/publications/eu-consumer-protection-law-update-new-mandatory-withdrawal-button-what-online-traders-need-to-know), [streaming and withdrawal](https://www.insideprivacy.com/consumer-protection/cjeu-decides-when-streaming-subscriptions-are-subject-to-the-right-of-withdrawal/), [Számlázz.hu and NAV](https://szamlazz.hu/nav-online-invoicing).
