import { defineConfig } from "@playwright/test";

const externalUrl = process.env.SUMUTI_TEST_URL;

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: externalUrl ?? "http://localhost:3100",
    channel: process.env.PLAYWRIGHT_CHANNEL,
  },
  timeout: 75_000,
  expect: { timeout: 12_000 },
  webServer: externalUrl
    ? undefined
    : {
        command: "bun run dev",
        url: "http://localhost:3100",
        reuseExistingServer: true,
      },
});
