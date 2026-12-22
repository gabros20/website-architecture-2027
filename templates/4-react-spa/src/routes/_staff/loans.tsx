import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { loansQuery } from "../../features/loans/api.ts";
import { LendDialog } from "../../features/loans/LendDialog.tsx";
import { dayFromNow, LoanSearch, pick, stateOf } from "../../features/loans/loans.ts";
import { LoanTable } from "../../features/loans/LoanTable.tsx";
import { useWords, wordsNow } from "../../lib/words/index.ts";
import { toolsQuery } from "../../features/tools/api.ts";

export const Route = createFileRoute("/_staff/loans")({
  validateSearch: LoanSearch,
  search: { middlewares: [stripSearchParams({ show: "out", q: "" })] },
  head: () => ({ meta: [{ title: `${wordsNow().loans.title} | ${wordsNow().desk}` }] }),
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(loansQuery), queryClient.ensureQueryData(toolsQuery)]),
  component: Loans,
});

const views = ["out", "late", "all"] as const;

function Loans() {
  const words = useWords();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: loans } = useSuspenseQuery(loansQuery);
  const today = dayFromNow();
  const found = pick(loans, search, today);
  const late = loans.filter((loan) => stateOf(loan, today) === "late").length;

  return (
    <>
      <div className="cluster between">
        <h1>{words.loans.title}</h1>
        <LendDialog />
      </div>
      <p className="muted">{words.loans.late(late)}</p>
      <div className="cluster between">
        <nav className="cluster" aria-label={words.loans.show}>
          {views.map((show) => (
            <Link
              key={show}
              className="button"
              from="/loans"
              search={(old) => ({ ...old, show })}
              activeOptions={{ exact: true, includeSearch: true }}
            >
              {words.loans.views[show]}
            </Link>
          ))}
        </nav>
        <input
          className="input search"
          type="search"
          aria-label={words.loans.search}
          placeholder={words.loans.placeholder}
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
          <h2>{words.loans.emptyTitle}</h2>
          <p className="muted">{search.q ? words.loans.nothingMatches : words.loans.empty}</p>
        </div>
      )}
    </>
  );
}
