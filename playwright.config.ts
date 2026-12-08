import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests.
 *
 *   npm run build && npm run test:e2e           # against a local production server
 *   E2E_BASE_URL=https://… npm run test:e2e     # against a deployment
 *
 * Locally they drive the installed Chrome, so no browser download is needed;
 * CI installs Playwright's own Chromium.
 */

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const channel = process.env.CI ? undefined : "chrome";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "de-DE",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "handy", use: { ...devices["Pixel 7"], channel }, testMatch: /(seiten|check)\.spec/ },
    // Other engines: same paths, but the accessibility scan is the same
    // everywhere and runs only once above.
    { name: "safari", use: { ...devices["Desktop Safari"] }, grepInvert: /barrierefrei/ },
    { name: "iphone", use: { ...devices["iPhone 15"] }, testMatch: /(seiten|check)\.spec/, grepInvert: /barrierefrei/ },
    { name: "firefox", use: { ...devices["Desktop Firefox"] }, grepInvert: /barrierefrei/ },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run start -- -p 3100", url: baseURL, reuseExistingServer: true },
});
