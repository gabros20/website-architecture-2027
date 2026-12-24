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

/** A guess on the safe side: 2.5 bytes for a token. English needs about 4, Chinese 3. */
export const tokensIn = (text: string) => Math.ceil(new TextEncoder().encode(text).length / 2.5);
