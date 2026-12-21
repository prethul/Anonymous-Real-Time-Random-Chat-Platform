import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "browser",
  expect: { timeout: 15000 },
  workers: 1,
  timeout: 90000,
  use: {
    actionTimeout: 15000,
    baseURL: "http://localhost:3000",
    channel: process.env.BROWSER_CHANNEL || "chrome",
  },
  webServer: [
    {
      command: "npm start -w server",
      url: "http://127.0.0.1:4000/health",
      timeout: 90000,
    },
    {
      command: "npm start -w web",
      url: "http://localhost:3000",
      timeout: 120000,
    },
  ],
});
