# Booking: meetings, tools, rooms and homes

How one small core can book a person's time, a machine, a room or a holiday home, and how it fits into our [building blocks](building-blocks.md). Written 29 December 2026. **Status: researched and tried as a prototype. No recipe is built yet.** `tried` means we ran it, `read` means source code or official docs, `opinion` is a judgement.

## 1. The answer

Yes, it is one thing. Every kind of booking makes the same promise: **while it is yours, nobody else gets it.** That is the one atom we don't have. We call it `hold`. Everything else a booking needs is there already.

| Block `booking` | Atom | Today |
| --- | --- | --- |
| Nobody else gets the same time | **`hold`** | **New.** The print studio of our demo has a simple form of it, for whole days |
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

## 3. The core

Three tables and one function.

```sql
create table things (
  id int generated always as identity primary key,
  zone text not null,             -- where the thing is, never where the server or the visitor is
  units int not null default 1,   -- how many there are of it
  gap int not null default 0,     -- minutes it needs afterwards
  step int not null default 30    -- minutes between two times on offer
);
create table bookings (
  id uuid primary key default gen_random_uuid(),
  state text not null,            -- held, asked, booked, cancelled
  until timestamptz,              -- held and asked end here
  starts timestamptz not null, ends timestamptz not null,
  version int not null default 0  -- counts changes, the calendar entry needs it
);
create table claims (
  thing int not null references things, unit int not null,
  during tstzrange not null check (not isempty(during)),   -- with the gap
  booking uuid references bookings on delete cascade,      -- empty: closed for repair, holiday
  constraint one_at_a_time exclude using gist (
    int4range(thing, thing, '[]') with &&, int4range(unit, unit, '[]') with &&, during with &&)
);
```

`exclude` is a unique key for periods: Postgres refuses a second row that overlaps. Written with ranges like this, it needs no extension, so it is the same on Neon, on your own server and in PGlite.

```text
hold(tx, booking, things, from, to)
  1. lock the rows of these things and of those the booking had, always in the order of their numbers
  2. let go of what this booking had, and of holds on these things that have run out
  3. for each thing: take the first unit that is free for the whole period and the gap
  4. nothing free? Error, and the transaction takes everything back
```

**The rules around it:**

1. **Every change goes through `hold`:** book, move, confirm, extend, pay. The lock makes it orderly, the constraint makes it true, also for code that forgets the lock.
2. **A booking that is moved stays the same row.** Its claims are exchanged in one step, so it never stands in its own way.
3. **A payment claims again.** It doesn't look whether its hold is still there, see section 4.
4. **The gap is part of the claim.** Then the database guards it too.
5. **A period includes its start and not its end.** One guest leaves at 11, the next may come at 11, plus the gap.
6. **The server offers and checks with the same query.** A time that wasn't offered can't be booked by changing the request.
7. **The price is calculated on the server and copied into the booking,** in cents.

A course is a thing with 20 units, and the time of its teacher is closed with a claim without a booking. A whole house claims all its rooms.

## 4. What we tried

On Postgres 17, on a Mac.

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
| One person's meetings and nothing else | Buy it, see section 9 |

A row for every five minutes works too (tried, 24 ms for 50 people). It writes 12 rows for an hour, and somebody has to choose the smallest step on the first day. `without overlaps` in Postgres 18 is the same promise in the SQL standard. It would need Postgres 18 and an extension for the numbers.

## 5. How a booking lives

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

## 6. Message, notice, question, alarm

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
- **Built today:** message (`later` + `sendMail`), notice (recipe `notices`), alarm (recipes `jobs` and `ops`). **Missing is the question.** It is a booking in the state `asked`, a job for its deadline, and a page with yes and no. The page asks for a login, because a chat link can be passed on.
- **Reminders need no cancelling.** The job carries the booking and its start. When it runs and the booking was moved or cancelled, it does nothing. In one engine we read, a moved appointment is never reminded again, because its log only knows that a reminder went out.

## 7. Calendars, from none to both ways

Without a calendar everything works. Each step only comes with a need.

