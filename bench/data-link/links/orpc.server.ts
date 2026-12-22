import { os } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { z } from "zod";
import { book, list } from "../domain.ts";

export const router = {
  list: os.input(z.object({ kind: z.enum(["press", "cutter"]).optional() })).handler(({ input }) => list(input.kind)),
  book: os
    .input(z.object({ id: z.string().min(1), day: z.iso.date() }))
    .errors({ TAKEN: {} })
    .handler(({ input, errors }) => {
      const booked = book(input.id, input.day);
      if (!booked) throw errors.TAKEN();
      return booked;
    }),
};

const handler = new RPCHandler(router);

export async function fetch(request: Request): Promise<Response> {
  const { matched, response } = await handler.handle(request, { prefix: "/rpc", context: {} });
  return matched ? response : new Response("Not found", { status: 404 });
}
