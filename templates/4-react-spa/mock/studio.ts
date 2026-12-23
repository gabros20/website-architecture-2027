// The print studio in the stand-in API: machines and loans. The example of this template.
import type { Loan } from "../src/features/loans/loans.ts";
import { dayFromNow, NewLoan } from "../src/features/loans/loans.ts";
import type { Ask } from "./api.ts";
import tools from "./tools.json" with { type: "json" };

/** The names in Hungarian, for a request with `accept-language: hu`. Members' names and ids stay as they are. */
const hungarian: Record<string, { name: string; group: string }> = {
  "cylinder-press": { name: "Próbanyomó sajtó", group: "Nyomtatás" },
  "platen-press": { name: "Tégelysajtó", group: "Nyomtatás" },
  "screen-table": { name: "Szitanyomó asztal", group: "Nyomtatás" },
  duplicator: { name: "Stencilgép", group: "Nyomtatás" },
  guillotine: { name: "Papírvágó gép", group: "Vágás" },
  "book-press": { name: "Könyvprés", group: "Kötészet" },
};

/** Days are counted from today, so the demo always has something late. */
const lend = (id: string, tool: string, member: string, out: number, due: number, back: number | null): Loan => ({
  id,
  tool,
  toolName: tools.find((t) => t.id === tool)?.name ?? tool,
  member,
  out: dayFromNow(out),
  due: dayFromNow(due),
  back: back === null ? null : dayFromNow(back),
});

export type Studio = { next: number; loans: Loan[] };

export const freshStudio = (): Studio => ({
  next: 100,
  loans: [
    lend("1", "duplicator", "Ada Kern", -5, -2, null),
    lend("2", "book-press", "Bo Lind", -1, 1, null),
    lend("3", "platen-press", "Chidi Obi", -2, 0, null),
    lend("4", "cylinder-press", "Dana Reis", -9, -6, -6),
  ],
});

export async function studio({ route, lang, body, json, no, changed }: Ask, data: Studio) {
  const { loans } = data;
  const isFree = (tool: string) => !loans.some((loan) => loan.tool === tool && !loan.back);
  const names = lang.startsWith("hu") ? hungarian : {};
  const named = (loan: Loan) => ({ ...loan, toolName: names[loan.tool]?.name ?? loan.toolName });

  if (route === "GET /loans") return json(loans.map(named));
  if (route === "GET /tools")
    return json(
      tools.map(({ id, name, group, day, weight }) => ({
        id,
        name,
        group,
        ...names[id],
        day,
        weight,
        free: isFree(id),
      })),
    );
  if (route === "POST /loans") {
    const { tool, member, days } = NewLoan.parse(await body());
    if (!isFree(tool)) return no(409, "tool_taken", "Somebody just took this one.");
    const loan = lend(String(data.next++), tool, member, 0, days, null);
    loans.push(loan);
    changed();
    return json(named(loan), 201);
  }
  const loan = loans.find((l) => route === `POST /loans/${l.id}/return`);
  if (!loan) return undefined;
  loan.back ??= dayFromNow();
  changed();
  return json(named(loan));
}
