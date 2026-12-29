# Booking: meetings, tools, rooms and homes

How one small core can book a person's time, a machine, a room or a holiday home, and how it fits into our [building blocks](building-blocks.md). Written 29 December 2026. **Status: `bun run add holds` and `bun run add booking` are built and tested, steps 1 and 2 of section 12. Connections to Google and Apple, payment and pages for nights are proposed.** `tried` means we ran it, `read` means source code or official docs, `opinion` is a judgement.

## 1. The answer

Yes, it is one thing. Every kind of booking makes the same promise: **while it is yours, nobody else gets it.** That was the one atom we didn't have. We call it `hold`. Everything else a booking needs was there already.

| A booking needs | Atom | Where it is |
| --- | --- | --- |
| Nobody else gets the same time | **`hold`** | **New:** recipe `holds`. The print studio of our demo has a simple form of it, for whole days |
| Confirmation, reminder, calendar entry | `later` + `send` | Recipe `jobs` |
| Nobody blocks the whole calendar | `limit` | Recipe `limits` |
| A payment that arrives twice counts once | `once` | Recipe `webhooks` |
| The owner sees what is new | `live` | Recipe `notices` |
| Guests are forgotten after a while | `forget` | Recipe `jobs` |

**It is a block inside an app, and no central service.** Booking and payment, or booking and loan, belong into one transaction. For static sites it is an app beside them, made with `bun run new` and `bun run add`, like the one for [forms](forms-and-media.md).

## 2. One core, five uses

| | Meeting | Tool, machine | Room, desk | Holiday home | Course |
| --- | --- | --- | --- | --- | --- |
| The thing | A person | A kind of tool | A room | A home | The course |
| How many of it | 1 | As many as you own | 1 | 1 | Its places |
| Counted in | Minutes | Hours or days | Hours | Nights | Fixed times |
| Gap afterwards | A break | Checking, charging | Airing | Cleaning | |
| Needs more than one thing | Two people, a room | A set | Room and projector | All rooms of a house | Teacher and room |
| Usual end | Booked at once | Booked, picked up, back | Booked at once | Asked, then paid | Paid |

These are settings and numbers. The core never learns what a holiday home is. **What stays in each app:** prices, seasons, deposits, taxes, handing things over, house rules. The five rental engines we read have a thing, a period, states that keep it busy and a check for free times in common, and differ in exactly those points.

## 3. What we challenged before building, and what changed

The first draft had one feature with three tables. We held it against our own rules: an atom makes one promise, a block is made of atoms, nothing is built before a need names it.

| The draft | What was wrong with it | Built |
| --- | --- | --- |
| `bookings` and `claims` belong together | A loan, a repair or an order needs the promise too, and none of them is a booking | **Two recipes.** `holds` knows things, periods and holders. It has no page, no mail and no idea what a booking is |
| Length, gap, steps and opening hours are columns of the thing | One person has a short call and a long visit on offer. The thing is the same, the offer isn't | **Thing and offer are apart.** Two offers that need the same person can't overlap, without a line of code for it |
| Tables for opening hours and exceptions | A page to edit them that nobody asked for | Offers are in one file, `offers.ts`. Closed days are claims without a booking, and staff enter them on a page |
| Somebody has to create a thing first | A step to forget, and a second list beside the tools or rooms you have already | A thing is a name, `person:anna` or `tool:${id}`. `hold` makes the row |
| The key of a guest is random and stored as a hash | A reminder has to contain the link, and a hash can't be turned back | The key is the id with a signature. Every mail can build it, and nothing is stored. The price: a new `BETTER_AUTH_SECRET` ends the old links |
| Guests confirm their address first | One more step for everybody, against a few bad ones | Limits. A flood or a filled trap turns into a question to the owner |

## 4. The core as built

**`holds`, the atom:** two tables and four functions.

```ts
hold(db, holder, needs, { starts, ends, until? })  // all of it, or "taken" and nothing has changed
letGo(db, holder)
isFree(needs, starts, ends, except?)               // for the `where` of any query
```

```sql
ALTER TABLE "claims" ADD CONSTRAINT "one_at_a_time" EXCLUDE USING gist (
  int4range("thing_id", "thing_id", '[]') WITH &&,
  int4range("unit", "unit", '[]') WITH &&,
  tstzrange("starts", "ends") WITH &&
);
```

