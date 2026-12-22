import { book, list } from "../domain.ts";
import * as z from "zod/mini";
import { Booking, Kind } from "./mini.contract.ts";

export async function fetch(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/items" && request.method === "GET") {
    const kind = z.optional(Kind).safeParse(url.searchParams.get("kind") ?? undefined);
    return kind.success ? Response.json(list(kind.data)) : Response.json({ error: "invalid" }, { status: 400 });
  }
  if (url.pathname === "/bookings" && request.method === "POST") {
    const input = Booking.safeParse(await request.json().catch(() => null));
    if (!input.success) return Response.json({ error: "invalid" }, { status: 400 });
    const booked = book(input.data.id, input.data.day);
    return booked ? Response.json(booked) : Response.json({ error: "taken" }, { status: 409 });
  }
  return new Response("Not found", { status: 404 });
}
