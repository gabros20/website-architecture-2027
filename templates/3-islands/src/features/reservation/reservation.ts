export interface Reservation {
  tool: string;
  name: string;
  email: string;
  /** YYYY-MM-DD */
  from: string;
}

export type Problems = Partial<Record<keyof Reservation, string>>;

/** What is wrong with a reservation, in words a visitor can act on. Empty when it can be sent. */
export function problems(r: Reservation, today: string): Problems {
  const found: Problems = {};
  if (r.name.trim().length < 2) found.name = "Write your name, so we know who to hand it to.";
  if (!/^\S+@\S+\.\S+$/.test(r.email)) found.email = "This address looks incomplete. Example: ada@example.com";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.from)) found.from = "Pick the day you want to collect it.";
  else if (r.from < today) found.from = "That day has passed. Pick today or later.";
  return found;
}
