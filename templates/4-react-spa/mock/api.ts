// A stand-in for the real API: same addresses, same answers, data in memory. The dev server and the browser tests use
// it. A build contains it only with VITE_SAMPLE_DATA=true. It is also the shortest description of what the app expects
// from a backend.
import type { Loan } from "../src/features/loans/loans.ts";
import { dayFromNow, NewLoan } from "../src/features/loans/loans.ts";
import tools from "./tools.json" with { type: "json" };

const json = (body: unknown, status = 200) => Response.json(body, { status });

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
    const names = request.headers.get("accept-language")?.startsWith("hu") ? hungarian : {};
    const named = (loan: Loan) => ({ ...loan, toolName: names[loan.tool]?.name ?? loan.toolName });
    // `code` is what the app reads. `error` is for the person who reads the logs.
    const no = (status: number, code: string, error: string) => json({ code, error }, status);
    const body = async () => (await request.json()) as Record<string, unknown>;

    if (route === "POST /session") {
      // The demo login: any email with the password "studio".
      if ((await body()).password !== "studio") return no(401, "wrong_login", "That email and password do not match.");
      data.session = true;
      changed(data);
      return json({ name: "Desk" });
    }
    if (!data.session) return no(401, "signed_out", "Sign in first.");
    if (route === "GET /session") return json({ name: "Desk" });
    if (route === "DELETE /session") {
      data.session = false;
      changed(data);
      return json({});
    }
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
      changed(data);
      return json(named(loan), 201);
    }
    const loan = loans.find((l) => route === `POST /loans/${l.id}/return`);
    if (loan) {
      loan.back ??= dayFromNow();
      changed(data);
      return json(named(loan));
    }
    return no(404, "not_found", "There is no such address.");
  };
}

export default createApi();
