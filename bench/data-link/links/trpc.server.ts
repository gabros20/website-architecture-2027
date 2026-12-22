import { initTRPC, TRPCError } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { z } from "zod";
import { book, list } from "../domain.ts";

const t = initTRPC.create();

export const router = t.router({
  list: t.procedure.input(z.object({ kind: z.enum(["press", "cutter"]).optional() })).query(({ input }) => list(input.kind)),
  book: t.procedure.input(z.object({ id: z.string().min(1), day: z.iso.date() })).mutation(({ input }) => {
    const booked = book(input.id, input.day);
    if (!booked) throw new TRPCError({ code: "CONFLICT" });
    return booked;
  }),
});

export const fetch = (req: Request): Promise<Response> => fetchRequestHandler({ endpoint: "/trpc", req, router, createContext: () => ({}) });
