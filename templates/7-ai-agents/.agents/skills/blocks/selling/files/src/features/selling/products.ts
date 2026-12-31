/** What is for sale. A name here is the id of the product at Stripe. */
export interface Product {
  /** The lookup keys of its prices. One that comes back every month or year makes a subscription. */
  prices: readonly string[];
  /** What the buyer may use: for good, or as long as they pay. */
  gives?: readonly string[];
  /** Counted: once, or anew every month. */
  credits?: Readonly<Record<string, number>>;
  /** Of all products with the same word here somebody can have only one. */
  only?: string;
}

export const products = {
  course: { prices: ["course"], gives: ["course:first"] },
  pro: {
    prices: ["pro_monthly", "pro_yearly"],
    gives: ["plan:pro"],
    only: "plan",
  },
} as const satisfies Record<string, Product>;

export type ProductName = keyof typeof products;
export const isProduct = (name: string): name is ProductName => Object.hasOwn(products, name);
export const productOf = (name: ProductName): Product => products[name];

/** Goes with every checkout. */
export const checkout: Record<string, string> = {
  // A field for discount codes on Stripe's page. Whoever has none goes looking for one, so a link with ?code= is better:
  // allow_promotion_codes: "true",
  // Only one of the next two.
  // Stripe is the seller, and VAT and invoices are Stripe's:
  // "managed_payments[enabled]": "true",
  // You are the seller, and Stripe calculates the tax. First tell Stripe where you are registered:
  // "automatic_tax[enabled]": "true",
};

/** How long the money goes back by itself. */
export const DAYS_TO_WITHDRAW = 14;
