import { expect, test } from "bun:test";

const start = async (more: Record<string, string>) => {
  const server = Bun.spawn([process.execPath, "-e", 'import { env } from "./src/server/env.server.ts"; env()'], {
    env: {
      PATH: process.env.PATH!,
      NODE_ENV: "production",
      DATABASE_URL: "pglite:memory",
      SITE_URL: "https://ink.example",
      BETTER_AUTH_SECRET: "x".repeat(32),
      ANTHROPIC_KEY: "",
      OPENAI_KEY: "",
      OPENROUTER_KEY: "",
      MODEL_URL: "",
      MODEL_NAME: "",
      SCRIPT: "",
      ...more,
    },
    stderr: "pipe",
  });
  const said = await new Response(server.stderr).text();
  return (await server.exited) ? said : "it runs";
};

test("in production a script answers nobody, unless the settings ask for it", async () => {
  expect(await start({ ANTROPIC_KEY: "misspelled" })).toContain("No model");
  expect(await start({ ANTHROPIC_KEY: "x" })).toBe("it runs");
  expect(await start({ MODEL_URL: "http://localhost:11434/v1", MODEL_NAME: "ink" })).toBe("it runs");
  expect(await start({ SCRIPT: "on" })).toBe("it runs");
});
