// What somebody may use. The names are words of your product: a right is "course:first", something counted is "picture".
const names: Record<string, string> = {
  "course:first": "The course",
  "plan:pro": "Pro",
  picture: "pictures",
  answers: "credits for answers",
};
/** What stands before the colon of a source. */
const from: Record<string, string> = {
  stripe: "Bought",
  bought: "Bought",
  trial: "A trial",
  gift: "A gift",
  staff: "From us",
};
const why: Record<string, string> = { refunded: "Paid back", cancelled: "Cancelled", unpaid: "Not paid" };

export const accessWords = {
  title: "What you can use",
  none: "Nothing yet.",
  left: "left",
  forGood: "For good",
  until: "Until",
  starts: "From",
  over: "What is over",
  spent: "What you used",
  names,
  from,
  why,
};