`EXCLUDE` is a unique key for periods: Postgres refuses a second row that overlaps. Written with ranges like this, it needs no extension, so it is the same on Neon, on your own server and in PGlite. Drizzle can't describe it, so `bun run add` learned to bring SQL of its own.

1. **Every change goes through `hold`:** book, move, confirm, extend, pay. It locks the things in the order of their names, gives back what the holder had, removes holds that have run out, and takes the first free units. The lock makes it orderly, the constraint makes it true, also for code that forgets the lock.
2. **What is moved never stands in its own way,** because old and new are exchanged in one step.
3. **A payment claims again.** It doesn't look whether its hold is still there, see section 5.
4. **The gap is part of the claim.** Then the database guards it too.
5. **A period includes its start and not its end.** One guest leaves at 11, the next may come at 11, plus the gap.

**`booking`, the block:** one table of its own, made of `hold`, `later`, `send`, `limit` and `forget`.

- `/book/<offer>` for visitors, `/booking/<key>` for guests, `/bookings` for staff.
- **The server offers and checks with the same query.** A time that wasn't offered can't be booked by changing the request.
- **Booking and mails are one transaction.** Each mail names the version of the booking it is about. When the booking has changed before it leaves, it does nothing.
- **Guests need no script and no account.** Every change is a plain form.

A course is a thing with 20 units, and the time of its teacher is closed with a claim without a booking. A whole house claims all its rooms. A price is calculated on the server and copied into the booking, in cents.

**Is it one core?** We said it isn't if tools need other tables or another `hold`. They don't: a test takes nights with cleaning, a house with its rooms and five drills through the same code. What nights need is another page than a list of times, and that page isn't built.

## 5. What we tried

On Postgres 17, on a Mac, with the prototype. The race test of the recipe repeats the second and third row of it: 50 people want the same hour, then 1,600 changes, 40 at once.

| Question | Result |
| --- | --- |
| 50 people want overlapping hours at the same moment, 25 rounds | Check first, then save: double booked in 25 of 25 rounds. With the constraint: never, 8 ms for all 50 |
| Person and room together, claimed in any order | 97 deadlocks in 8 rounds of 40, five seconds a round. In a fixed order with the lock: none, 18 ms |
| 3,000 bookings, moves, cancellations and payments, 40 at once | No overlap, no booking without its claim, no unexpected error |
| A payment arrives just as its hold runs out, with that moment stretched on purpose | **Our first version gave the hour to both, in all 10 tries where somebody else came in between.** It only looked whether the hold was there. Since a payment claims again: never, and it knows when to give the money back |
| Free times from one SQL query, in seven time zones, across clock changes | 115,825 times are the same as from a second program written with `Temporal`, on Postgres and in PGlite |
| Is that comparison strict enough? | A common mistake, midnight plus so many hours, gives 39 wrong times in it |
| Speed with 200,000 bookings | 31 ms for three weeks of free times |
| Several units: is it bad to fix the unit when booking? | 0.5 to 2.3 % fewer bookings when nearly everything is booked out. Sorting them again isn't worth its code |

**Why free times are calculated in the database:** `Temporal` is missing in Node 24, where our apps run on Vercel, and Postgres knows all clock changes. Opening hours are kept as local times with the zone of the thing, and free times are never stored.

**Three ways to the same promise, by need:**

| Need | Take |
| --- | --- |
| Whole days, one of each | A row for each day with a primary key, as in the demo. The simplest, keep it |
| Hours, gaps, several units, things together | `hold` |
| One person's meetings and nothing else | Buy it, see section 10 |

A row for every five minutes works too (tried, 24 ms for 50 people). It writes 12 rows for an hour, and somebody has to choose the smallest step on the first day. `without overlaps` in Postgres 18 is the same promise in the SQL standard. It would need Postgres 18 and an extension for the numbers.

## 6. How a booking lives

```text
            ┌── time is up ──▶ (free again)
held ───────┤
 (paying,   └── paid, or address confirmed ──▶ booked ──▶ over
 confirming)                                    ▲  │
asked ── the owner says yes ────────────────────┘  └──▶ cancelled
 (waits)  └── no, or no answer in time ──▶ cancelled, and the guest is told
```

