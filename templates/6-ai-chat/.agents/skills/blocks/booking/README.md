# Booking a time

A visitor picks a free time at `/book/call`, without an account. Both sides get a mail with an entry for their calendar, and the guest a link to move or cancel. Staff see what is coming up at `/bookings`, close times, and say yes or no where you want to decide yourself. It is made of [holds](../holds/README.md), [jobs](../jobs/README.md), [limits](../limits/README.md) and [staff](../staff/README.md).

- **What can be booked is a line in `offers.ts`:** what it takes (a person, a room, both), how long, the break afterwards, opening hours, and the time zone of the place. Its words are in `words/booking.*.ts`, and its page is `/book/<name>`. Two offers with the same person never overlap.
- **The clock of the place counts,** through every change to summer time. Whoever sits elsewhere sees their own clock beside it.
- **No calendar account is needed.** The mail carries a calendar file, and a change moves or removes the same entry. The app decides and the calendar shows: an appointment that you enter there blocks nothing here. Close that time in `/bookings`.
- **`asks: true` makes it a question to you.** The time is kept for two days, you are reminded after half of that, and without an answer it is free again and the guest hears so. That holds when no job runs, too: only the mail is late then.
- **What looks like spam or a flood is a question as well,** kept for twelve hours. Five of them can keep a time of an offer in twelve hours, and the next ones hear that it's too much right now. So a script can't fill your calendar.
- **You decide about what you see.** When the guest has moved the booking since you opened the page, your yes is refused and you look again.
- **The link in the mail is the key to one booking.** It isn't shown on the page, so whoever types a stranger's address gets nowhere. Opening it changes nothing, because programs open links in mails. Only its buttons do.
- **A mail to a guest contains nothing that somebody typed,** or anybody could write to strangers through you. What the guest wrote is in your mail and in `/bookings`.
- **It works without scripts,** as plain forms. A static website can link to the page.
- One visitor books five times in ten minutes at most, one address three times a day. Bookings are deleted a year after they were. Say the same in your privacy notice.
- `BOOKING_TO` gets the mails, or `to` in the offer. An answer to a mail reaches the other person. In production one of the two is needed: without it your mails fail, and the alarm of [jobs](../jobs/README.md) says so.
- The links are signed with `BETTER_AUTH_SECRET`. When you change it, links in older mails stop working, and those guests have to write to you.

## Before you go live

Send yourself one booking with your real mail provider before you go live, and look at it in the mail programs that your guests use. Apple Mail shows the file below the text. Gmail shows a card with the time and the buttons Yes, Maybe and No, and two things about it matter:

- **The first mail of a sender puts nothing into the calendar.** Gmail asks first, and "Yes" alone adds nothing either. Press "Add to calendar" once in your own mail. A guest may never do it, so the reminder stays important.
- **"No" on that card cancels nothing.** Gmail answers to `BOOKING_TO` by mail, and the app doesn't read mails. The mail to the guest says so. When you get such an answer, cancel it in `/bookings`.

## What is in it

| | |
| --- | --- |
| Brings along | [holds](../holds/README.md), [jobs](../jobs/README.md), [limits](../limits/README.md), [staff](../staff/README.md) |
| Pages | `/book/<offer>`, `/booking/<key>`, `/bookings` (signed in) |
| Addresses | `/api/book/<offer>`, `/api/booking/<key>` |
| Tables | `bookings`, `closings` |
| Settings | `BOOKING_TO` |
| To call from your code | `asGuest`, `book`, `changeAsGuest`, `decide`, `expire`, `keyOf`, `plan` |
| Adds itself to | `server/jobs.ts`, `server/keep.ts` |
| Tests | `src/features/booking/booking.test.ts`, `src/features/booking/times.test.ts`, `src/lib/ics.test.ts`, `tests/e2e/booking.spec.ts` |

## Where it stops

- It offers times of a day. Nights, several days and carts of things need another page.
- Opening hours are lines in a file, so changing them is a release. For a customer who does it alone, build a table and a page.
- "Any of our three colleagues" doesn't exist: each person is an offer of their own. There is no series such as every Tuesday, and no waiting list.
- It takes no money.
- Calendars are told and never read.
- `/bookings` shows the next 200.
- The links of guests are signed with `BETTER_AUTH_SECRET`. After a new one they open nothing, and a guest writes to you instead.

## While a page is open

- **Somebody was faster:** the page says so, shows the times that are left, and keeps what was typed.
- **The answer got lost:** the form sends the same number again, and it is the same booking.
- **The guest moved while staff had the list open:** a yes counts only for the time that was on the screen.

## Build on it

- **More people:** an offer for each, with `needs: [{ key: "person:anna" }]` and her address in `to`. For a meeting of two, put both into `needs`.
- **Rooms and tools** by the hour are offers too: `needs: [{ key: "room:2" }]`, or `{ key: "tool:drill", units: 3 }` when there are three.
- **Nights, days and carts of things** need another page than a list of times, and the same `hold`. Build that page on [holds](../holds/README.md) and keep the mails and the link from here.
- **Payment:** `hold` with `until`, then the money, and `hold` again without it when the money is there. [selling](../selling/README.md) shows how to ask Stripe.
- **Into a chat:** call `alarm` from [jobs](../jobs/README.md) or a webhook of your own in `bookingMail`. Send the time and a link, and no names.
- **Another field in the form** goes into `NewBooking`, the table, `BookingForm.tsx` and the mail to you. Never into the mail to the guest.
- **Keep:** a booking and its `hold` change in one transaction. The tests with two guests at once have to stay.

## In your files

```ts into="src/words/en.ts" after='import { account, links, signIn } from "./account.en.ts";'
import { booking, bookingProblems } from "./booking.en.ts";
```

```ts into="src/words/en.ts" after="  account,"
  booking,
```

```ts into="src/words/en.ts" after="  problems: {"
    ...bookingProblems,
```

```ts into="src/words/hu.ts" after='import { account, links, signIn } from "./account.hu.ts";'
import { booking, bookingProblems } from "./booking.hu.ts";
```

```ts into="src/words/hu.ts" after="  account,"
  booking,
```

```ts into="src/words/hu.ts" after="  problems: {"
    ...bookingProblems,
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "../features/booking/booking.css";
```

```css into="src/styles/index.css" after='@import "./site.css";'
@import "./open-form.css";
```

```ts into="src/routes/sitemap[.]xml.ts" after='sitemap(["/"' only="tanstack"
, "/book/call"
```

```ts into="src/app/sitemap.ts" after='const pages = ["/"' only="nextjs"
, "/book/call"
```

```json into="package.json"
{
  "config": {
    "pages": ["/book/call", "/hu/book/call"],
    "preview": { "BOOKING_TO": "host@example.com" }
  }
}
```

```sh into=".env.example"
# Who hears about bookings, and whom guests write to.
BOOKING_TO=
```

```ts into="src/features/staff/places.ts" after='  { path: "/people", name: words.staff.title },'
  { path: "/bookings", name: words.booking.plan.title },
```
