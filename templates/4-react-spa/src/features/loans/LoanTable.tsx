import { day, useWords } from "../../lib/words/index.ts";
import { stateOf, type Loan, type LoanState } from "./loans.ts";

const tone: Record<LoanState, string> = { out: "", late: "danger", back: "success" };

export function LoanTable({ loans, today, back }: { loans: Loan[]; today: string; back: (id: string) => void }) {
  const words = useWords();
  return (
    // Focusable, so a keyboard can scroll it on a narrow screen.
    <div className="scroll" role="region" aria-label={words.loans.title} tabIndex={0}>
      <table className="table">
        <thead>
          <tr>
            <th>{words.loans.machine}</th>
            <th>{words.loans.member}</th>
            <th>{words.loans.due}</th>
            <th>{words.loans.state}</th>
            <th>
              <span className="sr">{words.loans.action}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {loans.map((loan) => {
            const state = stateOf(loan, today);
            return (
              <tr key={loan.id}>
                <td>{loan.toolName}</td>
                <td>{loan.member}</td>
                <td>
                  <time dateTime={loan.due}>{day(loan.due)}</time>
                </td>
                <td>
                  <span className={`badge ${tone[state]}`}>{words.loans.states[state]}</span>
                </td>
                <td className="num">
                  {state !== "back" && (
                    <button className="button" onClick={() => back(loan.id)}>
                      {words.loans.takeBack}
                      <span className="sr"> {loan.toolName}</span>
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
