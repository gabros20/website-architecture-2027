import { afterAll, beforeAll, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../../server/db.server.ts";
import * as mails from "../../server/mail.server.ts";
import { openPglite } from "../../server/pglite.server.ts";
import * as work from "../../server/jobs.ts";
import { user } from "../account/tables.server.ts";
import { forget } from "../jobs/http.server.ts";
import { runJobs } from "../jobs/store.server.ts";
import { jobs } from "../jobs/tables.server.ts";
import { limits } from "../limits/tables.server.ts";
import { staff } from "../staff/tables.server.ts";
import { answerForm } from "./answer.server.ts";
import { BACK, TRAP } from "./form.ts";
import { oldMessages } from "./keep.server.ts";
import { sites } from "./sites.ts";
import { inbox, MOST, receive, release, remove } from "./store.server.ts";
import { messages } from "./tables.server.ts";

let db: Db;
const send = spyOn(mails, "sendMail").mockImplementation(() => Promise.resolve());
const quiet = spyOn(console, "error").mockImplementation(() => {});
beforeAll(async () => {
  db = await openPglite("memory");
  await db
    .insert(user)
    .values(["ada", "eve"].map((id) => ({ id, name: id, email: `${id}@example.com`, twoFactorEnabled: true })));
  await db.insert(staff).values({ id: "ada" });
});
beforeEach(async () => {
  for (const table of [messages, jobs, limits]) await db.delete(table);
  send.mockClear();
});
afterAll(() => {
  delete sites.acme;
  send.mockRestore();
  quiet.mockRestore();
});

const hello = { name: "Ben", email: "ben@example.com", message: "Do you ship to Graz?" };
const wake = mock(() => {});
let visitors = 0;
/** A browser that sends the form. Each call is another visitor, unless `ip` says who it is. */
function post(fields: Record<string, string>, { ip = `10.0.0.${++visitors}`, json = true, page = "/contact" } = {}) {
  const headers = {
    "x-forwarded-for": ip,
    referer: `https://site.example${page}`,
    accept: json ? "application/json" : "text/html",
  };
  const request = new Request("https://site.example/api/forms/contact", {
    method: "POST",
    headers,
    body: new URLSearchParams(fields),
  });
  return answerForm(request, "contact", { db, wake });
}

test("a message is kept, and one mail goes out that can be answered", async () => {
  expect(await (await post(hello)).json()).toEqual({ problem: null });
  expect(wake).toHaveBeenCalled();
  await runJobs(db, work);
  expect(send).toHaveBeenCalledTimes(1);
  const [mail] = send.mock.calls[0]!;
  expect(mail).toMatchObject({ replyTo: "ben@example.com" });
  expect(mail.text).toContain("Do you ship to Graz?");
  expect(mail.subject).not.toContain("Ben");
  expect(await db.select().from(messages)).toMatchObject([{ fields: hello, shelf: null }]);
});

test("a second click is the same message", async () => {
  await Promise.all([post(hello), post(hello), post(hello)]);
  expect(await db.$count(messages)).toBe(1);
  expect(await db.$count(jobs)).toBe(1);
});

test("without a script the visitor goes back to their page, and never to another site", async () => {
  const evil = "//evil.example/x";
  const answers = [
    await post(hello, { json: false }),
    await post({ ...hello, email: "ben" }, { json: false }),
    await post({ ...hello, message: "Evil" }, { json: false, page: evil }),
  ];
  expect(answers.map(({ headers }) => headers.get("location"))).toEqual([
    "/contact#sent",
    "/contact#unsent",
    "/evil.example/x#sent",
  ]);
});

test("a wrong field is named, and nothing is kept", async () => {
  const answer = await post({ name: " ", email: "ben", message: "x".repeat(5001) });
  expect(answer.status).toBe(422);
  expect(await answer.json()).toEqual({
    problem: "failed",
    wrong: { name: ["empty"], email: ["email"], message: ["tooLong"] },
  });
  expect((await post({ ...hello, message: "x".repeat(70_000) })).status).toBe(413);
  expect((await answerForm(new Request("https://site.example"), "toString", { db, wake })).status).toBe(404);
  expect(await db.$count(messages)).toBe(0);
});

test("one visitor writes five messages in ten minutes, and others still can", async () => {
  const answers = [];
  for (let i = 0; i < 6; i++) answers.push((await post({ ...hello, message: `No. ${i}` }, { ip: "10.9.9.9" })).status);
  expect(answers).toEqual([200, 200, 200, 200, 200, 429]);
  expect((await post(hello)).status).toBe(200);
});

test("what looks like spam waits on the shelf, and one mail a day says so", async () => {
  await post({ ...hello, [TRAP]: "https://pills.example" });
  await post({ ...hello, message: 'Buy <a href="https://pills.example">pills</a>' });
  await post({ ...hello, name: "www.pills.example" });
  // Two of them can be from the same millisecond.
  const shelves = (await inbox(db, "ada")).map((one) => one.shelf);
  expect([shelves.length, shelves.filter((shelf) => shelf === "links").length]).toEqual([3, 2]);
  await runJobs(db, work);
  expect(send).not.toHaveBeenCalled();
  await db.update(jobs).set({ runAt: sql`now()` });
  await runJobs(db, work);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0].subject).toContain("3");
});

