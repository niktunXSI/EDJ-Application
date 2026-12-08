import cursorCloudAgents from "@grok/agent-sdk/extensions/cursor-cloud-agents";
import { portalRepoUrl } from "../../lib/env.js";

// Launches happen only through start_build, which gates on the approval and launches at most one Cloud Agent per
// approval; only sessions on the Client Product Insights channel may launch or steer.
export default cursorCloudAgents({
  cloud: { repos: () => [{ url: portalRepoUrl(), startingRef: "main" }], autoCreatePR: false },
  channels: ["cpi"],
  needsApproval: false,
});
