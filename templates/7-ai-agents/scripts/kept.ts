// What this project keeps about people, and how long. Nobody writes it down: it comes from the tables and from
// server/keep.ts, so it is true after every change. Your privacy notice has to say the same.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { is } from "drizzle-orm";
import { getTableConfig, type PgColumn, PgTable } from "drizzle-orm/pg-core";

export interface Kept {
  table: string;
  /** It is deleted together with the account of its person. */
  goes: boolean;
  /** And whoever's it is, after a time: "30 days after ends". */
  until: string[];
  /** Columns that can hold words, such as a name, an address or what somebody wrote. */
  words: string[];
}

/** The login service deletes these itself, a session also with the next login of anybody. */
const BY_LOGIN = ["session", "verification", "rate_limit"];

export async function kept(root: string): Promise<Kept[]> {
  const load = (path: string) => import(join(root, path)) as Promise<Record<string, unknown>>;
  const found = Object.values(await load("src/server/schema.ts")).filter((one) => is(one, PgTable));
  const tables = [...new Set(found)].map((table) => getTableConfig(table));
  const goes = new Set(["user"]);
  // Until nothing new is found: a table can hang on one that hangs on the account.
  for (let before = 0; before !== goes.size;) {
    before = goes.size;
    for (const { name, foreignKeys } of tables)
      if (
        foreignKeys.some(
          (key) => key.onDelete === "cascade" && goes.has(getTableConfig(key.reference().foreignTable).name),
        )
      )
        goes.add(name);
  }
  const keep = existsSync(join(root, "src/server/keep.ts"))
    ? (Object.values(await load("src/server/keep.ts")) as { column: PgColumn; days: number }[])
    : [];
  return tables
    .map(({ name, columns }) => ({
      table: name,
      goes: goes.has(name),
      until: [
        ...(BY_LOGIN.includes(name) ? ["when it is over"] : []),
        ...keep
          .filter(({ column }) => getTableConfig(column.table).name === name)
          .map(({ column, days }) => (days ? `${days} days after ${column.name}` : `when ${column.name} is over`)),
      ],
      words: columns
        .filter((column) => /^(text|jsonb?)$/.test(column.getSQLType()) && !column.name.endsWith("id"))
        .map((column) => column.name),
    }))
    .toSorted((a, b) => a.table.localeCompare(b.table));
}

const MODEL = "what people write and the files it is about, see PROVIDERS.md";

/** Who outside gets something about people once a setting is there, and what. Your privacy notice has to name them. */
const HEARS: Record<string, string> = {
  DATABASE_URL: "whoever runs your database: everything that is saved",
  MAIL_KEY: "Resend: the address and the words of every mail",
  MAIL_URL: "your mail server: the address and the words of every mail",
  GOOGLE_ID: "Google: who signs in here with Google, and when",
  STRIPE_KEY: "Stripe: who buys what, with address and card. We never see the card",
  FILES_ADDRESS: "your store for files: the files and their kind, under a number",
  AGENT_URL: "your agent service: what visitors write to it, with a number for each",
  OPS_AGENT_URL: "your agent service: which jobs fail and with which error",
  ALARM_URL: "a chat of yours: what is broken and how often, without names",
  ANTHROPIC_KEY: `Anthropic: ${MODEL}`,
  OPENAI_KEY: `OpenAI: ${MODEL}`,
  OPENROUTER_KEY: `OpenRouter and the hosts behind it: ${MODEL}`,
  MODEL_URL: `your own server: ${MODEL}`,
  VOYAGE_KEY: `Voyage: the text of every file, see PROVIDERS.md`,
  ELEVENLABS_KEY: "ElevenLabs: what people dictate and what is read aloud, see PROVIDERS.md",
  VOICE_URL: "your own server: what people dictate",
  SPEECH_URL: "your own server: what is read aloud",
  SANDBOX: "whoever runs the sandbox: the files that the assistant works on there",
  GITHUB_APP: "GitHub: changes in the projects that somebody connects, and in whose name",
  OTEL_EXPORTER_OTLP_ENDPOINT: "a service for traces: times, costs and numbers, without words",
};

/** Settings that look like a way out and tell nobody anything about people, or belong to one of the above. */
const NOBODY =
  /^(SITE_URL|TRUSTED_PROXIES|CRON_SECRET|BETTER_AUTH_SECRET|OPS_KEY|STRIPE_(URL|WEBHOOK_SECRET)|GOOGLE_SECRET|(MODEL|VOICE|SPEECH|AGENT|OPS_AGENT|SANDBOX|FILES)_KEY|FILES_KEY_ID|E2B_.*|GITHUB_(APP_.*|URL))$/;

const settings = (root: string) => [
  ...new Set(
    [...readFileSync(join(root, ".env.example"), "utf8").matchAll(/^(?:# )?([A-Z][A-Z0-9_]+)=/gm)].map(
      ([, name]) => name!,
    ),
  ),
];

const isWay = (name: string) => /(_KEY|_URL|_ID|_SECRET|_ADDRESS|_ENDPOINT)$/.test(name) && !NOBODY.test(name);

/** Who gets something in this project, and the settings nobody has thought about yet. */
export function hears(root: string) {
  const all = settings(root);
  return {
    who: all.filter((name) => Object.hasOwn(HEARS, name)).map((name) => ({ setting: name, what: HEARS[name]! })),
    unknown: all.filter((name) => isWay(name) && !Object.hasOwn(HEARS, name)),
  };
}

const line = ({ table, until, words }: Kept) =>
  `  ${table.padEnd(18)} ${until.length ? `${until.join(", ")}  ` : ""}${words.length ? `(${words.join(", ")})` : ""}`.trimEnd();

export async function tellKept(root: string) {
  const all = await kept(root);
  const groups: [string, Kept[]][] = [
    ["Deleted with the account", all.filter(({ goes }) => goes)],
    ["Deleted after a time", all.filter(({ goes, until }) => !goes && until.length)],
    ["Stays until you delete it", all.filter(({ goes, until }) => !goes && !until.length)],
  ];
  for (const [title, list] of groups) if (list.length) console.info(`${title}\n${list.map(line).join("\n")}\n`);
  const { who, unknown } = hears(root);
  const told = who.map(({ setting, what }) => `  ${setting.padEnd(18)} ${what}`);
  const open = unknown.map(
    (setting) => `  ${setting.padEnd(18)} say in HEARS in scripts/kept.ts who gets what with it`,
  );
  console.info(`Goes to somebody outside, when the setting is there\n${[...told, ...open].join("\n")}\n`);
  console.info(
    `Your privacy notice has to say the same. A time comes from a line in server/keep.ts${existsSync(join(root, "src/server/keep.ts")) ? "" : ", which the block jobs brings"}.`,
  );
}
