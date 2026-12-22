// Every word of the site in English. hu.ts has the same keys, and `bun run check` fails when one is missing.
// The page that explains the template keeps its own words in features/demo/words.ts.

export const en = {
  locale: "en-GB",
  decimal: ".",
  /** The name of this language, as the switch on the other one shows it. */
  language: "English",
  brand: "Print studio",
  skip: "Skip to the content",
  nav: { label: "Main", plan: "Planner", lending: "How it works" },
  theme: "Theme",
  footer: "The print studio is only sample content. Swap in your own words, data and tokens.",
  perDay: "{price} a day",
  add: "Add",
  plan: {
    locale: "en-GB",
    title: "Your plan",
    days: "Days",
    less: "One day less",
    more: "One day more",
    oneDay: "day",
    manyDays: "days",
    machines: "Machines",
    weight: "Weight",
    cost: "Cost",
    clear: "Clear the plan",
  },
  form: {
    title: "Reserve it",
    name: "Name",
    email: "Email",
    from: "Collect on",
    submit: "Reserve",
    sending: "Sending",
    failed: "That didn’t go through. Nothing is reserved yet, so go ahead and try again.",
    sent: "Reserved. We’ve emailed you the pick-up time.",
    sample: "This is a sample, so nothing was sent. On a live site the studio would have your reservation by now.",
    problems: {
      name: "Tell us your name, so we know who to hand it to.",
      email: "That address looks incomplete. For example: ada@example.com",
      noDay: "Pick the day you want to collect it.",
      past: "That day has already passed. Pick today or later.",
    },
  },
  planPage: {
    title: "Plan a loan | Print studio",
    description:
      "Pick the machines you need, set the days, and see what the loan costs and how much you’ll have to carry.",
    heading: "What do you want to print?",
    lead: "Pick your machines and how many days you need. You’ll see the cost and the weight before you come over.",
    list: "The machines and your plan",
  },
  lending: {
    title: "How lending works | Print studio",
    description:
      "Reserve a machine, collect it from ten in the morning, and bring it back by six on your last day. You get the deposit back then.",
    heading: "How lending works",
    lead: "Every machine can go home with you, and you pay by the day. Reserve it on its own page and tell us when you’ll come.",
    collect: "Collect it",
    collectText:
      "Come by from ten in the morning. We’ll show you how the machine runs, which takes about a quarter of an hour. Then you pay for the days and the deposit, and we help you load it into the car.",
    back: "Bring it back",
    backText:
      "Bring it back by six on your last day. We look it over together and you get the deposit back on the spot. If something broke while you were using it the way we showed you, that’s on us.",
    longer: "Need it longer?",
    longerText:
      "Write to us before your last day. As long as nobody else has reserved the machine, you can keep it and just pay for the extra days.",
    action: "Plan a loan",
  },
  tool: {
    title: "Borrow: {name} | Print studio",
    description: "{note} {price} a day, {deposit} deposit.",
    price: "Price",
    deposit: "Deposit",
    weight: "Weight",
  },
  notFound: {
    title: "Page not found | Print studio",
    description: "This address doesn’t lead anywhere. Go back to the planner to find a machine.",
    heading: "Nothing printed here",
    text: "The page has moved, or there’s a typo in the address.",
    action: "Go to the planner",
  },
};

export type Words = typeof en;
