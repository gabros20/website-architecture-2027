import { appendFile, mkdir } from "node:fs/promises";
import { tool, z } from "#tool";

/** A tool of one agent. The name of the file is its name. "confirm" means that somebody has to say yes to each call. */
export default tool({
  about: "Writes one note into the notebook.",
  risk: "confirm",
  gives: [],
  input: z.object({ note: z.string().check(z.minLength(1), z.maxLength(2000)) }),
  run: async ({ note }) => {
    await mkdir(".data", { recursive: true });
    await appendFile(".data/notebook.txt", `${note}\n`);
    return "Written down";
  },
});
