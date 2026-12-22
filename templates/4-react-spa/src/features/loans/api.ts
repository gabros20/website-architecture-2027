import { mutationOptions, queryOptions, useMutation, type QueryClient } from "@tanstack/react-query";
import { http, type Http } from "../../lib/http.ts";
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

/** Marks the loan as back at once, and takes only that back when the server says no. Several can run at the same time. */
export const takeBack = (call: Http = http) =>
  mutationOptions({
    mutationKey: ["take-back"],
    mutationFn: (id: string) => call(Loan, `/loans/${encodeURIComponent(id)}/return`, { method: "POST" }),
    onMutate: async (id, { client }) => {
      await client.cancelQueries(loansQuery);
      mark(client, id, dayFromNow());
    },
    onError: (_error, id, _result, { client }) => mark(client, id, null),
    // The last one asks for the new lists. An earlier one would bring back rows that are still on their way.
    onSettled: async (_data, _error, _id, _result, { client }) => {
      if (client.isMutating({ mutationKey: ["take-back"] }) > 1) return;
      await Promise.all([client.invalidateQueries(loansQuery), client.invalidateQueries(toolsQuery)]);
    },
  });

const mark = (client: QueryClient, id: string, back: string | null) =>
  client.setQueryData(loansQuery.queryKey, (loans) =>
    loans?.map((loan) => (loan.id === id ? { ...loan, back } : loan)),
  );
