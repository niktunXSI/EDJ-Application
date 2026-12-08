import cursorCloudAgents from "@grok/agent-sdk/extensions/cursor-cloud-agents";

function portalRepository() {
  const repo = process.env.GITHUB_REPO?.trim();
  if (!repo) throw new Error("GITHUB_REPO is not set. Add it as a secret on this deployment.");
  return [{ url: `https://github.com/${repo}`, startingRef: "main" }];
}

// Launches happen only through start_build, which gates on the approval and launches at most one Cloud Agent per
// approval; only sessions on the Client Product Insights channel may launch or steer.
export default cursorCloudAgents({
  cloud: { repos: portalRepository, autoCreatePR: false },
  channels: ["cpi"],
  needsApproval: false,
});
