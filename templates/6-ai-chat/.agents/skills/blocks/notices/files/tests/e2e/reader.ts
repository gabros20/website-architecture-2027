import type { Person } from "./person.ts";

/** Somebody with two notices, one for each size of the screen. seeds/notices.ts puts them into the database. */
export const reader = (screen: string): Person => ({
  name: "Nora Reed",
  email: `reader-${screen}@example.com`,
  password: "correct horse battery",
});
