const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests/browser",
  timeout: 20_000,
  workers: 2,
  use: {
    timezoneId: "America/New_York",
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
});
