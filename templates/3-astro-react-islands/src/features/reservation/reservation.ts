export interface Reservation {
  tool: string;
  name: string;
  email: string;
  /** YYYY-MM-DD */
  from: string;
}

/** True in a build without a backend: a demo or a preview. The form works, and says that nothing was sent. */
export const usesSampleData = import.meta.env.PUBLIC_SAMPLE_DATA === "true";

/** Sends the reservation as JSON. True when the backend took it. */
export async function send(endpoint: string, reservation: Reservation): Promise<boolean> {
  if (usesSampleData) return true;
  const answer = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(reservation),
    signal: AbortSignal.timeout(10_000),
  });
  return answer.ok;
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