| Step | What the person gets | What it costs |
| --- | --- | --- |
| 0. Mail | A confirmation, and a page with their bookings | |
| 1. **Calendar file in the mail** | The entry in Google, Apple or Outlook. A change moves the same entry | About 30 lines, no account anywhere |
| 2. Private address to subscribe to | All bookings in the calendar app of the owner | A secret address. Outlook may need more than a day to refresh (read), so it is an overview and no notice |
| 3. **Own appointments block free times** | Whoever is at the dentist can't be booked | A connection to Google or Apple, a copy of the busy times, an alarm when it breaks |
| 4. Bookings are written into the calendar | They appear at once | The same connection, one job for each booking |
| 5. Changes in the calendar change the booking | | **Not planned.** The app decides, the calendar shows |

**Step 1.** The entry keeps its identity through `UID`, which is the id of the booking, and through `SEQUENCE`, which is `version`. A cancellation is the same `UID` with `METHOD:CANCEL`. Times in UTC need no description of the zone (read). SMTP with Nodemailer sends the file in both forms that mail programs look for. Resend over HTTP documents it only as an attachment. **How Gmail, Outlook and Apple Mail show that has to be tried with real mailboxes.**

**Step 3, Google.** For one business that runs its own app, the shortest way is a service account to which the owner shares the calendar. No consent page, no review by Google, no token that expires. For many people with accounts of their own it is a login with Google. Then Google wants to review the app above 100 users, and an app in test mode loses its access after seven days (read). `emulate`, which we use already, has a Google Calendar for tests.

**Step 3, Apple.** iCloud speaks CalDAV with an app password. Apple describes no limit for such a password, so it probably opens mail and contacts too (opinion). Encrypt it, and say so beside the field. The same adapter fits Nextcloud and Fastmail. `tsdav` (MIT) is a maintained client for it (read).

**What an outside calendar may do here:**

- **Its appointments go into a table of their own, without the constraint.** They are news from outside and may overlap anything. Our claims are promises.
- **An appointment lands on a booking?** That is a question to the owner, never a silent cancellation.
- **The calendar doesn't answer?** Engines either offer everything or nothing then. We would keep offering from the copy, and when it is older than an hour, new bookings become `asked` and an alarm goes out (opinion).

**Airbnb and Booking.com** exchange calendar files every three and every two hours (read). No program can prevent double booking over that. Whoever rents one home on several platforms needs a paid channel manager, or answers each request by hand.

## 8. Security

| What can go wrong | What we do |
| --- | --- |
| Somebody blocks the whole calendar with free bookings | `limit` for each visitor and address, a hold until the address is confirmed, and at most so many ahead for each person |
| A guest without an account changes a booking | A link with a random key, stored as a hash, valid until the booking is over |
| A mail scanner opens every link and cancels | A link only shows a page. Cancelling is a button |
| Free times tell when somebody is away | Only as far ahead as needed, and never a reason |
| A changed request: other price, other time, other length | Price and offer are calculated again on the server |
| The key of a calendar gets lost | The smallest right that Google offers, encrypted, and the key for it outside the database |
| Guests stay in the database for ever | `forget`, so many days after the end. Invoices have other periods, ask the accountant |

An agent books with the same functions. Looking at free times is `read`. It may hold a time, and the person confirms.

