import { createTRPCClient, httpBatchLink, TRPCClientError } from "@trpc/client";
import type { Client } from "../domain.ts";
import type { router } from "./trpc.server.ts";

export const connect = (origin: string): Client => {
  const api = createTRPCClient<typeof router>({ links: [httpBatchLink({ url: `${origin}/trpc` })] });
  return {
    list: (kind) => api.list.query({ kind: kind as "press" | undefined }),
    async book(id, day) {
      try {
        await api.book.mutate({ id, day });
        return "booked";
      } catch (error) {
        if (error instanceof TRPCClientError && error.data?.code === "CONFLICT") return "taken";
        throw error;
      }
    },
  };
};
