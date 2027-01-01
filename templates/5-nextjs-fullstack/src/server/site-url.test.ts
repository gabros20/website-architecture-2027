import { afterEach, expect, test } from "bun:test";
import { SiteUrl } from "./site-url.ts";

const { NODE_ENV } = process.env;
const set = (value?: string) => Object.assign(process.env, { NODE_ENV: value });
afterEach(() => set(NODE_ENV));

const takes = (url: string) => SiteUrl.safeParse(url).success;

test("in production only this computer does without https", () => {
  set("production");
  for (const url of [
    "https://site.example",
    "http://localhost:3000",
    "http://a.localhost",
    "http://127.0.0.1:80",
    "http://[::1]:3000",
  ])
    expect([url, takes(url)]).toEqual([url, true]);
  for (const url of [
    "http://site.example",
    "http://localhost.site.example",
    "http://127.site.example",
    "http://10.0.0.5",
    "ftp://localhost",
    "site.example",
    "",
  ])
    expect([url, takes(url)]).toEqual([url, false]);
});

test("while developing a phone in the same network may look at it", () => {
  set("development");
  expect(takes("http://192.168.1.20:4405")).toBe(true);
  expect(SiteUrl.parse("https://site.example/")).toBe("https://site.example");
});
