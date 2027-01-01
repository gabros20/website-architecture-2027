/** Stands in for Stripe in tests and in `bun run preview`: checkouts with a page to pay on, subscriptions, refunds,
 * disputes, events. The shapes are those of the API version in features/selling/stripe.server.ts. It keeps everything
 * in memory, and a test may change any of it: bank.subscriptions.get(id)!.status = "past_due". */
import { createHmac } from "node:crypto";
import { type Product, products } from "../src/features/selling/products.ts";

type Fields = Record<string, string>;
const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);
let last = 0;
const id = (kind: string) => `${kind}_${++last}${crypto.randomUUID().slice(0, 8)}`;

/** The price behind a lookup key. "…yearly" and "…monthly" come back. */
function priceOf(key: string) {
  const [product] = Object.entries<Product>(products).find(([, { prices }]) => prices.includes(key)) ?? [];
  if (!product) return undefined;
  const interval = /_(month|year)ly$/.exec(key)?.[1];
  return {
    id: `price_${key}`,
    lookup_key: key as string | null,
    product,
    currency: "eur",
    unit_amount: interval === "year" ? 9000 : 900,
    recurring: interval ? { interval, interval_count: 1 } : null,
  };
}

const newCharge = () => ({ id: id("ch"), refunded: false, disputed: false });
/** Without a number for a subscription: Stripe writes it only on the subscription itself. */
const newPayment = (number?: string) => ({
  id: id("pi"),
  status: "succeeded",
  latest_charge: newCharge() as ReturnType<typeof newCharge> | null,
  metadata: number ? { number } : {},
});
type Payment = ReturnType<typeof newPayment>;
const newSubscription = (key: string, number: string, customer: string, from = now()) => {
  const price = priceOf(key)!;
  const days = price.recurring?.interval === "year" ? 365 : 30;
  return {
    id: id("sub"),
    status: "active",
    customer,
    cancel_at: null as number | null,
    cancel_at_period_end: false,
    metadata: { number },
    items: { data: [{ current_period_start: from, current_period_end: from + days * DAY, price }] },
  };
};
type Subscription = ReturnType<typeof newSubscription>;
interface Session {
  id: string;
  url: string;
  status: string;
  payment_status: string;
  client_reference_id: string;
  customer: string | null;
  customer_details: { email: string } | null;
  subscription: string | null;
  payment_intent: string | null;
  discounts: { promotion_code: string }[];
  fields: Fields;
}
/** What a visitor can type, and how much it takes off. */
const CODES: Record<string, number> = { WELCOME: 20, FREE: 100 };
const codeOf = (session: Session) => session.discounts[0]?.promotion_code.replace("promo_", "") ?? "";

