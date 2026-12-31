import type { Db } from "../../server/db.server.ts";
import { env } from "../../server/env.server.ts";
import { allow } from "../limits/store.server.ts";
import { offersOf } from "./ask.server.ts";
import { isProduct } from "./products.ts";
import { Number12, type Offer } from "./selling.ts";
import { refresh, purchaseOf } from "./store.server.ts";

/** What a product costs. Null: there is no such product. Without a key for Stripe nothing is for sale. */
export async function readProduct(name: string) {
  if (!isProduct(name)) return null;
  const offers = env().STRIPE_KEY ? await offersOf(name) : [];
  return {
    product: name,
    offers: offers.map(({ key, amount, currency, every }): Offer => ({ key, amount, currency, every })),
  };
}

/** After the payment. The event may not be here yet, so this asks Stripe too. */
export async function readBought(db: Db, typed: string) {
  const number = Number12.safeParse(typed);
  if (!number.success) return null;
  const found = await purchaseOf(db, number.data);
  if (!found || !["open", "left", "waiting"].includes(found.state)) return found;
  if (await allow(db, `look:${number.data}`, { most: 5, seconds: 60 }))
    await refresh(db, number.data).catch((error: unknown) => console.error(error));
  return purchaseOf(db, number.data);
}