## 9. What others do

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
| [Easy!Appointments](https://github.com/alextselegidis/easyappointments), [LibreBooking](https://github.com/LibreBooking/librebooking), [QloApps](https://github.com/Qloapps/QloApps), [Thunderbird Appointment](https://github.com/thunderbird/appointment), [CloudMeet](https://github.com/dennisklappe/CloudMeet) | A check before saving | The first row of our table in section 4 |

**What we take as ideas:** the constraint from Dayotter, jobs in the same transaction from Tymeslot, "claim again, or give the money back" from Louez, conflicts from outside that wait for a person from Kamra, guest links as hashes from Calnode. **No code:** several of them are AGPL or GPL.

**Buy or build?** Cal.com closed its source in April 2026. What stayed open is Cal.diy, and its own README recommends it for personal use and not for production (read).

- **One person takes meetings:** use a hosted service and link to it. It has video links, all calendars and a free plan.
- **Build it when** the thing isn't a person's time, when a booking hangs on your own data or payments, or when several clients need the same.

## 10. What we leave out

- **Tickets for events.** Thousands of people at one second, seats and scanning at the door are another trade. [pretix](https://github.com/pretix/pretix) and [Hi.Events](https://github.com/HiEventsDev/Hi.Events) do that.
- **Repeated bookings.** Later as twelve bookings that belong together, never as a rule that is calculated.
- **Overbooking on purpose,** waiting lists, taking turns between colleagues, limits per week and month.
- **A second framework for times.** No library for repeated events and none for time zones.

## 11. Order of work

1. **Recipe `hold`:** the tables, the function, the query for free times, and the tests from section 4. `bun run add` has to learn to bring its own SQL, because Drizzle can't describe this constraint. A test must fail when the constraint is missing.
2. **Recipe `booking`, for meetings:** page with free times, guests without an account, calendar file, reminder, link for changes, page for the owner, the question. Calendar steps 0 to 2.
3. **Use it ourselves,** for calls booked on one of our own sites, in the same app as its contact form.
4. **Several units and days,** with the tools of the print studio as the test that the core is the same.
5. **Google and Apple,** steps 3 and 4.
6. **Payment with a hold,** when a project takes money.

Steps 1, 2 and 4 need no account.

**What would prove this wrong:** if step 4 has to change the tables or `hold` for tools, then it isn't one core. Then meetings and rentals become two blocks that share the idea only.

## Appendix: the query for free times

The one from section 4. `$1` thing, `$2` and `$3` first and last day, `$4` length in minutes, `$5` earliest start. `hours` has the opening hours for each weekday in minutes from midnight, up to 48 hours so that a night can end tomorrow. `special` replaces them on single days, and an empty time there means closed.

```sql
with p as (select * from things where id = $1),
 d as (select day::date from generate_series($2::date - 1, $3::date, '1 day') day),
 o as (select d.day, h.opens, h.closes from d join hours h on h.thing = $1 and h.weekday = extract(isodow from d.day)
       where not exists (select 1 from special s where s.thing = $1 and s.day = d.day)
       union all
       select s.day, s.opens, s.closes from special s join d using (day) where s.thing = $1 and s.opens is not null),
 w as (select (o.day + make_interval(mins => o.opens)) at time zone p.zone a,
              (o.day + make_interval(mins => o.closes)) at time zone p.zone b from o, p),
 s as (select distinct g starts, g + make_interval(mins => $4) ends
       from w, p, generate_series(w.a, w.b - make_interval(mins => $4), make_interval(mins => p.step)) g)
select s.starts from s, p
where (s.starts at time zone p.zone)::date between $2::date and $3::date and s.starts > $5
  and exists (select 1 from generate_series(1, p.units) u where not exists (
    select 1 from claims c
    where int4range(c.thing, c.thing, '[]') && int4range(p.id, p.id, '[]')
      and int4range(c.unit, c.unit, '[]') && int4range(u, u, '[]')
      and c.during && tstzrange(s.starts, s.ends + make_interval(mins => p.gap))))
order by 1
```

It doesn't yet leave out holds that have run out. For days and nights the length is counted in calendar days and not in 24 hours, which is part of step 4.

## Sources

[Exclusion constraints](https://www.postgresql.org/docs/17/sql-createtable.html), [temporal constraints in Postgres 18](https://neon.com/postgresql/18/temporal-constraints), [PGlite extensions](https://pglite.dev/extensions/), [calendar mail: RFC 5546](https://www.rfc-editor.org/rfc/rfc5546), [RFC 6047](https://www.rfc-editor.org/rfc/rfc6047), [advice of CalConnect](https://devguide.calconnect.org/imip/best-practices/), [Nodemailer calendar events](https://nodemailer.com/message/calendar-events), [Resend API](https://resend.com/docs/api-reference/emails/send-email), [Outlook subscriptions](https://support.microsoft.com/en-us/office/cff1429c-5af6-41ec-a5b4-74f2c278e98c), [Google Calendar scopes](https://developers.google.com/workspace/calendar/api/auth), [sharing a calendar](https://developers.google.com/workspace/calendar/api/concepts/sharing), [apps that Google hasn't verified](https://support.google.com/cloud/answer/7454865), [tokens in test mode](https://developers.google.com/identity/protocols/oauth2), [Apple app passwords](https://support.apple.com/en-us/102654), [tsdav](https://tsdav.vercel.app/), [emulate](https://github.com/vercel-labs/emulate), [Airbnb calendar sync](https://www.airbnb.com/help/article/99), [Booking.com calendar sync](https://partner.booking.com/en-us/help/rates-availability/extranet-calendar/how-synchronize-your-calendars-across-channels), [Stripe Checkout](https://docs.stripe.com/payments/checkout/managing-limited-inventory), [Cal.com goes closed source](https://cal.com/blog/cal-com-goes-closed-source-why).
