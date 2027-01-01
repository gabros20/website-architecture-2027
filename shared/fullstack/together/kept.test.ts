// Nothing about a person stays without an end that somebody has thought about. In the project with all blocks; the
// command `bun run blocks data` shows the same list in yours.
import { expect, test } from "bun:test";
import { hears, kept } from "../scripts/kept.ts";

/** Without an account and without an end, and why. A new table needs a line in keep.server.ts, or one here. */
const STAYS: Record<string, string> = {
  access: "who may use what, by id. Without the account nobody asks for it",
  agreed: "the proof that somebody agreed, by id",
  caught_up: "up to where the events of Stripe are known",
  credits: "how many somebody had, by id. The books have to add up",
  purchases: "an invoice stays as long as the law wants it. Who it was, Stripe knows",
  taken: "where credits were taken from, goes with `spent`",
  team_projects: "belongs to the team",
  teams: "goes with its last member",
  things: "what can be booked",
  uploads: "goes with its owner, the clock deletes the file first",
  watches: "the names of the watches",
};

/** Those that only the AI templates have. */
const ONLY_AI: Record<string, string> = {
  jwks: "the keys with which connected apps are signed",
  oauth_client_assertion: "a proof that an app has used once, without a person",
  oauth_resource: "what connected apps can ask for",
  usage: "the books: what was spent, without a word of anybody and without the person once the account is gone",
  usage_holds: "money that was put aside and never claimed, for the books",
};

test("each table goes with the account, after a time, or stays for a reason", async () => {
  const stays = (await kept(process.cwd())).filter(({ goes, until }) => !goes && !until.length);
  const known = { ...STAYS, ...ONLY_AI };
  expect(stays.map(({ table }) => table).filter((table) => !Object.hasOwn(known, table))).toEqual([]);
  // A reason for a table that has an end by now, or is gone.
  const names = stays.map(({ table }) => table);
  expect(Object.keys(STAYS).filter((table) => !names.includes(table))).toEqual([]);
});

test("for each setting that opens a way out it is known who gets what", () => {
  const { who, unknown } = hears(process.cwd());
  expect(unknown).toEqual([]);
  expect(who.map(({ setting }) => setting)).toContain("STRIPE_KEY");
});

test("what holds an address of a stranger has an end", async () => {
  const all = await kept(process.cwd());
  const open = all.filter(({ goes, until, words }) => !goes && !until.length && words.includes("email"));
  expect(open.map(({ table }) => table)).toEqual([]);
});
