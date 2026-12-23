// The words of the print studio, the example of this template. A project of your own has none of them.

export const studio = {
  tools: {
    nav: "Machines",
    title: "Machines you can book",
    description:
      "A small print studio lends six machines by the day. See which days are free, pick yours and book online.",
    heading: "Book a machine by the day",
    lead: "Pick a machine and your days, then collect it at the studio.",
  },
  tool: {
    title: (name: string) => `${name}, by the day`,
    description: (note: string, price: string, deposit: string) => `${note} ${price} a day, ${deposit} deposit.`,
    price: "Price",
    perDay: (price: string) => `${price} a day`,
    deposit: "Deposit",
    weight: "Weight",
    next: "The next two weeks",
    taken: "taken",
    free: "free",
    needAccount: "You'll need an account, so we know who has the machine.",
    signIn: "Sign in to reserve",
  },
  form: {
    heading: "Reserve it",
    from: "Collect on",
    days: "Days",
    done: "Reserved. You'll find it on your list.",
    send: "Reserve",
  },
  mine: {
    nav: "My reservations",
    title: "My reservations",
    heading: "My reservations",
    empty: "Nothing reserved yet",
    see: "See the machines",
    table: "Reservations",
    machine: "Machine",
    from: "Collect on",
    days: "Days",
    action: "Action",
    cancel: "Cancel",
  },
  /** Translations of the sample machines, by id. English is what the database holds. */
  machines: {} as Partial<Record<string, { name: string; note: string }>>,
};

export const studioProblems = {
  daysTaken: "One of these days is taken. Pick others.",
  tooManyBookings: "You can have 10 bookings at a time. Cancel one to make room.",
  gone: "This reservation is already gone.",
  date: "Pick the day you want to collect it.",
  past: "That day has passed. Pick today or later.",
  tooFar: "You can book at most a year ahead.",
  days: "Write a number of days.",
  wholeDays: "Only whole days, please.",
  minDays: "Book at least one day.",
  maxDays: "You can book 14 days at most.",
};
