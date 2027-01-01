/** Dollars for a million tokens, as providers print them. */
export interface Price {
  input: number;
  cached: number;
  written: number;
  output: number;
  /** Some models cost more once the request is longer than this. */
  long?: Omit<Price, "long"> & { over: number };
}

/** Tokens of one call. The first three add up to the input, and thinking is part of the output. */
export interface Tokens {
  fresh: number;
  cached: number;
  written: number;
  output: number;
  reasoning?: number | undefined;
}

/** A dollar in the unit of the ledger: billionths. */
export const DOLLAR = 1_000_000_000;

// Prices become whole millionths first, so nothing is lost in fractions.
const part = (count: number, dollars: number) => count * Math.round(dollars * 1_000_000);

/** What a call cost, rounded up to the next billionth. */
export function costOf(tokens: Tokens, price: Price) {
  const input = tokens.fresh + tokens.cached + tokens.written;
  const p = price.long && input > price.long.over ? price.long : price;
  const sum =
    part(tokens.fresh, p.input) +
    part(tokens.cached, p.cached) +
    part(tokens.written, p.written) +
    part(tokens.output, p.output);
  return Math.ceil(sum / 1000);
}

/** The most a call can cost: nothing cached, everything written to the cache, and the longest answer. */
export const mostOf = (input: number, output: number, price: Price) =>
  costOf(
    price.written > price.input
      ? { fresh: 0, cached: 0, written: input, output }
      : { fresh: input, cached: 0, written: 0, output },
    price,
  );

/** The longest answer that this money buys after a request of this size. The other way round than `mostOf`. */
export function longestFor(money: number, input: number, price: Price) {
  const p = price.long && input > price.long.over ? price.long : price;
  if (!p.output) return Infinity;
  return Math.max(0, Math.floor(((money - mostOf(input, 0, price)) * 1000) / Math.round(p.output * 1_000_000)));
}

/** A guess on the safe side: 2.5 bytes for a token. English needs about 4, Chinese 3. */
export const tokensIn = (text: string) => Math.ceil(new TextEncoder().encode(text).length / 2.5);

/** What calls cost together. */
export interface Spent {
  cost: number;
  /** So much of it is a guess. */
  guessed: number;
}

/** Adds them up. */
export const total = (all: Spent[]): Spent =>
  all.reduce((sum, one) => ({ cost: sum.cost + one.cost, guessed: sum.guessed + one.guessed }), {
    cost: 0,
    guessed: 0,
  });
