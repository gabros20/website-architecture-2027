import type { Locale } from "../../words/locales.ts";
import type { Need } from "../holds/store.server.ts";

export type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface Offer {
  /** What it takes: a person, a room, both. Two offers with the same person can't be booked at the same time. */
  needs: Need[];
  minutes: number;
  /** Minutes afterwards that nobody can book, for a break or for cleaning. */
  gap?: number;
  /** Minutes between two times on offer. Without it the booking and its gap: with less, one booking takes two of them. */
  step?: number;
  /** Where it happens. Its clock counts, not the one of the server or the visitor. */
  zone: string;
  /** When it is open, by that clock. "26:00" is two at night. */
  hours: Partial<Record<Day, [opens: string, closes: string][]>>;
  /** Hours that somebody has to book ahead. 12 without it. */
  notice?: number;
  /** Days that can be seen and booked. 30 without it. */
  ahead?: number;
  /** You say yes or no to each one. Without it, a free time is booked at once. */
  asks?: boolean;
  /** Who hears about it. BOOKING_TO without it. */
  to?: string;
  /** The language of the mails to them. */
  locale: Locale;
}

/** What visitors can book, each at /book/<name>. A new one is a line here, and its words in words/booking.*.ts. */
export const offers = {
  call: {
    needs: [{ key: "person:me" }],
    minutes: 30,
    gap: 15,
    zone: "Europe/Budapest",
    hours: {
      mon: [["09:00", "17:00"]],
      tue: [["09:00", "17:00"]],
      wed: [["09:00", "17:00"]],
      thu: [["09:00", "17:00"]],
      fri: [
        ["09:00", "12:00"],
        ["13:00", "15:00"],
      ],
    },
    locale: "en",
  },
} satisfies Record<string, Offer>;

/** Everything that these need: how many there are of it, and by which clock it is closed. */
export const kept = keptIn(Object.values<Offer>(offers));
export function keptIn(all: Offer[]) {
  const found = new Map<string, { units: number; zone: string }>();
  for (const { needs, zone } of all)
    for (const { key, units = 1 } of needs) {
      // Otherwise the one that says more would give away what isn't there.
      if ((found.get(key)?.units ?? units) !== units)
        throw new Error(`Two offers disagree on how many ${key} there are`);
      found.set(key, { units, zone: found.get(key)?.zone ?? zone });
    }
  return found;
}

export type OfferName = keyof typeof offers;
export const isOffer = (name: string): name is OfferName => Object.hasOwn(offers, name);
export const offerOf = (name: OfferName): Offer => offers[name];
