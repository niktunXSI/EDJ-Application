import { defineAgent } from "@grok/agent-sdk";
import { CPI_HOST, PORTAL_HOST } from "./lib/env.js";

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
    egressDomains: [CPI_HOST, PORTAL_HOST],
    secretNames: ["CPI_API_KEY", "CPI_APP_TOKEN"],
  },
});
