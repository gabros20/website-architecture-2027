import { z } from "../../lib/zod.ts";

export const Loan = z.object({
  id: z.string(),
  tool: z.string(),
  toolName: z.string(),
  member: z.string(),
  /** Calendar days, YYYY-MM-DD. */
  out: z.iso.date(),
  due: z.iso.date(),
  back: z.iso.date().nullable(),
});
export type Loan = z.infer<typeof Loan>;

export const NewLoan = z.object({
  tool: z.string().min(1, "Pick a tool."),
  member: z.string().trim().min(2, "Write who takes it."),
  days: z.coerce.number("Write a number of days.").int().min(1, "At least one day.").max(30, "30 days at most."),
});
export type NewLoan = z.infer<typeof NewLoan>;

/** What the address bar can filter by: /?show=late&q=saw */
export const LoanSearch = z.object({
  show: z.enum(["out", "late", "all"]).default("out").catch("out"),
  q: z.string().default("").catch(""),
});
export type LoanSearch = z.infer<typeof LoanSearch>;

export type LoanState = "out" | "late" | "back";

export const stateOf = (loan: Loan, today: string): LoanState =>
  loan.back ? "back" : loan.due < today ? "late" : "out";

/** The loans that match, with the most urgent first. */
export function pick(loans: Loan[], { show, q }: LoanSearch, today: string): Loan[] {
  const words = q.toLowerCase().trim();
  return loans
    .filter((loan) => {
      const state = stateOf(loan, today);
      if (show === "late" && state !== "late") return false;
      if (show === "out" && state === "back") return false;
      return `${loan.toolName} ${loan.member}`.toLowerCase().includes(words);
    })
    .toSorted((a, b) => Number(!!a.back) - Number(!!b.back) || a.due.localeCompare(b.due));
}

/** The visitor's own calendar day, not the UTC one. */
export function dayFromNow(days = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("sv");
}
