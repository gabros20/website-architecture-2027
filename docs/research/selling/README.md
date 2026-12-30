# Research: selling digital things

What we read and ran on 29 December 2026, before the design in [selling](../../selling.md). The design has the conclusions and the table of all formats. Here are the notes behind it, so nobody has to look them up again.

`read` means docs, source code or the text of a law. `tried` means we ran it. `summary` means we only read somebody's account of it.

## Run it

An empty Postgres is enough.

```sh
MODEL_URL=postgres://… bun test docs/research/selling     # the formats, with the pieces of the design
MODEL_URL=postgres://… bun docs/research/selling/race.ts   # events in the wrong order, clicks at the same moment
```

- [model.ts](model.ts): `access` and `credits`, as small as they can be. The recipes start from here.
- [formats.test.ts](formats.test.ts): 28 tests, one for each hard format and each attack.
- [race.ts](race.ts): the numbers in the design. The delays are made up, so they show that it happens and not how often.

## What the platforms sell

From their code, to check that our list has no hole.

| Platform | Its kinds | What it taught us |
| --- | --- | --- |
| [Gumroad](https://github.com/antiwork/gumroad) (`app/models/link.rb`) | digital, course, ebook, newsletter, membership, podcast, audiobook, physical, bundle, commission, call, coffee | Three of the twelve are work or thanks and no content: commission, call, coffee. Beside them: gift, preorder, instalments, offer code, licence, upsell |
| Gumroad, connections | Circle, Discord, Zoom, Google Calendar | Access in another place is a kind of its own |
| [Polar](https://github.com/polarsource/polar) (`models/benefit.py`) | custom, Discord, GitHub repository, downloads, licence keys, credits, feature flag, Slack channel | **A right is tied to an order, a subscription, or a person who gave it by hand.** The same idea as our `source`, and the database guards it |
| [Ghost](https://github.com/TryGhost/Ghost) (`core/server/models`) | member, product, offer, gift, donation, newsletter, comment | Gifts got a service of their own with about 20 files |

Teachable, Podia, Kajabi, Whop and beehiiv add coaching hours, workshops and lessons that open one after the other (summary).

## Stripe

- **Events come in any order and sometimes twice.** `created` can't be used to sort them. Tries for three days in the real account, three times in a sandbox ([webhooks](https://docs.stripe.com/webhooks), read).
- **"Completed" isn't "paid".** With a bank debit, `checkout.session.completed` arrives while `payment_status` is `unpaid`. Then `checkout.session.async_payment_succeeded` or `…_failed` follows (read).
- **States of a subscription** ([list](https://docs.stripe.com/billing/subscriptions/webhooks), read): give access for `trialing` and `active`. `past_due` is trying again, so tell the person. End it for `canceled` and `unpaid`. `incomplete` has 23 hours. `unpaid` only exists when the settings of the account ask for it.
- **Money that goes back:** `charge.refunded`, `charge.dispute.created`, `radar.early_fraud_warning.created`. They name a payment, and from there it goes to the invoice and the subscription (read).
- **Entitlements** are created by subscriptions, change at the start of the next period, and an event holds ten at most. We found no word on things paid once, and didn't try it.
- **Managed Payments**, Stripe as the seller: `managed_payments[enabled]=true` on the checkout, for once and monthly. Sellers from 37 countries, Hungary is one. Only Stripe's own checkout page or links, no page of ours with a card field, no address of our own, no Connect. Each product needs a tax code from its list: courses, software, AI services, e-books, films. **Not for work with a person in it.** Buyers see "Sold through Link". Stripe answers them, and may refund when we don't answer in 48 hours ([eligibility](https://docs.stripe.com/payments/managed-payments/eligibility), [how it works](https://docs.stripe.com/payments/managed-payments/how-it-works), read). 3.5% on the whole amount with tax, and the normal fees ([price](https://support.stripe.com/questions/managed-payments-pricing), summary).
- **Pay what you want** can't be combined with other things, discounts or monthly payments ([docs](https://docs.stripe.com/payments/checkout/pay-what-you-want), summary).
- **Agreement at the checkout:** a box for the terms with words of our own is possible, and needs the address of the terms in the account ([docs](https://docs.stripe.com/payments/checkout/customization/policies), summary).
- **Counting usage** is now done with Metronome, a second product. The older Billing Meters are no longer the advice for new projects (read).
- **A sandbox without signing up:** `stripe sandbox create`. Later `stripe sandbox claim` takes it into an account (read).
- **Keys:** a restricted key (`rk_`), one for each app.

## What we looked at and didn't take

| | Why not |
| --- | --- |
| [Better Auth's Stripe plugin](https://github.com/better-auth/better-auth/blob/main/docs/content/docs/plugins/stripe.mdx) | [A subscription that is `past_due` counts as none, so a second one starts and both are paid](https://github.com/better-auth/better-auth/issues/13666). [Failed saving is answered with "received"](https://github.com/better-auth/better-auth/issues/10534). Both open on 29 December |
| ["How I stay sane implementing Stripe"](https://github.com/t3dotgg/how-i-stripe) | The idea is right and ours too: one function that asks for the state. As written, an older answer can be saved last |
| [Autumn](https://docs.useautumn.com/), [Lago](https://github.com/getlago/lago) (AGPL), [OpenMeter](https://github.com/openmeterio/openmeter) (Apache) | A service beside the app, made for counting usage. Autumn lets people in when it can't be reached (summary) |
| [Stripe's sync engine](https://github.com/stripe/sync-engine) (Apache) | Copies all of Stripe into Postgres. We need six facts |
| [emulate](https://github.com/vercel-labs/emulate) for the tests | Has customers, prices, checkouts and signed events. No subscriptions, portal, refunds or list of events, and our checkout got a 500 (tried, 0.15) |
| [Bugsink](https://github.com/bugsink/bugsink), [GlitchTip](https://gitlab.com/glitchtip/glitchtip-backend) | The next step after `faults`. PolyForm Shield and MIT |
| [Medusa](https://github.com/medusajs/medusa), [Vendure](https://github.com/vendurehq/vendure) | For real shops. MIT with a part for companies, and GPL or paid |

## The law

For private buyers. Notes for the talk with a lawyer, no advice.

- **[45/2014. (II. 26.) Korm. rendelet](https://njt.jog.gov.hu/jogszabaly/2014-45-20-22)** (read, version of December 2026):
  - § 22 (1a) to (1c): the online form asks for the decision, the name, the contract and where the confirmation goes. It is called „elállás a szerződéstől”, the second button „elállás megerősítése”. It is there and easy to find for the whole period. The confirmation has the content, the day and the time.
  - § 29 (1) m): digital content, no withdrawal when the buyer agreed before, declared to know that the right is lost, **and** got the confirmation.
  - § 29 (1) a): a service, only after it is completely done.
  - § 26: whoever ends a service that has begun pays for the part they had.
- **The button comes from [Directive 2023/2673](https://www.hoganlovells.com/en/publications/eu-consumer-protection-law-update-new-mandatory-withdrawal-button-what-online-traders-need-to-know)** and applies since 19 June 2026 (summary).
- **[C-234/25, Sky Österreich](https://curia.europa.eu/site/upload/docs/application/pdf/2026-07/cp260097en.pdf)**, 9 July 2026: a streaming service that adapts to its user is a digital service, so the 14 days stay (summary). Nobody said yet what a course is.
- **Invoices in Hungary:** Számlázz.hu and Billingo send each invoice to NAV and have an interface for programs (summary). How a sale through Managed Payments is booked, only an accountant can say.

## Open questions

1. Is a course content or a service? For a lawyer.
2. Does Stripe show the withdrawal button when it is the seller? Ask Stripe.
3. Is a live webinar allowed with Managed Payments? Ask Stripe.
4. Are credits that are bought today and used later taxed when they are bought? For an accountant.
