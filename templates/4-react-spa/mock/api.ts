// A stand-in for the real API: same addresses, same answers, data in memory. The dev server and the browser tests use
// it. A build contains it only with VITE_SAMPLE_DATA=true. It is also the shortest description of what the app expects
// from a backend.
import type { Loan } from "../src/features/loans/loans.ts";
import { dayFromNow, NewLoan } from "../src/features/loans/loans.ts";
import tools from "./tools.json" with { type: "json" };

const json = (body: unknown, status = 200) => Response.json(body, { status });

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

export type Data = { session: boolean; next: number; loans: Loan[] };

export const freshData = (session = true): Data => ({
  session,
  next: 100,
  loans: [
    lend("1", "duplicator", "Ada Kern", -5, -2, null),
    lend("2", "book-press", "Bo Lind", -1, 1, null),
    lend("3", "platen-press", "Chidi Obi", -2, 0, null),
    lend("4", "cylinder-press", "Dana Reis", -9, -6, -6),
  ],
});

/** `changed` runs after every change, for a copy that has to survive a reload. */
export function createApi({ data = freshData(), changed = (_data: Data) => {} } = {}) {
  const { loans } = data;
  const isFree = (tool: string) => !loans.some((loan) => loan.tool === tool && !loan.back);

  return async (request: Request): Promise<Response> => {
    const route = `${request.method} ${new URL(request.url).pathname.replace("/api", "")}`;
    const body = async () => (await request.json()) as Record<string, unknown>;

    if (route === "POST /session") {
      // The demo login: any email with the password "studio".
      if ((await body()).password !== "studio") return json({ error: "That email and password do not match." }, 401);
      data.session = true;
      changed(data);
      return json({ name: "Desk" });
    }
    if (!data.session) return json({ error: "Sign in first." }, 401);
    if (route === "GET /session") return json({ name: "Desk" });
    if (route === "DELETE /session") {
      data.session = false;
      changed(data);
      return json({});
    }
    if (route === "GET /loans") return json(loans);
    if (route === "GET /tools")
      return json(
        tools.map(({ id, name, group, day, weight }) => ({ id, name, group, day, weight, free: isFree(id) })),
      );
    if (route === "POST /loans") {
      const { tool, member, days } = NewLoan.parse(await body());
      if (!isFree(tool)) return json({ error: "Somebody just took this one. Pick another machine." }, 409);
      const loan = lend(String(data.next++), tool, member, 0, days, null);
      loans.push(loan);
      changed(data);
      return json(loan, 201);
    }
    const loan = loans.find((l) => route === `POST /loans/${l.id}/return`);
    if (loan) {
      loan.back ??= dayFromNow();
      changed(data);
      return json(loan);
    }
    return json({ error: "There is no such address." }, 404);
  };
}

export default createApi();
