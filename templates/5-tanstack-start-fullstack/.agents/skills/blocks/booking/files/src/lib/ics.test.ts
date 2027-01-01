import { expect, test } from "bun:test";
import { ics } from "./ics.ts";

const event = {
  uid: "1@site.example",
  version: 2,
  starts: new Date("2027-05-03T07:00:00Z"),
  ends: new Date("2027-05-03T07:30:00Z"),
  title: "Call",
  text: "Hello",
  organizer: "owner@site.example",
  attendee: "ada@example.com",
};
const lines = (file: string) => file.replaceAll("\r\n ", "").split("\r\n");

test("a file has the entry, its version and who it is for", () => {
  const file = lines(ics("REQUEST", [event], new Date("2027-01-01T00:00:00Z")));
  for (const line of [
    "METHOD:REQUEST",
    "UID:1@site.example",
    "SEQUENCE:2",
    "DTSTART:20270503T070000Z",
    "STATUS:CONFIRMED",
  ])
    expect(file).toContain(line);
  expect(file.find((line) => line.startsWith("ATTENDEE"))).toEndWith(":mailto:ada@example.com");
  expect(lines(ics("CANCEL", [{ ...event, cancelled: true }]))).toContain("STATUS:CANCELLED");
});

test("nothing that somebody typed can add a line of its own", () => {
  // Some programs end a line with \r alone.
  expect(lines(ics("REQUEST", [{ ...event, title: "x\rURL:https://evil.example" }]))).toContain(
    "SUMMARY:x\\nURL:https://evil.example",
  );
  const evil = "x\r\nATTENDEE:mailto:eve@example.com";
  const file = lines(
    ics("REQUEST", [{ ...event, title: evil, text: `a;b,c\\d\n${evil}`, attendee: `ada@example.com${evil}` }]),
  );
  expect(file.filter((line) => line.startsWith("ATTENDEE"))).toHaveLength(1);
  expect(file).toContain("DESCRIPTION:a\\;b\\,c\\\\d\\nx\\nATTENDEE:mailto:eve@example.com");
});

test("long lines are cut at 75 bytes, and letters stay whole", () => {
  const title = "Árvíztűrő tükörfúrógép 🙂 ".repeat(10).trim();
  const file = ics("PUBLISH", [{ ...event, title }]);
  for (const line of file.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  expect(lines(file)).toContain(`SUMMARY:${title}`);
});
