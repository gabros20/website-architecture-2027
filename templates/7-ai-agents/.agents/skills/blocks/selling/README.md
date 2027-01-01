# Selling: once, every month, as a gift, without an account

A course, a plan for an AI tool, 500 answers more. Stripe takes the money on its own page, and this block turns "paid" into rights in [access](../access/README.md). It isn't a webshop: no cart, no stock, no shipping. For those take Shopify or Medusa.

**What is for sale** stands in `products.ts`. Names, prices and taxes are Stripe's, texts are in the words files.

```sh
# The id of a product is its name in products.ts, and a lookup key finds its price. The same names in the test
# account and in the real one, so nothing in the code changes.
stripe products create --id=pro --name="Pro"
stripe prices create --product=pro --lookup-key=pro_monthly --currency=eur --unit-amount=900 -d "recurring[interval]=month" -d tax_behavior=inclusive
# A fifth off the first three months, for the first 100 buyers. --expires-at ends it on a day, in seconds since 1970.
stripe coupons create --id=spring --percent-off=20 --duration=repeating --duration-in-months=3 -d "applies_to[products][0]=pro"
stripe promotion_codes create -d "promotion[type]=coupon" -d "promotion[coupon]=spring" --code=SPRING --max-redemptions=100
```

- **A new price** gets the lookup key of the old one with `transfer_lookup_key=true`. Whoever pays the old price keeps it: a running subscription is known by its product.
- **Somebody from another country** can pay in their own currency: Stripe offers that by itself, and 2 to 4 % for the exchange are in the price that they see. The page here says €9 and Stripe's page 3,403 forints. You get the euros. Whoever doesn't want that switches off "Adaptive Pricing" at Stripe.
- **Discount codes** are made and counted at Stripe, because the invoice, the taxes, a refund and the next months have to know them. A link brings one along: `/buy/pro?code=SPRING`. A field for them on Stripe's page is one line in `products.ts`. A code that gives something **without a price**, like a free month for the first 100, isn't a discount and needs no Stripe: see campaigns in [access](../access/README.md).
- **`STRIPE_KEY`** is a restricted key (`rk_…`): Checkout Sessions, Subscriptions, Customer portal and Refunds with *write*, Prices, Promotion Codes, Payment Intents, Charges, Invoices, Disputes and Events with *read*.
- **The address for events** is `/api/stripe`, with the kinds of `EVENTS` in `events.server.ts`. On your computer: `stripe listen --all-snapshot --forward-to localhost:<port>/api/stripe`. Without it everything still works, but up to an hour late: the clock asks which events there were. After an outage it goes on where it stopped, up to 30 days back, which is as far as Stripe can look. After a longer one it asks how each purchase is.
- **Cancelling, another card, invoices, a larger plan** are in the customer portal of Stripe. Switch on there what people may do. When all your plans are in it, somebody can change between them.
- **Under Billing, Subscriptions and emails** say what happens after the last failed try. "Cancel the subscription" is the simplest.
- `bun run preview` and the tests have a stand-in for Stripe (`scripts/stripe.ts`), so neither needs an account. It was compared with a test account of Stripe on 30 December 2026.
- **Before the first sale** buy something in a test account of your own (`stripe sandbox create`, card `4242 4242 4242 4242`), withdraw, and look at Stripe whether the money went back.

What the code takes care of:

- **An event says only where to look.** Events come late, twice and in any order. So each one becomes a job that asks Stripe how things are now. Every question has a number, and the answer to an older question is thrown away, or two answers could overtake each other.
- **Nobody pays twice for the same thing.** One open checkout for each person and thing, also in two tabs: the old one is closed at Stripe before a new one can be paid. Whoever has a plan is sent to it, also when their card has just failed.
- **A wrong discount code is said on your own page,** before the payment. Whoever has a checkout open and comes back with a code gets a new one. With 100 % off nothing is paid, and it works all the same.
- **Money that comes days later** gives nothing until it's here: a bank debit, or a voucher that somebody pays at a cash machine. Until it's paid or has run out, the same person can't buy the same thing again. Stripe has these ways to pay switched off at first.
- **A failed card isn't a paid month.** At Stripe the period goes on before the money is there. Here access ends three days after the last month that was paid, and comes back with the money. Stripe calls a new month active for about an hour before it tries the card. Its credits are here at once, and gone again when the card fails.
- **Without an account it works too.** Who paid gets a link by mail, and whoever opens it has it. The card, the invoices and cancelling open only for an account with the confirmed address that paid. A gift is the same: the link is for passing on.
- **Money back ends what it paid for,** and nothing else that somebody has. When a buyer asks their bank for the money you get an alarm. Something paid once ends by itself then, and comes back when you win. A subscription goes on until you cancel it at Stripe, because one month in dispute says nothing about the next. The same when you give a month back by hand there: nothing ends, and the next one is taken, until you cancel it too.
- **Whoever deletes their account doesn't pay on.** The clock cancels subscriptions whose account is gone. They can't get the rest of the month back, so say it on the page.
- **Changing plans doesn't fill up the credits.** With another interval a new month begins at once. Whoever has used half a month's credits in two days takes the difference along. And when the card doesn't pay the larger plan, the old one goes on for as long as it was paid.
- **A year is paid at once, its credits come every month,** each a month ahead with a first day of its own. So nobody is without any while the month turns.
- **The clock compares what was paid with what was given,** rights and credits, in both directions. You hear when it differs.