- **`held`, `asked` and `booked` keep the thing busy.** Everything else doesn't. "Over" is not a state, it is a time.
- **A hold ends by itself.** The next one who wants the time removes it, so nothing depends on a clock. Free times ignore holds that have run out.
- **With Stripe a hold lasts at least 30 minutes,** because a checkout can't end sooner (read). Give the hold a few minutes more.
- **Paid, but the time is gone?** Give the money back and say so. That has to be a job that is tried again.

`asked`, `booked` and `cancelled` are built. `held` waits for the first project that takes money, and `hold` has the date for it already.

## 7. Message, notice, question, alarm

You asked for the difference between alert and notify. The question that separates them: **what happens if nobody reads it?** With that there are four, not two.

| | For whom | If nobody reads it | How it behaves | Example |
| --- | --- | --- | --- | --- |
| **Message** | The guest | They stand before a closed door | Is part of the booking, can't be switched off, is tried for days | Confirmation, change, reminder |
| **Notice** | The owner | Nothing | Can be read later, collected, switched off | "New booking on Tuesday at 14:00" |
| **Question** | The owner | A guest waits, and the answer becomes no | Has a deadline, asks a second time, ends when one person has answered | "Does Saturday suit you?" |
| **Alarm** | Whoever runs the app | A promise breaks | Once for each fault, stays open until solved, an agent looks first | Mails don't leave. The calendar connection is gone |

- **Which channel is a setting, not a kind.** All four can go by mail or into a chat. A message to a guest needs a channel that the guest gave us, so today it is mail.
- **Chats get no names.** "New booking, Tuesday 14:00" and a link. What a visitor typed doesn't belong into a chat, that rule exists already in `alarm`.
- **Alarms go to the operator, notices to the owner.** The studio that rents out printers can't do anything about a wrong mail key.
- **All four are built:** message (`later` + `sendMail`), notice (recipe `notices`), alarm (recipes `jobs` and `ops`), and since `booking` the question. It is a booking in the state `asked`, a job that asks a second time, one for the deadline, and a page with yes and no. The page asks for a login, because a link can be passed on.
- **Reminders need no cancelling.** The job carries the booking and its start. When it runs and the booking was moved or cancelled, it does nothing. In one engine we read, a moved appointment is never reminded again, because its log only knows that a reminder went out.

## 8. Calendars, from none to both ways

Without a calendar everything works. Each step only comes with a need. **Built: steps 0 and 1.**

| Step | What the person gets | What it costs |
| --- | --- | --- |
| 0. Mail | A confirmation, and a page with their bookings | |
| 1. **Calendar file in the mail** | The entry in Google, Apple or Outlook. A change moves the same entry | About 30 lines, no account anywhere |
| 2. Private address to subscribe to | All bookings in the calendar app of the owner | A secret address. Outlook may need more than a day to refresh (read), so it is an overview and no notice |
| 3. **Own appointments block free times** | Whoever is at the dentist can't be booked | A connection to Google or Apple, a copy of the busy times, an alarm when it breaks |
| 4. Bookings are written into the calendar | They appear at once | The same connection, one job for each booking |
| 5. Changes in the calendar change the booking | | **Not planned.** The app decides, the calendar shows |

**Step 1.** The entry keeps its identity through `UID`, which is the id of the booking, and through `SEQUENCE`, which is `version`. A cancellation is the same `UID` with `METHOD:CANCEL`. Times in UTC need no description of the zone (read). What a real mailbox showed on 29 December 2026:

| | Apple Mail | Gmail in the browser |
| --- | --- | --- |
| One file, as Resend sends it and our `smtp` too | One entry, right time, right zone | One file |
| Nodemailer's own way, `icalEvent` | The same file twice | The same file twice |
| Card, sent by Resend (HTTP and SMTP) | | Booked and moved: time and Yes, Maybe, No. Cancelled: "This event has been cancelled" |
| Entry by itself | | **No, not from a sender that is new to you.** Gmail asks first, and "Yes" turned green without adding anything. Only "Add to calendar" is left |

So we send one ordinary file with its method. A cancelled entry that is only opened looked exactly like a booked one, so its title now begins with "Cancelled".

Over SMTP, Resend lists the file without the `method=` that we send. The card is there all the same, so what counts for Gmail is `METHOD` inside the file. We said the opposite here before we had tried it.

The card brought two things that we hadn't thought of:

