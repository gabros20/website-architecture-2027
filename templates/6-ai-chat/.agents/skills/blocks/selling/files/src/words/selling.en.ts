// Buying something, what somebody has bought, and withdrawing.
export const selling = {
  /** One for each product in features/selling/products.ts. The mails and the pages use them, not the checkout. */
  products: {
    course: { title: "The course", description: "All lessons, for good. Start whenever you like." },
  },
  buy: {
    which: "How do you want to pay?",
    gift: "It's a gift. I'll get a link to pass on.",
    code: "Discount code, taken off on the next page",
    send: "Continue to payment",
    once: "You pay once, on the page of Stripe. We never see your card.",
    monthly: "It renews by itself until you cancel. You can do that at any time under Your purchases.",
    closed: "This isn't for sale at the moment.",
  },
  bought: {
    title: "Thank you",
    notYet: "Not paid yet",
    ended: "This purchase has ended",
    mine: "It's yours, and you can start right away.",
    guest: "We've sent you a mail with a link. Open it to use what you bought.",
    gift: "We've sent you a mail with a link. Pass it on to whoever gets the gift.",
    waiting:
      "The money isn't here yet. A bank can take a few days, and a voucher waits until you've paid it. We'll write to you as soon as it's here.",
    open: "Nothing has arrived here yet. If you have just paid, load this page again in a minute.",
  },
  open: {
    title: "This is yours",
    text: "Put it into your account. The link works once.",
    send: "Put it into my account",
    done: "Done. It's in your account now.",
  },
  mine: { title: "Your purchases", none: "You haven't bought anything yet." },
  states: {
    open: "Not paid",
    left: "Not paid",
    waiting: "On its way",
    paid: "Paid",
    late: "Payment failed",
    over: "Over",
  },
  renews: "Renews on",
  ends: "Ends on",
  late: "Your last payment didn't go through. Choose another card, or this ends in a few days.",
  number: "Number:",
  manage: "Cancel, change the card, invoices",
  withdraw: {
    title: "Withdraw from the contract",
    text: "You can withdraw within 14 days, without a reason. You'll get a confirmation by mail right away.",
    number: "Number of the purchase, from our mail",
    name: "Your name",
    email: "Email for the confirmation",
    send: "Confirm withdrawal",
    back: "You have withdrawn. Your money is on its way back, and a confirmation is on its way to you.",
    read: "We've got your withdrawal, and a confirmation is on its way to you. We'll look at it and write to you.",
  },
};

export const sellingProblems = {
  bought: "You have this already. Look under Your purchases.",
  notForSale: "This isn't for sale any more.",
  badCode: "This code doesn't work for this, or not any more. Check it, or leave the field empty.",
  opened: "Somebody has used this link already, or it isn't complete.",
  notPayer:
    "The card and the invoices belong to whoever paid. Sign in with the email address from the payment, or write to us.",
  number: "The number has twelve letters and digits, like K7QX-M2PD-9FRT.",
};