const page = (title: string, body: string) =>
  new Response(`<!doctype html><html lang="en"><title>${title}</title><h1>${title}</h1>${body}`, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
/** Three on a page, so that whoever reads only the first page is found out. */
function list<T extends { id: string }>(data: T[], { starting_after = "", limit = "10" }: Fields = {}) {
  const from = data.findIndex((one) => one.id === starting_after) + 1;
  const size = Math.min(Number(limit), 3);
  return { object: "list", data: data.slice(from, from + size), has_more: data.length > from + size };
}

export function stripeStandIn({ port = 0, site, secret }: { port?: number; site: string; secret: string }) {
  const sessions = new Map<string, Session>();
  const subscriptions = new Map<string, Subscription>();
  const payments = new Map<string, Payment>();
  const invoices: {
    id: string;
    subscription: string;
    amount_paid: number;
    payment?: string;
    /** What it was for. */
    lines: { data: { period: { start: number; end: number } }[] };
  }[] = [];
  const linesOf = ({ items }: Subscription) => {
    const [{ current_period_start: start, current_period_end: end }] = items.data as [Subscription["items"]["data"][0]];
    return { data: [{ period: { start, end } }] };
  };
  const disputes: { id: string; charge: string; status: string }[] = [];
  const events: { id: string; type: string; created: number; data: { object: unknown } }[] = [];
  const answers = new Map<string, unknown>();
  /** Codes that exist and that Stripe doesn't take from this buyer. */
  const refused = new Set<string>();
  /** Every call, like "POST refunds". */
  const calls: string[] = [];
  /** `before` runs before each answer. When it returns a number, that is the answer: hooks.before = () => 500. */
  const hooks: { before: (call: string) => unknown } = { before: () => undefined };

  /** Writes an event down, and sends it to the app. */
  async function send(type: string, object: unknown) {
    const event = { id: id("evt"), type, created: now(), data: { object } };
    events.unshift(event);
    const text = JSON.stringify(event);
    const signature = createHmac("sha256", secret).update(`${event.created}.${text}`).digest("hex");
    const headers = { "stripe-signature": `t=${event.created},v1=${signature},v0=0` };
    await fetch(`${site}/api/stripe`, { method: "POST", headers, body: text }).catch(() => null);
    return { headers, text };
  }

  /** The buyer presses "Pay". */
  async function pay(session: Session, email = "buyer@example.com") {
    const key = session.fields["line_items[0][price]"]!.replace("price_", "");
    const number = session.client_reference_id;
    const amount_paid = (priceOf(key)!.unit_amount * (100 - (CODES[codeOf(session)] ?? 0))) / 100;
    const payment = newPayment(session.fields.mode === "subscription" ? undefined : number);
    if (amount_paid) payments.set(payment.id, payment);
    session.status = "complete";
    session.payment_status = amount_paid ? "paid" : "no_payment_required";
    session.customer_details = { email: session.fields.customer_email ?? email };
    if (session.fields.mode === "subscription") {
      session.customer ??= id("cus");
      const subscription = newSubscription(key, number, session.customer);
      subscriptions.set(subscription.id, subscription);
      session.subscription = subscription.id;
      const paid = amount_paid ? { payment: payment.id } : {};
      invoices.push({
        id: id("in"),
        subscription: subscription.id,
        amount_paid,
        ...paid,
        lines: linesOf(subscription),
      });
    } else if (amount_paid) session.payment_intent = payment.id;
    await send("checkout.session.completed", session);
  }

  /** The next month begins and is paid. */
  function renew(subscription: Subscription) {
    const [period] = subscription.items.data;
    const long = period!.current_period_end - period!.current_period_start;
    period!.current_period_start += long;
    period!.current_period_end += long;
    const payment = newPayment();
    payments.set(payment.id, payment);
    const lines = linesOf(subscription);
    invoices.push({ id: id("in"), subscription: subscription.id, amount_paid: 900, payment: payment.id, lines });
  }

  /** Another plan. With another interval a new period begins at once, as at Stripe. `isPaid`: whether the card worked. */
  function change(subscription: Subscription, key: string, { isPaid = true } = {}) {
    const [item] = subscription.items.data;
    const price = priceOf(key)!;
    const isOther = item!.price.recurring?.interval !== price.recurring?.interval;
    subscription.items = isOther ? newSubscription(key, "", "").items : { data: [{ ...item!, price }] };
    subscription.status = isPaid ? "active" : "past_due";
    if (!isPaid) return;
    const payment = newPayment();
    payments.set(payment.id, payment);
    const lines = linesOf(subscription);
    invoices.push({ id: id("in"), subscription: subscription.id, amount_paid: 900, payment: payment.id, lines });
  }

  function refund(payment: Payment) {
    payment.latest_charge!.refunded = true;
    return send("charge.refunded", {
      ...payment.latest_charge,
      payment_intent: payment.id,
      metadata: payment.metadata,
    });
  }

  async function dispute(payment: Payment, status = "needs_response") {
    payment.latest_charge!.disputed = true;
    disputes.push({ id: id("dp"), charge: payment.latest_charge!.id, status });
    await send("charge.dispute.created", { id: id("du"), payment_intent: payment.id, metadata: {} });
  }

  class No extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
    ) {
      super(code);
    }
  }
  const found = <T>(one: T | undefined) => {
    if (!one) throw new No(404, "resource_missing");
    return one;
  };

  function answer(method: string, path: string, fields: Fields): unknown {
    const [kind, one, act] = path.replace(/^checkout\//, "").split("/");
    if (kind === "prices") {
      const keys = Object.entries(fields).filter(([name]) => name.startsWith("lookup_keys"));
      // In no order that somebody could rely on.
      return list(keys.flatMap(([, key]) => priceOf(key) ?? []).toReversed());
    }
    if (kind === "events") {
      const all = events.filter(({ created }) => created >= Number(fields["created[gte]"]));
      return list(all, fields);
    }
    if (kind === "promotion_codes") {
      const code = fields.code!.toUpperCase();
      return list(code in CODES ? [{ id: `promo_${code}`, code, active: true, customer: null }] : []);
    }
    if (kind === "sessions" && !one) {
      const promotion_code = fields["discounts[0][promotion_code]"];
      // Stripe takes one or the other. And some codes are only from a sum on.
      if (promotion_code && fields.allow_promotion_codes) throw new No(400, "invalid_request_error");
      if (refused.has(promotion_code ?? "")) throw new No(400, "promotion_code_amount_insufficient");
      const session: Session = {
        id: id("cs"),
        url: "",
        status: "open",
        payment_status: "unpaid",
        client_reference_id: fields.client_reference_id!,
        customer: fields.customer ?? null,
        customer_details: null,
        subscription: null,
        payment_intent: null,
        discounts: promotion_code ? [{ promotion_code }] : [],
        fields,
      };
      session.url = `${server.url.origin}/pay/${session.id}`;
      sessions.set(session.id, session);
      return session;
    }
    if (kind === "sessions") {
      const session = found(sessions.get(one!));
      if (act === "expire") {
        if (session.status !== "open") throw new No(400, "invalid_request_error");
        session.status = "expired";
      }
      return {
        ...session,
        subscription: session.subscription && subscriptions.get(session.subscription),
        payment_intent: session.payment_intent && payments.get(session.payment_intent),
      };
    }
    if (kind === "subscriptions") {
      const subscription = found(subscriptions.get(one!));
      if (method === "DELETE") {
        if (subscription.status === "canceled") throw new No(404, "resource_missing");
        subscription.status = "canceled";
      }
      return subscription;
    }
    if (kind === "disputes")
      return list(
        disputes.filter(({ charge }) => charge === fields.charge),
        fields,
      );
    if (kind === "invoices")
      return list(
        invoices.filter(({ subscription }) => subscription === fields.subscription),
        fields,
      );
    if (kind === "invoice_payments")
      return list(
        invoices
          .filter((invoice) => invoice.id === fields.invoice)
          .map(({ id: name, payment }) => ({
            id: `inpay_${name}`,
            payment: { type: "payment_intent", payment_intent: payment },
          })),
      );
    if (kind === "refunds") {
      const payment = found(payments.get(fields.payment_intent!));
      if (payment.latest_charge!.refunded) throw new No(400, "charge_already_refunded");
      void refund(payment);
      return { id: id("re"), status: "succeeded" };
    }
    if (kind === "billing_portal") return { url: `${server.url.origin}/portal?back=${fields.return_url}` };
    throw new No(404, "resource_missing");
  }

  const server = Bun.serve({
    port,
    async fetch(request) {
      const { pathname, searchParams } = new URL(request.url);
      const session = sessions.get(pathname.split("/")[2] ?? "");
      if (pathname.startsWith("/pay/") && session) {
        if (request.method === "GET")
          return page(
            "Pay",
            `<p>${codeOf(session)}</p><form method="post"><input name="email" aria-label="Email"><button>Pay</button></form>`,
          );
        const email = new URLSearchParams(await request.text()).get("email");
        await pay(session, email || undefined);
        return new Response(null, { status: 303, headers: { location: session.fields.success_url! } });
      }
      if (pathname === "/portal")
        return page("Customer portal", `<a href="${encodeURI(searchParams.get("back") ?? "")}">Back</a>`);
      const path = pathname.replace("/v1/", "");
      const sent = request.method === "POST" ? new URLSearchParams(await request.text()) : searchParams;
      const fields: Fields = Object.fromEntries(sent);
      const call = `${request.method} ${path}`;
      calls.push(call);
      const said = await hooks.before(call);
      if (typeof said === "number") return Response.json({ error: { type: "api_error" } }, { status: said });
      const key = request.headers.get("idempotency-key");
      if (key && answers.has(key)) return Response.json(answers.get(key));
      try {
        const done = answer(request.method, path, fields);
        if (key) answers.set(key, done);
        return Response.json(done);
      } catch (error) {
        if (!(error instanceof No)) throw error;
        return Response.json(
          { error: { code: error.code, message: "A sentence with a name" } },
          { status: error.status },
        );
      }
    },
  });

  return {
    url: server.url.origin,
    sessions,
    subscriptions,
    payments,
    invoices,
    disputes,
    refused,
    events,
    calls,
    hooks,
    send,
    pay,
    renew,
    change,
    refund,
    dispute,
    newSubscription,
    stop: () => server.stop(true),
  };
}