- **The calendar is a help and no proof.** Gmail holds back the entry of a sender that the guest never dealt with, and for a guest that is every one of us. So the mail says everything that the entry says, and the reminder comes by mail.
- **Gmail shows "No", although our entry asks for no answer** (`RSVP=FALSE`). Whoever presses it believes to have cancelled. The answer goes by mail to the owner, and the time stays taken. The mail to the guest now says that "No" doesn't cancel, right above the link that does. Reading such answers would need an address that receives mail for the app. That is a step for later, when a real site loses times this way.

An entry that asks for an answer (`NEEDS-ACTION`, `RSVP=TRUE`) behaved the same, so ours stays as it is.

**Not tried:** whether an entry that a guest has added moves and disappears by itself in Google Calendar, a sender with a domain of its own, and Outlook. **Send yourself one booking with your real mail service before you go live.**

**Step 3, Google.** For one business that runs its own app, the shortest way is a service account to which the owner shares the calendar. No consent page, no review by Google, no token that expires. For many people with accounts of their own it is a login with Google. Then Google wants to review the app above 100 users, and an app in test mode loses its access after seven days (read). `emulate`, which we use already, has a Google Calendar for tests.

**Step 3, Apple.** iCloud speaks CalDAV with an app password. Apple describes no limit for such a password, so it probably opens mail and contacts too (opinion). Encrypt it, and say so beside the field. The same adapter fits Nextcloud and Fastmail. `tsdav` (MIT) is a maintained client for it (read).

**What an outside calendar may do here:**

- **Its appointments go into a table of their own, without the constraint.** They are news from outside and may overlap anything. Our claims are promises.
- **An appointment lands on a booking?** That is a question to the owner, never a silent cancellation.
- **The calendar doesn't answer?** Engines either offer everything or nothing then. We would keep offering from the copy, and when it is older than an hour, new bookings become `asked` and an alarm goes out (opinion).

**Airbnb and Booking.com** exchange calendar files every three and every two hours (read). No program can prevent double booking over that. Whoever rents one home on several platforms needs a paid channel manager, or answers each request by hand.

## 9. Security

| What can go wrong | What we do |
| --- | --- |
| Somebody blocks the whole calendar with free bookings | Five tries in ten minutes for each visitor, three a day for each address. More than 30 an hour for one offer wait for a yes |
| Somebody uses us to write to strangers | A mail to a guest has no word in it that anybody typed. The page doesn't show the link, only the mail has it |
| A guest without an account changes a booking | A signed link that opens one booking and no other, until it is over |
| A mail scanner opens every link and cancels | A link only shows a page. Cancelling is a button |
| Free times tell when somebody is away | Only as far ahead as needed, and never a reason |
| A changed request: other price, other time, other length | Price and offer are calculated again on the server |
| The key of a calendar gets lost | The smallest right that Google offers, encrypted, and the key for it outside the database |
| Guests stay in the database for ever | `forget`, so many days after the end. Invoices have other periods, ask the accountant |

An agent books with the same functions. Looking at free times is `read`. It may hold a time, and the person confirms.

## 10. What others do

Fourteen engines, source code read on 29 December 2026, nothing of it run. The largest looks were at the way a booking is saved.

