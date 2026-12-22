import { queryOptions, useMutation } from "@tanstack/react-query";
import { http } from "../../lib/http.ts";
import { toolsQuery } from "../tools/api.ts";
import { z } from "../../lib/zod.ts";
import { dayFromNow, Loan, type NewLoan } from "./loans.ts";

export const loansQuery = queryOptions({
  queryKey: ["loans"],
  queryFn: () => http(z.array(Loan), "/loans"),
});

export const useLend = () =>
  useMutation({
    mutationFn: (loan: NewLoan) => http(Loan, "/loans", { method: "POST", body: loan }),
    onSuccess: (_loan, _new, _result, { client }) =>
      Promise.all([client.invalidateQueries(loansQuery), client.invalidateQueries(toolsQuery)]),
  });

/** Marks the loan as back at once, and puts it back when the server says no. */
export const useTakeBack = () =>
  useMutation({
    mutationFn: (id: string) => http(Loan, `/loans/${encodeURIComponent(id)}/return`, { method: "POST" }),
    onMutate: async (id, { client }) => {
      await client.cancelQueries(loansQuery);
      const before = client.getQueryData(loansQuery.queryKey);
      client.setQueryData(loansQuery.queryKey, (loans) =>
        loans?.map((loan) => (loan.id === id ? { ...loan, back: dayFromNow() } : loan)),
      );
      return { before };
    },
    onError: (_error, _id, result, { client }) => {
      if (result?.before) client.setQueryData(loansQuery.queryKey, result.before);
    },
    onSettled: (_data, _error, _id, _result, { client }) =>
      Promise.all([client.invalidateQueries(loansQuery), client.invalidateQueries(toolsQuery)]),
  });
