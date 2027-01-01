import { useWords } from "../../words/index.ts";
import { DOLLAR, type Spent } from "./cost.ts";

/** "$0.0123", and "≈ $0.0123" when a part of it is a guess. The one way to show costs, so they look alike on each page. */
export function useMoney() {
  const { intl } = useWords();
  const way = { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol" } as const;
  const exact = new Intl.NumberFormat(intl, { ...way, minimumFractionDigits: 4 });
  const short = new Intl.NumberFormat(intl, way);
  return {
    spent: ({ cost, guessed }: Spent) => `${guessed ? "≈ " : ""}${exact.format(cost / DOLLAR)}`,
    dollars: (amount: number) => short.format(amount / DOLLAR),
  };
}
