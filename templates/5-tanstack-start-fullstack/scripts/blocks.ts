// What a block is, and what happens when it goes into this project. Nothing here writes a file: `bun run add` does.
//
// .agents/skills/blocks/<name>/
//   README.md          what it is for, where it stops, how to build on it, and under "In your files" the few lines that
//                      it puts into files of yours: a code block with into="path" and after="…" or before="…"
//   files/<path>       whole files, at the path that they get here
//   files.<kind>/…     the same for one kind of project: nextjs, tanstack, or ai for those with a chat
//   sql/<name>.sql     what Drizzle can't write from the tables. It becomes a migration of its own, after theirs
//
// Lines for .json files are merged, and those for .env.example also reach env.server.ts and compose.yml.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Lists that grow with the project: every feature with such a file has a line in them. */
export const LISTS = {
  "src/server/schema.ts": "tables",
  "src/server/jobs.ts": "jobs",
  "src/server/keep.ts": "keep",
  "src/server/rounds.ts": "rounds",
  "src/server/watches.ts": "watches",
  "src/server/repairs.ts": "repairs",
  "src/server/stops.ts": "stops",
  "src/server/halts.ts": "halts",
  "src/server/leaving.ts": "leaving",
};

/** "nextjs", "tanstack" or "ai". With "!" in front it is for all others, and of several each has to be true. */
export type Kind = string;
export interface File {
  path: string;
  body: string;
  only?: Kind;
}
export interface Piece {
  into: string;
  body: string;
  after?: string;
  before?: string;
  only?: Kind;
}
export interface Block {
  name: string;
  title: string;
  readme: string;
  files: File[];
  pieces: Piece[];
  sql: { name: string; body: string }[];
  /** Changes when anything in the block does. */
  mark: string;
}

export const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 12);

