import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { problem } from "../../lib/problem.ts";
import { day, useWords } from "../../lib/words/index.ts";
import { takeBack } from "./api.ts";
import { stateOf, type Loan, type LoanState } from "./loans.ts";

const tone: Record<LoanState, string> = { out: "", late: "danger", back: "success" };

export function LoanTable({ loans, today }: { loans: Loan[]; today: string }) {
  const { mutateAsync } = useMutation(takeBack());
  const [refused, setRefused] = useState<{ loan: Loan; error: unknown }>();
  const words = useWords();
  // The newest name of the machine, so that the message follows the language.
  const name = (loan: Loan) => loans.find((now) => now.id === loan.id)?.toolName ?? loan.toolName;

  // Each call reports its own failure. The state of useMutation only knows about the last one.
  function back(loan: Loan) {
    setRefused(undefined);
    mutateAsync(loan.id).catch((error: unknown) => setRefused({ loan, error }));
  }

  return (
    <>
      {refused && (
        <p className="notice danger" role="alert">
          {words.loans.stillOut(name(refused.loan), problem(refused.error, words.errors))}
        </p>
      )}
      {/* Focusable, so a keyboard can scroll it on a narrow screen. */}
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
                      <button className="button" onClick={() => back(loan)}>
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
    </>
  );
}
