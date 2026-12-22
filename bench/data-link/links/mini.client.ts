import * as z from "zod/mini";
import type { Client } from "../domain.ts";
import { Booking, Item } from "./mini.contract.ts";

const Items = z.array(Item);

export const connect = (origin: string): Client => ({
  async list(kind) {
    const response = await fetch(`${origin}/items${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return Items.parse(await response.json());
  },
  async book(id, day) {
    const response = await fetch(`${origin}/bookings`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, day }) });
    if (response.status === 409) return "taken";
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    Booking.parse(await response.json());
    return "booked";
  },
});