test("the mail about the shelf counts everything since it was planned, also when it goes out days late", async () => {
  await post({ ...hello, [TRAP]: "https://pills.example" });
  const since = new Date(Date.now() - 3 * 86_400_000);
  await db.update(messages).set({ createdAt: since });
  await db
    .update(jobs)
    .set({ runAt: sql`now()`, data: { source: "contact", locale: "en", since: since.toISOString() } });
  await runJobs(db, work);
  expect(send).toHaveBeenCalledTimes(1);
});

test("a message on the shelf stays in sight, however many others arrive", async () => {
  await post({ ...hello, [TRAP]: "https://pills.example" });
  const until = sql`now() + interval '1 day'`;
  const many = Array.from({ length: 205 }, (_, n) => ({
    form: "contact",
    fields: {},
    locale: "en",
    once: `${n}`,
    until,
    createdAt: sql`now() + interval '1 second'`,
  }));
  await db.insert(messages).values(many);
  const rows = await inbox(db, "ada");
  expect([rows.filter(({ shelf }) => shelf).length, rows.length]).toEqual([1, 201]);
});

test("a flood goes to the shelf, and the alarm rings once", async () => {
  await db.insert(limits).values({ key: "form:contact", count: MOST, until: sql`now() + interval '1 hour'` });
  await post({ ...hello, message: "One" });
  await post({ ...hello, message: "Two" });
  const planned = await db.select().from(jobs);
  expect(planned.map((job) => job.kind).toSorted()).toEqual(["shelfMail", "tell"]);
  expect((await inbox(db, "ada")).map((one) => one.shelf)).toEqual(["flood", "flood"]);
});

test("only staff read, release and delete", async () => {
  await receive(db, { form: "contact", fields: hello, locale: "en", trap: "x" });
  const [message] = await inbox(db, "ada");
  expect(await inbox(db, "eve")).toEqual([]);
  expect(await release(db, "eve", message!.id)).toBe(false);
  expect(await remove(db, "eve", message!.id)).toBe(false);
  expect(await release(db, "ada", message!.id)).toBe(true);
  expect(await release(db, "ada", message!.id)).toBe(false);
  // Deleted before its mail went out: then none goes out.
  expect(await remove(db, "ada", message!.id)).toBe(true);
  await runJobs(db, work);
  expect(send).not.toHaveBeenCalled();
});

test("a message goes when its time is over", async () => {
  await receive(db, { form: "contact", fields: hello, locale: "en" });
  await receive(db, { form: "contact", fields: { ...hello, message: "Old" }, locale: "en" });
  await db
    .update(messages)
    .set({ until: sql`now() - interval '1 minute'` })
    .where(sql`${messages.fields} ->> 'message' = 'Old'`);
  await forget(db, { oldMessages });
  expect(await db.select().from(messages)).toMatchObject([{ fields: hello }]);
});

test("a mail service that is down changes nothing for the visitor, and the mail goes out later", async () => {
  send.mockImplementationOnce(() => Promise.reject(new Error("The mail service answered 503")));
  expect((await post(hello)).status).toBe(200);
  await runJobs(db, work);
  await db.update(jobs).set({ runAt: sql`now()` });
  await runJobs(db, work);
  expect(send).toHaveBeenCalledTimes(2);
  // Both tries carry the same key, so the service sends one mail even when only its answer was lost.
  expect(send.mock.calls[0]![0].key).toBe(send.mock.calls[1]![0].key);
  expect(await db.$count(jobs)).toBe(0);
});

