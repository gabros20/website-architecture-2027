import { mkdir } from "node:fs/promises";
import { flow, NotYet, z } from "#flow";

const Found = z.object({ answer: z.string(), sources: z.array(z.url()).check(z.minLength(1)) });

/** A flow: code decides what comes next, and agents do the parts that need thinking. Every step has a name and is written
 * down, so it goes on after a crash and sleeps while a person reads. */
export default flow({
  about:
    "Looks up several questions at the same time and makes one page of them, which a person reads before it is kept",
  team: ["researcher", "editor"],
  dollars: 3,
  input: z.object({
    subject: z.string().check(z.minLength(1), z.maxLength(200)),
    questions: z.array(z.string().check(z.minLength(1), z.maxLength(1_000))).check(z.minLength(1), z.maxLength(10)),
  }),

  async run({ input: { subject, questions }, ask, approve, once }) {
    const found = await Promise.all(
      questions.map((question, i) =>
        ask(`question ${i + 1}`, "researcher", `${question}\n\nIt is about ${subject}.`, { as: Found }),
      ),
    );
    const sources = [...new Set(found.flatMap((one) => one.sources))];
    const findings = found
      .map(
        ({ answer, sources: own }, i) =>
          `${questions[i]!}\n${answer} ${own.map((url) => `[${sources.indexOf(url) + 1}]`).join(" ")}`,
      )
      .join("\n\n");

    const page = await ask(
      "page",
      "editor",
      `Write one page about ${subject}. The list of sources is added below it, so end without one.\n\n${findings}`,
      {
        // What code can check, no model has to.
        read(said) {
          const wrong = [...said.matchAll(/\[(\d+)\]/g)]
            .map(([, n]) => Number(n))
            .filter((n) => n < 1 || n > sources.length);
          if (wrong.length) throw new NotYet(`there is no source ${wrong.join(", ")}`);
          return `${said}\n\n${sources.map((url, i) => `[${i + 1}] ${url}`).join("\n")}`;
        },
      },
    );

    if (!(await approve("keep", { page }))) return `Not kept, because the answer was no.\n\n${page}`;
    const file = await once(
      "write",
      async ({ key }) => {
        const name = `.data/briefings/${key.slice(0, 8)}.md`;
        await mkdir(".data/briefings", { recursive: true });
        await Bun.write(name, `# ${subject}\n\n${page}\n`);
        return name;
      },
      // The same file with the same words.
      { repeatable: true, gives: [] },
    );
    return `${page}\n\nKept in ${file}`;
  },
});
