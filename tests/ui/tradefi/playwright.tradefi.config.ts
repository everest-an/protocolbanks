import { defineConfig, devices } from "@playwright/test"

const port = process.env.TRADEFI_PORT || "3000"
const baseURL = process.env.PLAYWRIGHT_BASE_URL || ["http:/", `/localhost:${port}`].join("")

const parsed = new URL(baseURL)
if (!["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)) {
  throw new Error(`Refusing non-local PLAYWRIGHT_BASE_URL: ${baseURL}`)
}

export default defineConfig({
  testDir: ".",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      args: ["--single-process", "--no-sandbox", "--disable-gpu"],
    },
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
})