**Withdrawing within 14 days** is a right of private buyers in the EU, and since June 2026 it needs a button that is easy to find. `/withdraw` is in the footer and works without an account. When nothing of the credits was used, the money goes back by itself. Everything else goes to `SELLING_TO`, and a person decides. Each one is also a row in `withdrawals`, so none is lost when a mail is. One that waits for you is `done` when you give a single payment back at Stripe. For a subscription, or when the purchase goes on, set its `state` to `done` yourself, or you hear about it after a week. The row has a name and an address in it and stays for three years: your privacy notice has to say so. A film or a file can lose this right when the buyer agrees before it starts ([agreed](../agreed/README.md)); for a subscription that is doubtful. Ask a lawyer before your first sale, also about your terms and who writes the invoice.

**Who is the seller?** You are, and taxes are yours. Or Stripe is ("Managed Payments", about 3.5 % more), for digital things only. That is one line in `products.ts`.

**In a page:** `<a href="/buy/pro">`, and for the content `may(db, me(user.id), "plan:pro")` as in [access](../access/README.md).

## What is in it

| | |
| --- | --- |
| Brings along | [access](../access/README.md), [jobs](../jobs/README.md), [limits](../limits/README.md), [watch](../watch/README.md), [webhooks](../webhooks/README.md) |
| Pages | `/bought/<number>`, `/buy/<product>`, `/open/<code>` (signed in), `/purchases` (signed in), `/withdraw` |
| Addresses | `/api/selling`, `/api/stripe` |
| Tables | `caught_up`, `purchases`, `withdrawals` |
| Settings | `SELLING_TO`, `STRIPE_KEY`, `STRIPE_URL`, `STRIPE_WEBHOOK_SECRET` |
| To call from your code | `buy`, `manage`, `openCode`, `purchaseOf`, `purchasesOf`, `readBought`, `readProduct`, `refresh`, `stop`, `withdraw` |
| Adds itself to | `server/jobs.ts`, `server/keep.ts`, `server/rounds.ts`, `server/watches.ts` |
| Tests | `src/features/selling/race.test.ts`, `src/features/selling/selling.test.ts`, `tests/e2e/selling.spec.ts` |

## Where it stops

- One thing for each purchase, and one seller. No cart, no stock, no shipping, no places for the partners of a marketplace.
- Payment runs through Stripe, and names, prices, discounts and invoices stay there when you leave it. What people may use is yours, in `access`.
- When a guest passes on the link to a plan, the payer has no page of their own for it. They withdraw at `/withdraw` or write to you.
- A plan can't be a gift, and nobody buys ten places for a team in one go.
- There are no prices for what was used, such as cents for each picture. Sell credits for that.
- The app gives money back in full. A part of it you give back at Stripe, and the access stays.
- A subscription is for cards and wallets, which say at once whether it worked. With a bank debit Stripe calls it active while the bank still works on it, so access begins some days before the money, and ends when it doesn't come. One that is paid by invoice (`collection_method=send_invoice`) is active until the invoice is due. Leave both off for subscriptions, or accept that.
- Not tried at the real Stripe yet: a debit from a bank account, and the restricted key.

## While a page is open

- **The price changes:** the page of Stripe shows the one that counts, before anybody pays.
- **They pay in one tab while the other one begins:** they have paid once.
- **The way back from the payment gets lost:** Stripe tells us as well, and the clock asks each hour. Nobody has to come back to get what they bought.

## Build on it

