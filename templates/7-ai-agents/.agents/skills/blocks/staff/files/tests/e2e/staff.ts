import type { Person } from "./person.ts";

/** Somebody who runs the product. seeds/staff.ts puts them into the database. */
export const boss: Person = { name: "Grace Boss", email: "boss@example.com", password: "correct horse battery" };
