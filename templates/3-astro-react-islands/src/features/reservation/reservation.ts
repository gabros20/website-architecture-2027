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

/** What is wrong, as a key into the form's words (words.form.problems). */
export type Problem = "name" | "email" | "noDay" | "past";
export type Problems = Partial<Record<keyof Reservation, Problem>>;

/** What is wrong with a reservation. Empty when it can be sent. */
export function problems(r: Reservation, today: string): Problems {
  const found: Problems = {};
  if (r.name.trim().length < 2) found.name = "name";
  if (!/^\S+@\S+\.\S+$/.test(r.email)) found.email = "email";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.from)) found.from = "noDay";
  else if (r.from < today) found.from = "past";
  return found;
}
