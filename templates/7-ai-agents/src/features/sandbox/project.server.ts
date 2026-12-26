import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { Refused } from "../../server/outside.server.ts";
import type { Box } from "../../server/sandbox.server.ts";

export interface Change {
  path: string;
  mode: "100644" | "100755";
  /** In base64. Nothing for a file that is gone. */
  content: string | null;
}

const [FILES, BYTES] = [300, 5 * 1024 ** 2];

/** A command of ours, for which we wait. */
export async function run(box: Box, command: string, how: Parameters<Box["start"]>[1] = { seconds: 60 }) {
  const ref = await box.start(command, how);
  for (let wait = 20; ; wait = Math.min(wait * 2, 500)) {
    const look = await box.look(ref);
    if (look.code !== undefined) return { ...look, ok: look.code === 0 };
    await sleep(wait);
  }
}
const must = async (box: Box, command: string) => {
  const { ok, out } = await run(box, command);
  if (!ok) throw new Error(`In the sandbox: ${out.slice(-2_000)}`);
  return out;
};
export const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/** The archive has everything in one folder, as GitHub packs it. Its content moves up, and a first commit says what was
 * there before. `.shots` is for pictures of its pages, which are no part of the work. */
const BEGIN = `shopt -s dotglob nullglob
set -- */ && mv "$1"* . && rmdir "$1" && git init -q &&
mkdir -p .git/info && echo /.shots >> .git/info/exclude && git add -A -f &&
git -c user.name=base -c user.email=base@localhost commit -q --no-verify --no-gpg-sign -m base && git tag base`;

export const isReady = async (box: Box) => (await run(box, "git rev-parse -q --verify base")).ok;

/** Fills an empty box with a project, and with changes on top. */
export async function fill(box: Box, tar: Uint8Array, changes: Change[]) {
  await box.unpack(tar);
  await must(box, BEGIN);
  // First what is gone, with its empty folders: a file can have taken the place of one, or the other way round.
  const gone = changes.filter((change) => change.content === null).map(({ path }) => quoted(path));
  if (gone.length)
    await must(box, `rm -f -- ${gone.join(" ")} && find . -mindepth 1 -type d -empty -not -path "./.git/*" -delete`);
  const kept = changes.filter((change) => change.content !== null);
  if (kept.length)
    await box.write(
      kept.map(({ path, mode, content }) => ({
        path,
        mode: mode === "100755" ? 0o755 : 0o644,
        content: Buffer.from(content!, "base64"),
      })),
    );
  // What .gitignore names goes along when somebody added it by hand. Then whoever reads the change has to see it.
  if (kept.length)
    await must(box, `git --literal-pathspecs add -f -- ${kept.map(({ path }) => quoted(path)).join(" ")}`);
}

/** Everything that is different from the beginning. What .gitignore names doesn't count. */
export async function changesIn(box: Box): Promise<Change[]> {
  // The warnings of git come in the same text as its answer, so they go elsewhere.
  const said = ".git/said";
  const list = "git diff --cached --raw -z --no-renames --abbrev=40 base";
  const out = await must(box, `{ git add -A && ${list}; } 2>${said} || { cat ${said}; exit 1; }`);
  const parts = out.split("\0").slice(0, -1);
  if (parts.length > FILES * 2 || (parts.length && !parts[0]!.startsWith(":")))
    throw new Refused(`More than ${FILES} files changed. What a program made belongs into .gitignore.`);
  const all = Array.from({ length: parts.length / 2 }, (_, i) => {
    const [, mode = "", , , status = ""] = parts[i * 2]!.split(" ");
    return { mode, status, path: parts[i * 2 + 1]! };
  });
  let size = 0;
  const changes: Change[] = [];
  for (const { mode, status, path } of all) {
    if (status === "D") {
      changes.push({ path, mode: "100644", content: null });
      continue;
    }
    if (mode !== "100644" && mode !== "100755")
      throw new Refused(`${path} is a link, or a folder with a git of its own. Only files can go along.`);
    const bytes = await box.read(path);
    if (!bytes) throw new Refused(`${path} can't be read`);
    size += bytes.length;
    if (size > BYTES) throw new Refused("The changes are larger than 5 MB together");
    changes.push({ path, mode, content: Buffer.from(bytes).toString("base64") });
  }
  return changes;
}

export const sumOf = (changes: Change[]) => createHash("sha256").update(JSON.stringify(changes)).digest("hex");

/** The change as text, for people and for the review. Take it from a fresh box: in the one where the work was done, git
 * may tell what the worker wants it to. How the files looked before decides what counts as text, or a new .gitattributes
 * could hide a file. */
export async function diffIn(box: Box, most = 150_000) {
  await must(
    box,
    "git add -A 2>/dev/null && git --attr-source=base diff --cached --no-ext-diff --no-textconv base > .git/diff",
  );
  // No database takes a zero in a text, and git only looks for one at the beginning of a file.
  const text = new TextDecoder().decode(await box.read(".git/diff")).replaceAll("\0", "�");
  return text.length > most ? `${text.slice(0, most)}\n[Cut here. ${text.length - most} more characters.]` : text;
}

const TESTS = [
  /(^|\/)(tests?|__tests__|spec|e2e|fixtures|snapshots|__snapshots__)\//i,
  /[._-](test|spec)\.[a-z]+$/i,
  /(^|\/)(test_[^/]+|[^/]+_test)\.[a-z]+$/i,
];
export const testsIn = (changes: Change[]) =>
  changes.filter(({ path, content }) => content !== null && TESTS.some((pattern) => pattern.test(path)));

const DECIDES = [
  ...TESTS,
  // What the next agent reads as a rule.
  /(^|\/)(AGENTS|CLAUDE|SKILL)\.md$/i,
  /(^|\/)(\.gitattributes|package\.json|bunfig\.toml|pyproject\.toml|Makefile|justfile|tsconfig[^/]*\.json|deno\.jsonc?)$/,
  /(^|\/)[^/]*(eslint|oxlint|biome|vitest|jest|playwright|vite|pytest|ruff)[^/]*\.(json|jsonc|js|cjs|mjs|ts|toml|ini|cfg)$/i,
  /(^|\/)(scripts?|bin|\.husky|\.githooks)\//,
];
/** Files that could make a check pass without the work being right. Whoever merges should look at them. */
export const flagsOf = (changes: Change[]) =>
  changes.map((change) => change.path).filter((path) => DECIDES.some((pattern) => pattern.test(path)));
