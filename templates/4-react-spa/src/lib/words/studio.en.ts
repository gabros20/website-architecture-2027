// The words of the print studio, the example of this template. A project made with --blank has none of them.
export const studio = {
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
};

/** By the code of the API, like `errors` in en.ts. */
export const studioErrors = {
  tool_taken: "Somebody has just taken this one. Pick another machine.",
};