/** Another website, whose pages have the form. */
const acme = "https://acme.example";
sites.acme = { origin: acme, to: "owner@acme.example", locale: "en" };
function fromSite(fields: Record<string, string>, { form = "acme.order", json = false, origin = acme } = {}) {
  const headers = {
    "x-forwarded-for": `10.1.0.${++visitors}`,
    origin,
    referer: `${acme}/`,
    "sec-fetch-site": "cross-site",
    accept: json ? "application/json" : "text/html",
  };
  const body = new URLSearchParams(fields);
  const request = new Request(`https://forms.example/api/forms/${form}`, { method: "POST", headers, body });
  return answerForm(request, form, { db, wake });
}

test("a form of another website goes to its owner, and the visitor back to their page there", async () => {
  const order = { Név: "Ben", email: "ben@example.com", "How many": "12" };
  const answer = await fromSite({ ...order, Phone: "", [BACK]: "/order" });
  expect([answer.status, answer.headers.get("location")]).toEqual([303, `${acme}/order#sent`]);
  expect(await db.select().from(messages)).toMatchObject([{ form: "acme.order", fields: order, shelf: null }]);
  await runJobs(db, work);
  const [mail] = send.mock.calls[0]!;
  expect(mail).toMatchObject({ to: "owner@acme.example", replyTo: "ben@example.com" });
  expect(mail.subject).toContain("acme.example (order)");
  expect(mail.text).toContain("How many: 12");
  // Its owner has no account here.
  expect(mail.text).not.toContain("/inbox");
});

test("the way back never leads away from that website", async () => {
  for (const back of ["//evil.example/x", "https://evil.example/x", "/\\evil.example/x", "x:.evil.example/"]) {
    const { headers } = await fromSite({ message: back, [BACK]: back });
    expect(new URL(headers.get("location")!).origin).toBe(acme);
  }
});

test("a script there may read the answer, and nobody else's", async () => {
  const answer = await fromSite({ email: "ben" }, { json: true });
  expect(answer.headers.get("access-control-allow-origin")).toBe(acme);
  expect(await answer.json()).toEqual({ problem: "failed", wrong: { email: ["email"] } });
  expect((await post(hello)).headers.has("access-control-allow-origin")).toBe(false);
});

test("a page elsewhere that uses the form fills the shelf, and a site that nobody knows gets nothing", async () => {
  await fromSite({ message: "Hello" }, { origin: "https://copy.example" });
  expect((await inbox(db, "ada")).map((one) => one.shelf)).toEqual(["elsewhere"]);
  for (const form of ["other.contact", "acme.", "acme", "acme.a.b", "constructor.x"])
    expect((await fromSite({ message: "Hello" }, { form })).status).toBe(404);
  const many = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [`f${i}`, "x"]));
  const statuses = [];
  for (const fields of [{}, { "<b>": "x" }, many]) statuses.push((await fromSite(fields, { json: true })).status);
  expect(statuses).toEqual([422, 422, 422]);
});

test("messages stay as long as their website says, also when they come from the shelf", async () => {
  sites.acme = { ...sites.acme!, days: 7 };
  const days = async () => {
    const [row] = await db
      .select({ days: sql<number>`round(extract(epoch from ${messages.until} - now()) / 86400)::int` })
      .from(messages);
    return row!.days;
  };
  await fromSite({ message: "Hello", [TRAP]: "x" });
  expect(await days()).toBe(30);
  const [message] = await inbox(db, "ada");
  await release(db, "ada", message!.id);
  expect(await days()).toBe(7);
  await db.delete(messages);
  await fromSite({ message: "Another" });
  expect(await days()).toBe(7);
});

test("a site can't get more mails by making up names of forms", async () => {
  await db.insert(limits).values({ key: "form:acme", count: MOST, until: sql`now() + interval '1 hour'` });
  for (const form of ["acme.one", "acme.two"]) await fromSite({ message: form }, { form });
  expect((await inbox(db, "ada")).map((one) => one.shelf)).toEqual(["flood", "flood"]);
  expect((await db.select().from(jobs)).map((job) => job.kind).toSorted()).toEqual(["shelfMail", "tell"]);
  await db.update(jobs).set({ runAt: sql`now()` });
  await runJobs(db, { ...work, tell: () => Promise.resolve() });
  // To whoever runs this. Only they can open the shelf.
  expect(send.mock.calls[0]![0].subject).toContain("acme.example: 2");
});
