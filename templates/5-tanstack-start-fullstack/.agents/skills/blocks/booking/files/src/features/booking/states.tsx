import { inDays, type States } from "../../lib/state.ts";
import { BookingForm } from "./BookingForm.tsx";
import { GuestBooking } from "./GuestBooking.tsx";
import { Plan } from "./Plan.tsx";

const zone = "Europe/Budapest";
const hour = (day: number, clock: number) => new Date(inDays(day).setUTCHours(clock, 0, 0, 0));
const times = [2, 3, 6, 7].flatMap((day) => [8, 9, 10, 13].map((clock) => hour(day, clock)));
const booking = { offer: "call", state: "booked", isOpen: true, starts: hour(4, 9), ends: hour(4, 10), zone } as const;
const row = {
  id: "1",
  version: 1,
  offer: "call",
  starts: hour(4, 9),
  ends: hour(4, 10),
  until: null,
  zone,
  name: "Ada Kern",
  email: "ada@example.com",
  note: "",
  locale: "en",
  sent: "",
  createdAt: inDays(-1),
} as const;

const states: States = ({ booking: t }) => ({
  "Choosing a time": <BookingForm offer="call" times={times} zone={zone} t={t.form} />,
  "No time is free": <BookingForm offer="call" times={[]} zone={zone} t={t.form} />,
  "A guest, booked": <GuestBooking link="1" booking={{ ...booking, times }} t={t} />,
  "A guest, waiting for a yes": <GuestBooking link="1" booking={{ ...booking, state: "asked", times: [] }} t={t} />,
  "A guest, cancelled": (
    <GuestBooking link="1" booking={{ ...booking, state: "cancelled", isOpen: false, times: [] }} t={t} />
  ),
  "Staff, nothing ahead": <Plan rows={{ keys: ["person:me"], ahead: [], closed: [] }} t={t} />,
  "Staff, a question, a booking and a closed week": (
    <Plan
      rows={{
        keys: ["person:me"],
        ahead: [
          { ...row, state: "asked", until: hour(1, 9), note: "I'd like to talk about a new website." },
          { ...row, id: "2", state: "booked" },
        ],
        closed: [{ id: "3", key: "person:me", starts: hour(20, 8), ends: hour(27, 8), zone }],
      }}
      t={t}
    />
  ),
});
export default states;
