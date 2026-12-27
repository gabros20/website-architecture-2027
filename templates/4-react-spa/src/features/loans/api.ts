import { useState } from "react";
import { mutationOptions, queryOptions, useMutation, type QueryClient } from "@tanstack/react-query";
import { http, type Http } from "../../lib/http.ts";
import { toolsQuery } from "../tools/api.ts";
import { z } from "../../lib/zod.ts";
import { dayFromNow, Loan, type NewLoan } from "./loans.ts";

export const loansQuery = queryOptions({
  queryKey: ["loans"],
  queryFn: ({ signal }) => http(z.array(Loan), "/loans", { signal }),
});

export const useLend = () =>
  useMutation({
    mutationFn: (loan: NewLoan) => http(Loan, "/loans", { method: "POST", body: loan }),
    onSuccess: (loan, _new, _result, { client }) => {
      client.setQueryData(loansQuery.queryKey, (loans) => loans && [...loans, loan]);
    },
    // After a refusal too: when somebody else was faster, the list on the screen is what was wrong.
    onSettled: (_loan, _error, _new, _result, { client }) => refresh(client, 0),
  });

/** Asks for the lists again, unless returns are on their way: their rows would come back. The last return asks. */
const refresh = async (client: QueryClient, own: 0 | 1) => {
  if (client.isMutating({ mutationKey: ["take-back"] }) > own) return;
  await Promise.all([client.invalidateQueries(loansQuery), client.invalidateQueries(toolsQuery)]);
};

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
    onSettled: (_data, _error, _id, _result, { client }) => refresh(client, 1),
  });

/** Take back, for a page. It remembers each refusal by loan: the row may be off the screen before the answer comes. */
export function useTakeBack() {
  const { mutateAsync } = useMutation(takeBack());
  const [refused, setRefused] = useState<Record<string, unknown>>({});
  function back(id: string) {
    setRefused(({ [id]: _old, ...others }) => others);
    // Each call reports its own failure. The state of useMutation only knows about the last one.
    mutateAsync(id).catch((error: unknown) => setRefused((all) => ({ ...all, [id]: error })));
  }
  return { back, refused };
}

const mark = (client: QueryClient, id: string, back: string | null) =>
  client.setQueryData(loansQuery.queryKey, (loans) =>
    loans?.map((loan) => (loan.id === id ? { ...loan, back } : loan)),
  );
