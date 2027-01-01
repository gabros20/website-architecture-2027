import type { Words } from "../../words/index.ts";

/** The pages that only staff see. They stand on the account page of whoever is on the staff, and nowhere else. */
export const places = (words: Words) => [
  // A page of yours gets its line here.
  { path: "/people", name: words.staff.title },
];
