import { createORPCClient, isDefinedError, safe } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import type { Client } from "../domain.ts";
import type { router } from "./orpc.server.ts";

export const connect = (origin: string): Client => {
  const api: RouterClient<typeof router> = createORPCClient(new RPCLink({ url: `${origin}/rpc` }));
  return {
    list: (kind) => api.list({ kind: kind as "press" | undefined }),
    async book(id, day) {
      const [error] = await safe(api.book({ id, day }));
      if (isDefinedError(error) && error.code === "TAKEN") return "taken";
      if (error) throw error;
      return "booked";
    },
  };
};
