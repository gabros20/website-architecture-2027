// A stand-in for the real API: same addresses, same answers, data in memory. The dev server and the browser tests use
// it, the build does not contain it. It is also the shortest description of what the app expects from a backend.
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

export function createApi({ signedIn = true } = {}) {
  let session = signedIn;
  let next = 100;
  const loans: Loan[] = [
    lend("1", "track-saw", "Ada Kern", -5, -2, null),
    lend("2", "laser-level", "Bo Lind", -1, 1, null),
    lend("3", "tile-cutter", "Chidi Obi", -2, 0, null),
    lend("4", "hammer-drill", "Dana Reis", -9, -6, -6),
  ];
  const isFree = (tool: string) => !loans.some((loan) => loan.tool === tool && !loan.back);

  return async (request: Request): Promise<Response> => {
    const route = `${request.method} ${new URL(request.url).pathname.replace("/api", "")}`;
    const body = async () => (await request.json()) as Record<string, unknown>;

    if (route === "POST /session") {
      // The demo login: any email with the password "toolshed".
      if ((await body()).password !== "toolshed") return json({ error: "That email and password do not match." }, 401);
      session = true;
      return json({ name: "Desk" });
    }
    if (!session) return json({ error: "Sign in first." }, 401);
    if (route === "GET /session") return json({ name: "Desk" });
    if (route === "DELETE /session") {
      session = false;
      return json({});
    }
    if (route === "GET /loans") return json(loans);
    if (route === "GET /tools")
      return json(
        tools.map(({ id, name, group, day, weight }) => ({ id, name, group, day, weight, free: isFree(id) })),
      );
    if (route === "POST /loans") {
      const { tool, member, days } = NewLoan.parse(await body());
      if (!isFree(tool)) return json({ error: "Somebody just took this one. Pick another tool." }, 409);
      const loan = lend(String(next++), tool, member, 0, days, null);
      loans.push(loan);
      return json(loan, 201);
    }
    const loan = loans.find((l) => route === `POST /loans/${l.id}/return`);
    if (loan) {
      loan.back ??= dayFromNow();
      return json(loan);
    }
    return json({ error: "There is no such address." }, 404);
  };
}

export default createApi();
