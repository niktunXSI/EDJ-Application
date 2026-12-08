import { defineAgent } from "@grok/agent-sdk";
import { CLOUD_API_HOST } from "./lib/cloud.js";
import { CPI_HOST, PORTAL_HOST } from "./lib/env.js";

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
    egressDomains: [CPI_HOST, PORTAL_HOST, "api.github.com", CLOUD_API_HOST],
    secretNames: ["CPI_API_KEY", "CPI_APP_TOKEN", "GITHUB_TOKEN", "CLOUD_AGENT_API_KEY"],
  },
});
