import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "portal-feedback",
  description: "Turns ideas clients share in Online Access into structured requests in Client Product Insights.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
  // Ideas are client-written. The agent reads its workspace file and calls its own server tools, nothing else.
  tools: ["read"],
  local: { sandbox: true },
  hosting: {
    egressDomains: ["client-product-insights-49a5.apps.grok.bot", "client-portal.apps.grok.bot"],
    secretNames: ["CPI_BASE_URL", "CPI_API_KEY", "CPI_APP_TOKEN", "PORTAL_BASE_URL", "PORTAL_AGENT_KEY"],
  },
});