- **Something new to sell** is a line in `products.ts`, its price at Stripe with a lookup key, and its words. Many of the [forty formats we looked at](https://github.com/gabros20/website-architecture-2027/blob/main/docs/selling.md) need nothing else.
- **A right that you add to something you have sold already** isn't there for the old buyers yet, and the watch says how many. `update purchases set ask_at = now() where product = 'pro' and state = 'paid'` gives it to them within a minute.
- **Something you don't sell any more** stays in `products.ts` with `prices: []`, for those who have it.
- **Something has to happen after a purchase,** such as a mail from a teacher or a parcel: plan a job with `later` in `settle`, where the rights are given. That code runs again with every question to Stripe, so note that it was done.
- **A date that belongs to it,** such as a webinar or an hour with you: sell the right, and let [booking](../booking/README.md) ask for it with `may`.
- **Another provider** means new versions of `stripe.server.ts`, `ask.server.ts` and `events.server.ts`, and of the calls to Stripe in `store.server.ts`. `Facts` is the shape to give back. Table, rights and pages stay.
- **Keep:** an event only says where to look, and nobody gets anything because a page was opened. Give the stand-in in `scripts/stripe.ts` the new case first, and see the test fail.

## In your files

```ts into="scripts/preview.ts" after='import { mailbox } from "./mailbox.ts";'
import { stripeStandIn } from "./stripe.ts";
```

```ts into="scripts/preview.ts" after="const mail = mailbox(Number(port) + 10);"
// Fifty higher: ten to forty are the mailbox and what 7-ai-agents needs.
const bank = stripeStandIn({ port: Number(port) + 50, site: `http://localhost:${port}`, secret: "whsec_test" });
```

```ts into="scripts/preview.ts" after="    MAIL_URL: mail.url.href,"
    STRIPE_KEY: "rk_test_stand_in",
    STRIPE_WEBHOOK_SECRET: "whsec_test",
    STRIPE_URL: bank.url,
```

```sh into=".env.example"
# Selling, see src/features/selling/products.ts. A restricted key of Stripe, and the secret of the address for events.
STRIPE_KEY=
STRIPE_WEBHOOK_SECRET=
# Who decides about withdrawals that don't go by themselves.
SELLING_TO=
# STRIPE_URL=
```

In the chat and the agents a plan raises the limits in `src/features/usage/limits.ts`, and nothing there reads credits of the kind `answer`. So these are only for the other templates:

```ts into="src/features/selling/products.ts" after='    gives: ["plan:pro"],' only="!ai"
    credits: { answer: 500 },
```

```ts into="src/features/selling/products.ts" before="} as const satisfies Record<string, Product>;" only="!ai"
  answers: { prices: ["answers"], credits: { answer: 500 } },
```

```ts into="src/words/selling.en.ts" after='    course: { title: "The course", description: "All lessons, for good. Start whenever you like." },' only="!ai"
    pro: { title: "Pro", description: "Everything, and 500 answers every month." },
    answers: { title: "500 answers", description: "For the months when you need more. They don't run out." },
```

```ts into="src/words/selling.en.ts" after='    course: { title: "The course", description: "All lessons, for good. Start whenever you like." },' only="ai"
    pro: { title: "Pro", description: "Five times as much as without a plan." },
```

```ts into="src/words/selling.hu.ts" after='    course: { title: "A tanfolyam", description: "Az összes lecke, örökre a tiéd. Akkor kezded, amikor jólesik." },' only="!ai"
    pro: { title: "Pro", description: "Minden funkció, és havonta 500 válasz." },
    answers: { title: "500 válasz", description: "Azokra a hónapokra, amikor több kell. Nem jár le." },
```

```ts into="src/words/selling.hu.ts" after='    course: { title: "A tanfolyam", description: "Az összes lecke, örökre a tiéd. Akkor kezded, amikor jólesik." },' only="ai"
    pro: { title: "Pro", description: "Ötször annyi, mint előfizetés nélkül." },
```

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { selling, sellingProblems } from "./selling.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  selling,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...sellingProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { selling, sellingProblems } from "./selling.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  selling,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...sellingProblems,
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "../features/selling/selling.css";
```

```tsx into="src/routes/__root.tsx" after='import { getUser } from "../features/account/functions.ts";' only="tanstack"
import { To } from "../features/selling/To.tsx";
```

```tsx into="src/routes/__root.tsx" after="          <p>{words.footer}</p>" only="tanstack"
          <p>
            <To path="/withdraw">{words.selling.withdraw.title}</To>
          </p>
```

```tsx into="src/app/[lang]/layout.tsx" after='import { Header } from "../../features/account/Header.tsx";' only="nextjs"
import { To } from "../../features/selling/To.tsx";
```

```tsx into="src/app/[lang]/layout.tsx" after="            <p>{words.footer}</p>" only="nextjs"
            <p>
              <To path="/withdraw">{words.selling.withdraw.title}</To>
            </p>
```

```tsx into="src/routes/_signed-in/account.tsx" after='import { connected, ownPassword } from "../../features/account/functions.ts";' only="tanstack"
import { To } from "../../features/selling/To.tsx";
```

```tsx into="src/routes/_signed-in/account.tsx" before="      <DeleteAccount" only="tanstack"
      <p>
        <To path="/purchases">{words.selling.mine.title}</To>
      </p>
```

```tsx into="src/app/[lang]/account/page.tsx" after='import { ownPassword } from "../../../features/account/user.server.ts";' only="nextjs"
import { To } from "../../../features/selling/To.tsx";
```

```tsx into="src/app/[lang]/account/page.tsx" before="      <DeleteAccount" only="nextjs"
      <p>
        <To path="/purchases">{words.selling.mine.title}</To>
      </p>
```

```ts into="src/routes/sitemap[.]xml.ts" after='sitemap(["/"' only="tanstack !ai"
, "/buy/course", "/buy/pro", "/buy/answers", "/withdraw"
```

```ts into="src/routes/sitemap[.]xml.ts" after='sitemap(["/"' only="ai"
, "/buy/course", "/buy/pro", "/withdraw"
```

```ts into="src/app/sitemap.ts" after='const pages = ["/"' only="nextjs"
, "/buy/course", "/buy/pro", "/buy/answers", "/withdraw"
```

```json into="package.json"
{
  "config": {
    "pages": ["/buy/pro", "/withdraw", "/hu/buy/pro", "/hu/withdraw"]
  }
}
```
