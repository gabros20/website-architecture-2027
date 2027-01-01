import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { loansQuery, useTakeBack } from "../../features/loans/api.ts";
import { LendDialog } from "../../features/loans/LendDialog.tsx";
import { dayFromNow, LoanSearch, pick, stateOf } from "../../features/loans/loans.ts";
import { LoanTable } from "../../features/loans/LoanTable.tsx";
import { problem } from "../../lib/problem.ts";
import { useWords, wordsNow } from "../../words/index.ts";
import { toolsQuery } from "../../features/tools/api.ts";

export const Route = createFileRoute("/_signed-in/loans")({
  validateSearch: LoanSearch,
  search: { middlewares: [stripSearchParams({ show: "out", q: "" })] },
  head: () => ({ meta: [{ title: `${wordsNow().loans.title} | ${wordsNow().title}` }] }),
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
  const { back, refused } = useTakeBack();
  const today = dayFromNow();
  // The address follows the field a moment later. Written back while somebody types, it would move the cursor to the end.
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current && document.activeElement !== box.current) box.current.value = search.q;
  }, [search.q]);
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
          ref={box}
          defaultValue={search.q}
          onChange={({ target: { value: q } }) =>
            void navigate({ search: (old) => ({ ...old, q }), replace: true, resetScroll: false })
          }
        />
      </div>
      {loans
        .filter((loan) => refused[loan.id] && !loan.back)
        .map((loan) => (
          <p className="notice danger" role="alert" key={loan.id}>
            {words.loans.stillOut(loan.toolName, problem(refused[loan.id], words.errors))}
          </p>
        ))}
      {found.length > 0 ? (
        <LoanTable loans={found} today={today} back={back} />
      ) : (
        <div className="empty stack">
          <h2>{words.loans.emptyTitle}</h2>
          <p className="muted">{search.q ? words.loans.nothingMatches : words.loans.empty}</p>
        </div>
      )}
    </>
  );
}
