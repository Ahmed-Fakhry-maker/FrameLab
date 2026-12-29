// UI and UX checks of the production build in Chrome: layout at every screen size, accessibility,
// keyboard and focus, touch targets and gestures, motion, themes, and loading (tests/ui).
// Usage: npm run build, then npm run test:ui. TEST_URL=https://… checks a deployed site instead.
import { defineConfig, devices } from "@playwright/test";

const address = process.env.TEST_URL, port = 4174;

export default defineConfig({
  testDir: "tests/ui",
  outputDir: ".taste-skill/ui-results",
  // One browser at a time: the checks share a small computer with other work.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: ".taste-skill/ui-report", open: "never" }]],
  use: {
    baseURL: address ?? `http://localhost:${port}/`,
    // The installed Chrome, so nothing extra is downloaded. PW_CHANNEL=msedge uses Edge.
    channel: process.env.PW_CHANNEL ?? "chrome",
    locale: "en-GB",
    timezoneId: "Europe/London",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: address ? undefined : {
    command: `node scripts/serve.mjs dist ${port}`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "tablet", use: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel Tablet) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36" } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