| Engine | What stops two bookings at the same moment | What we saw |
| --- | --- | --- |
| [Dayotter](https://github.com/Dayotter/dayotter) | A constraint like ours | The only one. It doesn't cover the breaks or a second host |
| [Tymeslot](https://github.com/Tymeslot/tymeslot) | One lock for each person, then a count | No hole found. Also plans its calendar jobs in the same transaction |
| [Louez](https://github.com/Synapsr/Louez), rental | Locks the product, counts again | No hole found |
| [Punctual](https://github.com/CCCrafts/punctual), [Calnode](https://github.com/Calnode/calnode) | A row for every five minutes. One connection to SQLite | Hold for overlaps |
| [Kamra](https://github.com/Kamra-PMS/kamra-pms), hotel. [Seatsurfing](https://github.com/seatsurfing/seatsurfing) | Locks | One path each, giving out rooms and approving, goes past them |
| [Cal.diy](https://github.com/calcom/cal.diy) | A unique key from start, end and person | 9:00 to 10:00 and 9:30 to 10:30 are two different keys. Confirming sets no key |
| [Pronto](https://github.com/SGrappelli/pronto), salons | Two locks with different names | "Anyone" and "Anna" don't wait for each other |
| [Easy!Appointments](https://github.com/alextselegidis/easyappointments), [LibreBooking](https://github.com/LibreBooking/librebooking), [QloApps](https://github.com/Qloapps/QloApps), [Thunderbird Appointment](https://github.com/thunderbird/appointment), [CloudMeet](https://github.com/dennisklappe/CloudMeet) | A check before saving | The first row of our table in section 5 |

**What we take as ideas:** the constraint from Dayotter, jobs in the same transaction from Tymeslot, "claim again, or give the money back" from Louez, conflicts from outside that wait for a person from Kamra, guest links as hashes from Calnode. **No code:** several of them are AGPL or GPL.

**Buy or build?** Cal.com closed its source in April 2026. What stayed open is Cal.diy, and its own README recommends it for personal use and not for production (read).

- **One person takes meetings:** use a hosted service and link to it. It has video links, all calendars and a free plan.
- **Build it when** the thing isn't a person's time, when a booking hangs on your own data or payments, or when several clients need the same.

## 11. What we leave out

- **Tickets for events.** Thousands of people at one second, seats and scanning at the door are another trade. [pretix](https://github.com/pretix/pretix) and [Hi.Events](https://github.com/HiEventsDev/Hi.Events) do that.
- **Repeated bookings.** Later as twelve bookings that belong together, never as a rule that is calculated.
- **Overbooking on purpose,** waiting lists, taking turns between colleagues, limits per week and month.
- **A second framework for times.** No library for repeated events and none for time zones.

## 12. Order of work

1. ✔ **Recipe `holds`:** the tables, the functions, the constraint. Its tests fail when the constraint is missing (tried).
2. ✔ **Recipe `booking`:** free times, guests without an account, calendar file, reminder, link for changes, page for staff, the question. In all four templates that have a database and pages.
3. **Use it ourselves,** for calls booked on one of our own sites, in the same app as its contact form.
4. **A page for nights and for several units,** with the tools of the print studio. The core for it is tested.
5. **An address to subscribe to, then Google and Apple,** steps 2 to 4 of section 8.
6. **Payment with a hold,** when a project takes money.

Step 5 and 6 need accounts.

## Appendix: the query for free times

It is in `times.server.ts` of the recipe. Postgres goes through the days in the zone of the place, puts the opening hours on the clock of each day, cuts them into steps and leaves out what `isFree` says is taken. For nights the length has to be counted in calendar days and not in 24 hours, which is part of step 4.

## Sources

[Exclusion constraints](https://www.postgresql.org/docs/17/sql-createtable.html), [temporal constraints in Postgres 18](https://neon.com/postgresql/18/temporal-constraints), [PGlite extensions](https://pglite.dev/extensions/), [calendar mail: RFC 5546](https://www.rfc-editor.org/rfc/rfc5546), [RFC 6047](https://www.rfc-editor.org/rfc/rfc6047), [advice of CalConnect](https://devguide.calconnect.org/imip/best-practices/), [Nodemailer calendar events](https://nodemailer.com/message/calendar-events), [Resend API](https://resend.com/docs/api-reference/emails/send-email), [Outlook subscriptions](https://support.microsoft.com/en-us/office/cff1429c-5af6-41ec-a5b4-74f2c278e98c), [Google Calendar scopes](https://developers.google.com/workspace/calendar/api/auth), [sharing a calendar](https://developers.google.com/workspace/calendar/api/concepts/sharing), [apps that Google hasn't verified](https://support.google.com/cloud/answer/7454865), [tokens in test mode](https://developers.google.com/identity/protocols/oauth2), [Apple app passwords](https://support.apple.com/en-us/102654), [tsdav](https://tsdav.vercel.app/), [emulate](https://github.com/vercel-labs/emulate), [Airbnb calendar sync](https://www.airbnb.com/help/article/99), [Booking.com calendar sync](https://partner.booking.com/en-us/help/rates-availability/extranet-calendar/how-synchronize-your-calendars-across-channels), [Stripe Checkout](https://docs.stripe.com/payments/checkout/managing-limited-inventory), [Cal.com goes closed source](https://cal.com/blog/cal-com-goes-closed-source-why).
