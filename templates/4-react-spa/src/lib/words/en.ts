// Every word of the app in English. hu.ts has the same keys, and `check` fails when one is missing.
export const en = {
  desk: "Print studio desk",
  brand: "Print studio",
  description: "The desk of a print studio that lends out its machines. You need to sign in.",
  skip: "Skip to the content",
  menu: "Main",
  signOut: "Sign out",
  login: {
    title: "Sign in",
    sample: "This copy runs on sample data. We've filled in the sign-in for you, and nothing leaves your browser.",
    email: "Email",
    password: "Password",
  },
  loans: {
    title: "Loans",
    late: (count: number) =>
      count === 0 ? "Nothing is late." : count === 1 ? "1 machine is late." : `${count} machines are late.`,
    show: "Show",
    views: { out: "Out now", late: "Late", all: "All" },
    search: "Search loans",
    placeholder: "Machine or member",
    emptyTitle: "No loans here",
    nothingMatches: "Nothing matches this search.",
    empty: "Lend a machine and it shows up here.",
    machine: "Machine",
    member: "Member",
    due: "Due",
    state: "State",
    action: "Action",
    states: { out: "Out", late: "Late", back: "Back" },
    takeBack: "Take back",
    stillOut: (tool: string, why: string) => `${tool} is still out. ${why}`,
  },
  lend: {
    open: "Lend a machine",
    machine: "Machine",
    pick: "Pick one",
    member: "Member",
    days: "Days",
    send: "Lend it",
    cancel: "Cancel",
    /** By the code that the schema in features/loans/loans.ts gives. */
    wrong: {
      tool: "Pick a machine.",
      member: "Write who takes it.",
      number: "Write a number of days.",
      whole: "Whole days only.",
      least: "At least one day.",
      most: "30 days at most.",
    },
  },
  tools: {
    title: "Machines",
    terms: (price: string, kilos: string) => `${price} a day, ${kilos} kg`,
    free: "On the shelf",
    lent: "Lent out",
  },
  missing: {
    title: "Nothing on this shelf",
    text: "The page has moved, or the address has a typo.",
    back: "Go to the loans",
  },
  failed: { title: "This page didn't load", again: "Try again" },
  loading: "Loading",
  /** By the `code` of the API's answer. The server's own sentence is never shown. */
  errors: {
    wrong_login: "That email and password don't match.",
    signed_out: "Sign in first.",
    tool_taken: "Somebody has just taken this one. Pick another machine.",
    not_found: "There's no such address.",
    unavailable: "The server is away for a moment. Try again shortly.",
    offline: "There's no connection. Check your network and try again.",
    other: "The server couldn't do that. Try again in a moment.",
    broken: "Something went wrong.",
  },
};

export type Words = typeof en;