export const piecesOf = (readme: string): Piece[] =>
  [...readme.matchAll(/^```\w+ ([^\n]*\binto=[^\n]*)\n([^]*?)^```$/gm)].map(([, marks, body]) => ({
    ...(Object.fromEntries(
      [...marks!.matchAll(/(\w+)=(?:"([^"]*)"|'([^']*)')/g)].map(([, name, a, b]) => [name!, a ?? b!]),
    ) as Omit<Piece, "body">),
    body: body!,
  }));

const list = (folder: string) =>
  existsSync(folder)
    ? readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((one) => one.isFile() && one.name !== ".DS_Store")
        .map((one) => join(one.parentPath, one.name).slice(folder.length + 1))
        .toSorted()
    : [];

export function readBlock(folder: string, name: string): Block {
  const at = join(folder, name);
  const all = list(at).map((path) => ({ path, body: readFileSync(join(at, path), "utf8") }));
  const readme = all.find(({ path }) => path === "README.md")?.body ?? "";
  return {
    name,
    title: /^# (.*)$/m.exec(readme)?.[1] ?? name,
    readme,
    files: all.flatMap(({ path, body }) => {
      const [, only, to] = /^files(?:\.(\w+))?\/(.*)$/.exec(path) ?? [];
      return to ? [{ path: to, body, ...(only && { only }) }] : [];
    }),
    pieces: piecesOf(readme),
    sql: all.flatMap(({ path, body }) => {
      const sql = /^sql\/(\w+)\.sql$/.exec(path)?.[1];
      return sql ? [{ name: sql, body }] : [];
    }),
    mark: hash(all.map(({ path, body }) => `${path}\n${body}`).join("\n")),
  };
}

export const readBlocks = (folder: string) =>
  new Map(
    readdirSync(folder, { withFileTypes: true })
      .filter((one) => one.isDirectory())
      .map((one) => one.name)
      .toSorted()
      .map((name) => [name, readBlock(folder, name)]),
  );

export interface Project {
  kinds: Set<Kind>;
  hungarian: boolean;
}
export const projectAt = (root: string): Project => {
  const has = (path: string) => existsSync(join(root, path));
  return {
    kinds: new Set([has("src/app") ? "nextjs" : "tanstack", ...(has("src/features/usage/limits.ts") ? ["ai"] : [])]),
    hungarian: has("src/words/hu.ts"),
  };
};

const belongs = (path: string, only: Kind | undefined, is: Project) =>
  (only?.split(" ") ?? []).every((kind) => is.kinds.has(kind.replace("!", "")) !== kind.startsWith("!")) &&
  (is.hungarian || !/[./]hu\.ts$/.test(path));

/** The block as this project gets it: its kind, and without the second language when it has none. */
export function forProject(block: Block, is: Project): Block {
  const mine = (text: string) =>
    is.hungarian ? text : text.replace(/^.*\/\/ hungarian:start\n[^]*?\/\/ hungarian:end\n|^.*\/\/ hungarian\n/gm, "");
  return {
    ...block,
    files: block.files.filter(({ path, only }) => belongs(path, only, is)).map((f) => ({ ...f, body: mine(f.body) })),
    pieces: block.pieces.filter(({ into, only }) => belongs(into, only, is)).map((p) => ({ ...p, body: mine(p.body) })),
  };
}

/** What a file with tables brings into the project: the tables, and the names under which code finds them. */
export const tablesIn = (body: string) => ({
  tables: [...body.matchAll(/pgTable\(\s*"([^"]+)"/g)].map(([, name]) => name!),
  names: [...body.matchAll(/^export (?:async )?(?:const|function\*?|type|interface|class) (\w+)/gm)].map(
    ([, name]) => name!,
  ),
});

const flat = (text: string) => text.replace(/\s+/g, "");

/** Puts a piece beside its anchor: lines beside a line, and words into the middle of one. Null: it has no place. */
export function insert(text: string, { after, before, body }: Omit<Piece, "into">) {
  const piece = body.replace(/\n$/, "");
  const anchor = (after ?? before)!;
  // One word can stand anywhere, so that has to be beside its anchor. A long line may have been wrapped by the formatter.
  const isThere = /^\s*\w+\s*$/.test(piece)
    ? flat(text).includes(flat(after ? anchor + piece : piece + anchor))
    : text.includes(piece) || (flat(piece).length > 20 && flat(text).includes(flat(piece)));
  if (isThere) return text;
  if (text.split(anchor).length !== 2) return null;
  const at = text.indexOf(anchor) + (after ? anchor.length : 0);
  const [head, tail] = [text.slice(0, at), text.slice(at)];
  // Whole lines need the end of one. An anchor that stops earlier would cut a line of yours in two.
  const isLines = /^ {2}|\n/.test(piece);
  if (isLines && !(after ? /^(\n|$)/.test(tail) : /(^|\n)$/.test(head))) return null;
  if (after) return tail.startsWith("\n") ? `${head}\n${piece}${tail}` : head + piece + tail;
  return head.endsWith("\n") || !head ? head + body + tail : head + piece + tail;
}

type Json = null | string | number | boolean | Json[] | { [key: string]: Json };
const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Adds what is missing. What the project already says stays. */
export function merge(mine: Json | undefined, more: Json): Json {
  if (mine === undefined) return more;
  if (Array.isArray(mine) && Array.isArray(more))
    return [...mine, ...more.filter((one) => !mine.some((had) => JSON.stringify(had) === JSON.stringify(one)))];
  if (!isObject(mine) || !isObject(more)) return mine;
  return { ...mine, ...Object.fromEntries(Object.entries(more).map(([key, value]) => [key, merge(mine[key], value)])) };
}

/** The files that a file asks for with a relative import. */
export const imports = (path: string, body: string) =>
  [...body.matchAll(/(?:from|import\(|import) ?"(\.[^"]+)"/g)].map(([, to]) => join(dirname(path), to!));

/** What template.json says about a block that is here. */
export interface Here {
  /** The version of the template that the block came with. */
  version: string;
  mark: string;
  /** Each whole file as it was put in. A file that says something else now was changed by you. */
  files: Record<string, string>;
}
export interface About {
  template?: string;
  version?: string;
  blocks?: Record<string, Here>;
  /** An installation that hasn't ended. */
  adding?: string[];
  [key: string]: unknown;
}
export const aboutOf = (root: string): About =>
  existsSync(join(root, "template.json"))
    ? (JSON.parse(readFileSync(join(root, "template.json"), "utf8")) as About)
    : {};

export interface Plan {
  chosen: string[];
  /** Every file that changes, as it will be. */
  files: Map<string, string>;
  sql: { name: string; body: string }[];
  /** Any of these, and nothing may be written. */
  problems: string[];
  /** Pieces whose place is gone, because you changed the file. */
  byHand: string[];
  /** Worth knowing, and no reason to stop. */
  notes: string[];
}

const tablesOf = (feature: string) => `src/features/${feature}/tables.server.ts`;
/** Drizzle takes two tables with one name for the same, and schema.ts can't export a name twice. */
function twice(features: Set<string>, files: Map<string, string>, read: (path: string) => string | null) {
  const holders = new Map<string, string>();
  const isNew = (feature: string) => Number(files.has(tablesOf(feature)));
  return [...features]
    .toSorted((a, b) => isNew(a) - isNew(b))
    .map(tablesOf)
    .flatMap((path) => {
      const { tables, names } = tablesIn(read(path) ?? "");
      const all = [
        ...tables.map((one) => [`table ${one}`, `The table "${one}" is there`] as const),
        ...names.map((one) => [one, `"${one}" is exported`] as const),
      ];
      return all.flatMap(([key, says]) => {
        if (holders.has(key)) return `${says} already, in ${holders.get(key)}. ${path} has it too.`;
        holders.set(key, path);
        return [];
      });
    });
}

/** The migrations that are here, and what is wrong with them when somebody was stopped while they were written. */
function migrationsIn(root: string) {
  const drizzle = join(root, "drizzle");
  const names = existsSync(drizzle) ? readdirSync(drizzle).filter((file) => file.endsWith(".sql")) : [];
  const journal = join(drizzle, "meta/_journal.json");
  const { entries } = (existsSync(journal) ? JSON.parse(readFileSync(journal, "utf8")) : { entries: [] }) as {
    entries: { tag: string }[];
  };
  const listed = entries.map(({ tag }) => `${tag}.sql`);
  const alone = [...listed.filter((one) => !names.includes(one)), ...names.filter((one) => !listed.includes(one))];
  return {
    texts: names.map((file) => readFileSync(join(drizzle, file), "utf8")),
    problems: alone.map(
      (one) => `drizzle/ is only half written: ${one} is in the folder or in meta/_journal.json, and not in both.`,
    ),
  };
}

/** Everything that adding these blocks would do. It reads and doesn't write. */
export function planFor(root: string, blocks: Map<string, Block>, wanted: string[], about = aboutOf(root)): Plan {
  const is = projectAt(root);
  const has = (path: string) => existsSync(join(root, path));
  const mine = new Map([...blocks].map(([name, block]) => [name, forProject(block, is)]));
  const problems: string[] = [];

  // What a block needs is what its code imports, so there is no second list that could be wrong.
  const chosen: string[] = [];
  const choose = (name: string) => {
    if (chosen.includes(name)) return;
    chosen.push(name);
    const { files, pieces } = mine.get(name)!;
    for (const { path, body } of [...files, ...pieces.map((piece) => ({ path: piece.into, body: piece.body }))])
      for (const asked of imports(path, body)) {
        if (has(asked) || files.some((file) => file.path === asked)) continue;
        const from = [...mine.values()].filter((other) => other.files.some((file) => file.path === asked));
        if (!from.length) problems.push(`Nothing has ${asked}, which "${name}" needs.`);
        else if (!from.some((other) => chosen.includes(other.name))) choose(from[0]!.name);
      }
  };
  wanted.forEach(choose);

  const files = new Map<string, string>();
  const read = (path: string) => files.get(path) ?? (has(path) ? readFileSync(join(root, path), "utf8") : null);
  const byHand: string[] = [];
  const notes: string[] = [];
  const put = (piece: Piece) => {
    const text = read(piece.into);
    const now = text === null ? null : insert(text, piece);
    if (now === null)
      byHand.push(
        `${piece.into}, ${piece.after ? "after" : "before"} \`${piece.after ?? piece.before}\`:\n${piece.body}`,
      );
    else if (now !== text) files.set(piece.into, now);
  };

  // What is in the project already belongs to its owner. It gets what is missing, and nothing of theirs is touched.
  // After a stop the files are ours, from the run before, and only its lines may be missing.
  const wasStopped = (name: string) => (about.adding ?? []).includes(name);
  const isTheirs = (name: string) => Object.hasOwn(about.blocks ?? {}, name) && !wasStopped(name);
  const parts = chosen.map((name) => mine.get(name)!);
  for (const block of parts)
    for (const { path, body } of block.files) {
      if ((isTheirs(block.name) || wasStopped(block.name)) && has(path)) continue;
      const text = read(path);
      if (text === null) files.set(path, body);
      else if (text !== body && !(path in LISTS)) problems.push(`${path} is there already and says something else.`);
    }
  for (const block of parts)
    for (const piece of block.pieces) {
      const { into, body } = piece;
      if (into.endsWith(".json")) {
        const more = JSON.parse(body, (_, value: Json) =>
          Array.isArray(value)
            ? value.filter((one) => is.hungarian || typeof one !== "string" || !one.startsWith("/hu/"))
            : value,
        ) as Json;
        const had = JSON.parse(read(into) ?? "{}") as Json;
        for (const kind of ["dependencies", "devDependencies"])
          for (const [name, version] of Object.entries((more as Record<string, Record<string, string>>)[kind] ?? {})) {
            const yours = (had as Record<string, Record<string, string>>)[kind]?.[name];
            if (yours && yours !== version)
              notes.push(`You have ${name} ${yours}, and ${block.name} was tested with ${version}.`);
          }
        const now = merge(had, more);
        if (JSON.stringify(now) !== JSON.stringify(had)) files.set(into, `${JSON.stringify(now, null, 2)}\n`);
      } else if (into === ".env.example") {
        const text = read(into) ?? "";
        const names = [...body.matchAll(/^(?:# )?([A-Z][A-Z\d_]+)=/gm)].map(([, name]) => name!);
        if (!names.every((name) => new RegExp(`^(# )?${name}=`, "m").test(text)))
          files.set(into, `${text.trimEnd()}\n${body}`);
        for (const name of names) {
          const settings = "src/server/env.server.ts";
          const type = name.endsWith("_URL") ? "z.url()" : "z.string()";
          if (!new RegExp(`^  ${name}: `, "m").test(read(settings) ?? ""))
            put({ into: settings, after: "const Env = z.object({", body: `  ${name}: z.optional(${type}),\n` });
          const compose = "deploy/compose.yml";
          if (!new RegExp(`^ {6}${name}: `, "m").test(read(compose) ?? ""))
            put({ into: compose, before: "      # Not passed on:", body: `      ${name}: \${${name}:-}\n` });
        }
      } else if (!isTheirs(block.name)) put(piece);
    }

  // The lists, from the features that are there now.
  const features = new Set([...files.keys()].flatMap((path) => /^src\/features\/([^/]+)\//.exec(path)?.[1] ?? []));
  if (has("src/features")) for (const name of readdirSync(join(root, "src/features"))) features.add(name);
  for (const [path, kind] of Object.entries(LISTS)) {
    const text = read(path);
    if (text === null) continue;
    const lines = [...features]
      .toSorted()
      .filter((name) => read(`src/features/${name}/${kind}.server.ts`) !== null)
      .map((name) => `export * from "../features/${name}/${kind}.server.ts";\n`)
      .filter((line) => !text.includes(line.trim()));
    if (lines.length) files.set(path, `${text.trimEnd()}\n${lines.join("")}`);
  }

  problems.push(...twice(features, files, read));

  // A migration is known by what is in it. One with the right name and nothing inside would leave its rule out for good.
  const migrations = migrationsIn(root);
  problems.push(...migrations.problems);
  const isThere = (sql: string) => migrations.texts.some((text) => text.includes(sql.trim()));
  const sql = parts.flatMap((part) =>
    part.sql.filter(({ name, body }) => {
      if (isThere(body)) return false;
      if (!isTheirs(part.name)) return true;
      // The old rule is in the database under the same names, so this one can't go in beside it.
      notes.push(
        `sql/${name}.sql of "${part.name}" has changed since it came. bun run blocks diff ${part.name} shows it.`,
      );
      return false;
    }),
  );
  return { chosen, files, sql, problems: [...new Set(problems)], byHand, notes };
}

export type Change = "same" | "changed" | "gone";
/** What happened to a block since it came: which of its files you changed, and whether the block itself has moved on. */
export function since(root: string, here: Here, block: Block | undefined) {
  const files = Object.entries(here.files).map(([path, mark]): [string, Change] => {
    if (!existsSync(join(root, path))) return [path, "gone"];
    return [path, hash(readFileSync(join(root, path), "utf8")) === mark ? "same" : "changed"];
  });
  return { files, isNewer: !!block && block.mark !== here.mark };
}
