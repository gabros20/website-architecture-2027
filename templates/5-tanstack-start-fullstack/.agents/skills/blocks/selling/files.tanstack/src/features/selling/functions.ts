import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "../../lib/zod.ts";
import { getDb } from "../../server/db.server.ts";
import { signedIn } from "../account/functions.ts";
import { readBought, readProduct } from "./page.server.ts";
import { purchasesOf } from "./store.server.ts";

/** For everybody. */
export const productPage = createServerFn()
  .validator(z.object({ product: z.string() }))
  .handler(async ({ data }) => {
    const found = await readProduct(data.product);
    if (!found) throw notFound();
    return found;
  });

/** For whoever knows the number. */
export const boughtPage = createServerFn()
  .validator(z.object({ number: z.string() }))
  .handler(async ({ data }) => {
    const found = await readBought(await getDb(), data.number);
    if (!found) throw notFound();
    return found;
  });

export const myPurchases = createServerFn()
  .middleware([signedIn])
  .handler(async ({ context }) => purchasesOf(await getDb(), context.user.id));
