// What only the people see who run the product.
export const staffWords = {
  title: "People",
  area: "For staff",
  find: {
    label: "Name or email address",
    send: "Search",
    all: "Show everybody",
    none: "Nobody was found.",
    more: "These are the newest 50. Search for the others.",
  },
  email: "Email",
  since: "Joined",
  unconfirmed: "Not confirmed",
  suspended: "Suspended",
  isStaff: "This person is on the staff. Nobody can suspend them here.",
  reasons: {
    spam: "Spam",
    abuse: "Breaks the rules",
    money: "Trouble with a payment",
    security: "Somebody else is in the account",
    other: "Something else",
  },
  suspend: {
    title: "Suspend",
    text: "They are signed out everywhere and can't come back in, and their keys and schedules stop. What they pay for goes on, so end that at the payment service.",
    reason: "Why?",
    send: "Suspend",
  },
  restore: {
    title: "Suspended",
    text: "They can't sign in. Nothing was deleted.",
    send: "Let them in again",
  },
  history: { title: "What happened", none: "Nothing yet.", gone: "somebody whose account is gone" },
  did: { suspend: "Suspended", restore: "Let in again" },
};

export const staffProblems = {
  suspended: "This account is closed. Write to us if you think that's a mistake.",
  noReason: "Choose a reason.",
};
