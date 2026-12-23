import { existsSync } from "node:fs";
import { chromium, defineConfig, devices } from "@playwright/test";
import pkg from "./package.json" with { type: "json" };

const port = Number(process.env.PORT ?? pkg.config.port);
// Chromium on a phone and a desktop runs every time. BROWSERS=all adds Safari and Firefox: before a release.
const all = process.env.BROWSERS === "all";
// Playwright's own Chromium is a large download. Without it, the tests use the Google Chrome on this computer.
const channel = existsSync(chromium.executablePath()) ? undefined : "chrome";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "line",
  // No retries: a test that needs a second try has found a bug, in the site or in itself.
  timeout: 15_000,
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure", reducedMotion: "reduce" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "phone", use: { ...devices["Pixel 7"], channel } },
    ...(all
      ? [
          { name: "safari", use: { ...devices["iPhone 15"] } },
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
        ]
      : []),
  ],
  webServer: { command: "bun run preview", port, reuseExistingServer: false, stdout: "ignore", stderr: "pipe" },
});
