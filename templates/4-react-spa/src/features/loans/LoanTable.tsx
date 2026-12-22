import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { takeBack } from "./api.ts";
import { stateOf, type Loan, type LoanState } from "./loans.ts";

const label: Record<LoanState, string> = { out: "Out", late: "Late", back: "Back" };
const tone: Record<LoanState, string> = { out: "", late: "danger", back: "success" };

export function LoanTable({ loans, today }: { loans: Loan[]; today: string }) {
  const { mutateAsync } = useMutation(takeBack());
  const [refused, setRefused] = useState("");

  // Each call reports its own failure. The state of useMutation only knows about the last one.
  function back(loan: Loan) {
    setRefused("");
    mutateAsync(loan.id).catch((error: Error) => setRefused(`${loan.toolName} is still out. ${error.message}`));
  }

  return (
    <>
      {refused && (
        <p className="notice danger" role="alert">
          {refused}
        </p>
      )}
      {/* Focusable, so a keyboard can scroll it on a narrow screen. */}
      <div className="scroll" role="region" aria-label="Loans" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th>Machine</th>
              <th>Member</th>
              <th>Due</th>
              <th>State</th>
              <th>
                <span className="sr">Action</span>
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
                    <time dateTime={loan.due}>{loan.due}</time>
                  </td>
                  <td>
                    <span className={`badge ${tone[state]}`}>{label[state]}</span>
                  </td>
                  <td className="num">
                    {state !== "back" && (
                      <button className="button" onClick={() => back(loan)}>
                        Take back<span className="sr"> {loan.toolName}</span>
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
