import { fallback, z } from "../../lib/zod.ts";
import { type Locale, locales } from "../../words/locales.ts";

/** The number of a purchase, without letters that look like digits. Nobody can guess one. */
export const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const groups = (text: string) => text.replace(/(.{4})(?=.)/g, "$1-");
export const numberFrom = (bytes: Iterable<number>) => groups([...bytes].map((one) => LETTERS[one % 32]).join(""));
/** As somebody types it: with small letters, with spaces or without anything between. */
export const Number12 = z.pipe(
  z.pipe(
    z.string().check(z.maxLength(40, "number")),
    z.transform((text: string) => groups(text.toUpperCase().replace(/[^0-9A-Z]/g, ""))),
  ),
  z.string().check(z.regex(new RegExp(`^[${LETTERS}]{4}(-[${LETTERS}]{4}){2}$`), "number")),
);

const language = fallback(z.enum(locales as [Locale, ...Locale[]]), "en");
const key = z.string().check(z.maxLength(60));

/** Everything a visitor can do, at /api/selling. */
export const Act = z.discriminatedUnion("act", [
  z.object({
    act: z.literal("buy"),
    locale: language,
    product: key,
    price: key,
    gift: z.optional(z.literal("on")),
    code: z.optional(key),
  }),
  z.object({ act: z.literal("open"), locale: language, code: key }),
  z.object({ act: z.literal("manage"), locale: language, number: Number12 }),
  z.object({
    act: z.literal("withdraw"),
    locale: language,
    number: Number12,
    name: z.string().check(z.trim(), z.minLength(2, "name"), z.maxLength(100, "longName")),
    email: z.email("email").check(z.maxLength(200, "email")),
  }),
]);
export type Act = z.infer<typeof Act>;

/** Something to pay, as the page needs it. */
export interface Offer {
  key: string;
  amount: number;
  currency: string;
  /** Null: once. */
  every: { unit: string; count: number } | null;
}

/** Stripe counts in the smallest coin, with a few exceptions: https://docs.stripe.com/currencies */
const DIGITS: Record<string, number> = { isk: 2, ugx: 2, mga: 0 };

/** "€9 / month", "€25 / 3 months" */
export function priceOf({ amount, currency, every }: Offer, locale: string) {
  const money = new Intl.NumberFormat(locale, { style: "currency", currency, trailingZeroDisplay: "stripIfInteger" });
  const sum = money.format(amount / 10 ** (DIGITS[currency] ?? money.resolvedOptions().maximumFractionDigits ?? 2));
  if (!every) return sum;
  const time = new Intl.NumberFormat(locale, { style: "unit", unit: every.unit, unitDisplay: "long" });
  if (every.count > 1) return `${sum} / ${time.format(every.count)}`;
  // Nobody says "one month" here.
  return `${sum} / ${time.formatToParts(1).find(({ type }) => type === "unit")!.value}`;
}

export const dayOf = (date: Date, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(date);

/** The month of a paid period that `now` is in. A year is paid at once, and its credits come every month. */
export function monthOf(from: Date, to: Date, now: Date) {
  const months = Math.max(1, Math.round((to.getTime() - from.getTime()) / (30.44 * 86_400_000)));
  const after = (count: number) => {
    if (count >= months) return to;
    const at = new Date(from);
    at.setUTCMonth(at.getUTCMonth() + count);
    // The 31st of a month with 30 days is the 30th.
    if (at.getUTCDate() !== from.getUTCDate()) at.setUTCDate(0);
    return at;
  };
  let month = 0;
  while (month < months - 1 && after(month + 1) <= now) month++;
  return { from: after(month), to: after(month + 1) };
}

/** This month, and the next one when it is paid already. So nobody is without credits while the month turns. */
export function monthsOf(from: Date, to: Date, now: Date) {
  const month = monthOf(from, to, now);
  return month.to < to ? [month, monthOf(from, to, month.to)] : [month];
}
