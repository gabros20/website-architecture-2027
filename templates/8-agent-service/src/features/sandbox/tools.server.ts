import { z } from "../../lib/zod.ts";
import { Refused } from "../../server/outside.server.ts";
import { boxOf, hasSandbox, type Box } from "../../server/sandbox.server.ts";
import { tool, type Asker, type Tool } from "../chat/tool.server.ts";
import { lookAt } from "./look.server.ts";
import { quoted, run } from "./project.server.ts";
import { MINUTES, plain, runFor, type How } from "./store.server.ts";

/** Inside the folder, and not in the history that git keeps there. */
const isInside = (path: string) =>
  !/^\/|\0|\/$/.test(path) && !path.split("/").some((part) => ["", "..", ".git"].includes(part));
const Path = z
  .string()
  .check(z.maxLength(400), z.refine(isInside, "A path inside the folder of the sandbox, such as src/a.ts"));
const text = new TextDecoder("utf-8", { fatal: true });
/** How much of a file one call shows. */
const ROOM = 18_000;

/** A piece in the words of the file. Models write plain line breaks, and Windows files have others. */
const asIn = (file: string, piece: string) =>
  file.includes("\r\n") && !piece.includes("\r") ? piece.replaceAll("\n", "\r\n") : piece;

/** Writes files, and a program that can be started stays one. */
async function write(box: Box, files: { path: string; content: string }[]) {
  const { out } = await run(
    box,
    `for file in ${files.map(({ path }) => quoted(path)).join(" ")}; do [ ! -x "$file" ] || printf '%s\\0' "$file"; done`,
    { seconds: 60, isOurs: true },
  );
  const programs = new Set(out.split("\0"));
  await box.write(files.map((file) => (programs.has(file.path) ? { ...file, mode: 0o755 } : file)));
}

/** The tools for the box that `nameOf` names. A conversation has one of its own, and so has a build. */
export const toolsFor = (nameOf: (asker: Asker) => Promise<string>, how: How = {}): Record<string, Tool> => {
  const { boxes = boxOf } = how;
  async function bytesOf(asker: Asker, path: string) {
    const bytes = await boxes(await nameOf(asker)).read(path);
    if (!bytes) throw new Refused(`There is no file ${path}`);
    return bytes;
  }
  async function read(asker: Asker, path: string) {
    const bytes = await bytesOf(asker, path);
    // The database takes no zero in a text either.
    if (!bytes.includes(0))
      try {
        return text.decode(bytes);
      } catch {}
    throw new Refused(`${path} is not a text`);
  }
  return {
    run_command: tool({
      risk: "safe_write",
      repeatable: true,
      gives: ["strangers"],
      sends: ({ network }) => network === true,
      seconds: 120,
      about: `Runs a command in bash, in a sandbox of its own: a small Linux with Bun, Node, Python and git, maybe with a browser (\`agent-browser\`), and a folder that keeps its files between commands. Use it to calculate, to work through data, and to write and try out programs. You get the exit code and what it printed, without the middle when it is long. There is no network. With \`network\` it reaches the package registries of npm and Python and nothing else, for installing packages. A command may take ${MINUTES} minutes. Never start one that waits for a key.`,
      input: z.object({
        command: z.string().check(z.minLength(1), z.maxLength(20_000)),
        network: z.optional(z.boolean()),
      }),
      run: async ({ command, network }, asker) =>
        runFor(asker, { box: await nameOf(asker), command, open: network ?? false }, plain, how),
    }),
    write_files: tool({
      risk: "safe_write",
      repeatable: true,
      seconds: 120,
      about: "Writes whole files into the folder of the sandbox. A file that is already there is replaced.",
      input: z.object({
        files: z
          .array(z.object({ path: Path, content: z.string().check(z.maxLength(200_000)) }))
          .check(z.minLength(1), z.maxLength(50)),
      }),
      run: async ({ files }, asker) => {
        await write(boxes(await nameOf(asker)), files);
        return { written: files.map((file) => file.path) };
      },
    }),
    change_file: tool({
      risk: "safe_write",
      gives: ["strangers"],
      seconds: 120,
      about:
        "Replaces one piece of a file in the sandbox, which is cheaper than writing it anew. `old` is copied from the file exactly, with enough around it to be there only once.",
      input: z.object({
        path: Path,
        old: z.string().check(z.minLength(1), z.maxLength(100_000)),
        new: z.string().check(z.maxLength(100_000)),
      }),
      run: async ({ path, old, new: next }, asker) => {
        const before = await read(asker, path);
        const piece = asIn(before, old);
        const times = before.split(piece).length - 1;
        if (times > 1) throw new Refused(`\`old\` is there ${times} times. Take more lines around it`);
        if (!times)
          throw new Refused("`old` is not in the file like this. Open it again and copy the lines as they are");
        await write(boxes(await nameOf(asker)), [{ path, content: before.replace(piece, () => asIn(before, next)) }]);
        return { changed: path };
      },
    }),
    open_file: tool({
      risk: "read",
      gives: ["strangers"],
      seconds: 120,
      about: "Reads a text file from the folder of the sandbox. `line`: where to begin in a long one, the first is 1.",
      input: z.object({ path: Path, line: z.optional(z.int().check(z.gte(1))) }),
      run: async ({ path, line = 1 }, asker) => {
        const all = await read(asker, path);
        const rest = all
          .split("\n")
          .slice(line - 1)
          .join("\n");
        if (rest.length <= ROOM) return rest;
        const shown = rest.slice(0, ROOM);
        const more = shown.split("\n").length - 1;
        // The same line again would show the same again.
        if (!more) return `${shown}\n[Line ${line} goes on. See its other parts with run_command: cut -c, or head -c.]`;
        return `${shown}\n[Cut here. Go on with line ${line + more} of ${all.split("\n").length}.]`;
      },
    }),
    look_at: tool({
      risk: "read",
      gives: ["strangers"],
      seconds: 120,
      about:
        "Shows a PNG from the folder of the sandbox, such as a chart or a screenshot, to a model that can see, and brings you its answer in words. It knows nothing but the picture and your question. So say what should be there and ask about it exactly: does any text overlap or leave its box, is the button below the form, which numbers stand in the last column. At most 2,000 dots on each side.",
      input: z.object({ path: Path, question: z.string().check(z.minLength(1), z.maxLength(2_000)) }),
      run: async ({ path, question }, asker) => lookAt(asker, await bytesOf(asker, path), question, how.eyes),
    }),
  };
};

export const boxName = (threadId: string) => `chat-${threadId}`;

/** For a conversation. Without a sandbox the assistant doesn't know that there could be one. */
export const sandboxTools = () => (hasSandbox() ? toolsFor(({ threadId }) => Promise.resolve(boxName(threadId))) : {});
