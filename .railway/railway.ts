import { defineRailway, github, project, service, volume } from "railway/iac";

export const partial = "leetcode-tracker";

export default defineRailway((ctx) => {
  if (!ctx.isEnvironment("production") && !ctx.isEnvironment("qa")) {
    throw new Error("Select the production or qa environment.");
  }
  const branch = ctx.isEnvironment("qa") ? "qa" : "codex-private-beta-cloud-sync";
  const tracker = service("leetcode-tracker", {
    source: github("shab95/leetcode-tracker", { branch }),
    build: { buildEnvironment: "V3", builder: "RAILPACK" },
    start: "node server.js",
    healthcheck: "/api/health",
    healthcheckTimeout: 300,
    replicas: { sfo: 1 },
    deploy: { sleepApplication: true, restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 10 },
    volumeMounts: { "/data": volume("leetcode-tracker-volume", { region: "sfo", sizeMB: ctx.isEnvironment("qa") ? 5000 : 500 }) },
  });

  return project("stunning-growth", {
    variables: { managed: false },
    resources: [tracker],
  });
});
