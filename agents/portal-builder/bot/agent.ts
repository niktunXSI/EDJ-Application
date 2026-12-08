import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "portal-builder",
  description:
    "Builds requests a product manager approved in Client Product Insights: hands the GitHub issue to a Cursor Cloud Agent and reports the outcome.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
  // The coding happens in the Cloud Agent. This agent needs only its own server tools.
  tools: ["read"],
  local: { sandbox: true },
  hosting: {
    egressDomains: ["client-product-insights-49a5.apps.grok.bot", "client-portal.apps.grok.bot", "api.github.com"],
    secretNames: [
      "CPI_BASE_URL",
      "CPI_API_KEY",
      "CPI_APP_TOKEN",
      "GITHUB_REPO",
      "GITHUB_TOKEN",
      "PORTAL_BASE_URL",
      "PORTAL_AGENT_KEY",
      "CPI_WEBHOOK_SECRET",
    ],
  },
});
