import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { loansQuery } from "../../features/loans/api.ts";
import { LendDialog } from "../../features/loans/LendDialog.tsx";
import { dayFromNow, LoanSearch, pick, stateOf } from "../../features/loans/loans.ts";
import { LoanTable } from "../../features/loans/LoanTable.tsx";
import { toolsQuery } from "../../features/tools/api.ts";

export const Route = createFileRoute("/_staff/loans")({
  validateSearch: LoanSearch,
  search: { middlewares: [stripSearchParams({ show: "out", q: "" })] },
  head: () => ({ meta: [{ title: "Loans | Print studio desk" }] }),
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(loansQuery), queryClient.ensureQueryData(toolsQuery)]),
  component: Loans,
});

const views = [
  ["out", "Out now"],
  ["late", "Late"],
  ["all", "All"],
] as const;

function Loans() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: loans } = useSuspenseQuery(loansQuery);
  const today = dayFromNow();
  const found = pick(loans, search, today);
  const late = loans.filter((loan) => stateOf(loan, today) === "late").length;

  return (
    <>
      <div className="cluster between">
        <h1>Loans</h1>
        <LendDialog />
      </div>
      <p className="muted">
        {late === 0 ? "Nothing is late." : `${late} ${late === 1 ? "machine is" : "machines are"} late.`}
      </p>
      <div className="cluster between">
        <nav className="cluster" aria-label="Show">
          {views.map(([show, text]) => (
            <Link
              key={show}
              className="button"
              from="/loans"
              search={(old) => ({ ...old, show })}
              activeOptions={{ exact: true, includeSearch: true }}
            >
              {text}
            </Link>
          ))}
        </nav>
        <input
          className="input search"
          type="search"
          aria-label="Search loans"
          placeholder="Machine or member"
          value={search.q}
          onChange={(event) =>
            void navigate({ search: (old) => ({ ...old, q: event.target.value }), replace: true, resetScroll: false })
          }
        />
      </div>
      {found.length > 0 ? (
        <LoanTable loans={found} today={today} />
      ) : (
        <div className="empty stack">
          <h2>No loans here</h2>
          <p className="muted">{search.q ? "Nothing matches this search." : "Lend a machine and it shows up."}</p>
        </div>
      )}
    </>
  );
}
