import { appOf, as, flow, NotYet, StepFailed, z } from "#flow";

const Found = z.object({
  cause: z.string().check(z.minLength(1), z.maxLength(1_000)),
  repair: z.nullable(z.string()),
  next: z.prefault(z.string().check(z.maxLength(1_000)), ""),
  task: z.prefault(z.string().check(z.maxLength(2_000)), ""),
});
/** What the app does with the answer: it tells a person, and says whether there is anything left to do. */
const report = (solved: boolean, ...words: (string | false)[]) => ({ solved, words: words.filter(Boolean).join("\n") });

/**
 * An app raised an alarm. An agent finds the cause, and code does the rest: it only does what the app itself has on its
 * list of repairs, and looks afterwards whether it helped. What an agent says about its own success doesn't count.
 *
 * The app waits for this and tells a person in any case, see the recipe "ops". So nothing here has to be reliable.
 */
export default flow({
  about: "Takes an alarm of one of your apps: finds the cause, does a repair that the app allows, and says how it went",
  team: ["detective"],
  dollars: 0.3,
  input: z.object({ app: z.string(), alarm: z.string().check(z.minLength(1), z.maxLength(2_000)) }),

  async run({ input: { app: host, alarm }, ask, once, sleep }) {
    const app = appOf(host);
    const before = await once("look", ({ signal }) => app.look(signal), { repeatable: true });
    if (before.ok) return report(true, "It was over before anybody looked. Nothing was done.");

    let found;
    try {
      found = await ask(
        "cause",
        "detective",
        `The alarm of ${host}: ${alarm}\n\nWhat the app says about itself:\n${JSON.stringify(before, null, 1)}`,
        {
          async read(said, id, left) {
            const answer = await as(Found)(said, id, left);
            const known = before.repairs.map(({ name }) => name);
            if (answer.repair !== null && !known.includes(answer.repair))
              throw new NotYet(
                `"${answer.repair}" is not on the list. There is ${known.join(", ") || "none"}, or null`,
              );
            return answer;
          },
        },
      );
    } catch (error) {
      if (error instanceof StepFailed) return report(false, `The agent found no cause (${error.state}).`);
      throw error;
    }

    const { cause, repair, next, task } = found;
    const rest = [next, task && `For a developer: ${task}`];
    if (repair === null) return report(false, cause, ...rest);
    // Doing it twice does no harm: that is what makes it a repair.
    const did = await once("repair", ({ signal }) => app.repair(repair, signal), { repeatable: true });
    await sleep("until it has worked", 60);
    const { ok } = await once("look again", ({ signal }) => app.look(signal), { repeatable: true });
    return report(ok, cause, `Done: ${repair}. ${did}`, !ok && "It didn't help.", ...rest);
  },
});
