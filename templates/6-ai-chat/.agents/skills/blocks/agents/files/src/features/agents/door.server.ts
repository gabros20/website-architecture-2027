import { front } from "./front.ts";

interface Settings {
  AGENT_URL?: string;
  AGENT_KEY?: string;
}

/** The people of this app, and one agent of the service. `who` reads the login. */
export function doorFor({ AGENT_URL, AGENT_KEY }: Settings, who: () => Promise<{ id: string } | null | undefined>) {
  // An app without a service still builds and runs, and its button says that the assistant is away.
  if (!AGENT_URL || !AGENT_KEY)
    return () => Response.json({ error: { code: "away", message: "There is no assistant here yet" } }, { status: 503 });
  return front({
    service: AGENT_URL,
    key: AGENT_KEY,
    agent: "guide",
    who: async () => (await who())?.id,
    // One conversation, and one person in a day.
    dollars: 0.5,
    day: 2,
  });
}
