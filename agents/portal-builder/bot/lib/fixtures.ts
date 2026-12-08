import type { ToolContext } from "@grok/agent-sdk/tools";
import type { BuildRequest } from "./cpi.js";

/** Eval sessions never call Client Product Insights, GitHub, the portal, or the Cloud Agents API. */
export const isEval = (ctx: Pick<ToolContext, "session">) => ctx.session.purpose === "eval";

export const EVAL_BUILD: BuildRequest = {
  request: {
    id: "CPI-9001",
    revision: 2,
    title: "Show remaining IRA contribution room for each household member",
    productArea: { label: "Client Portal" },
    priority: { label: "High" },
  },
  externalReference: { key: "acme/portal#42", url: "https://github.com/acme/portal/issues/42", system: "github", isSample: false },
  build: {
    status: "approved",
    summary: "Waiting for the build agent to start.",
    prUrl: null,
    agentUrl: null,
    approvedBy: "Jordan Ellis",
    approvedAt: "2026-12-07T15:00:00.000Z",
  },
  source: { system: "client_portal", ref: "IDEA-EVAL0001" },
};

export const EVAL_AGENT_RESULT = [
  "Implemented the contribution cards, the transfer warning, and 12 tests. CI is green and the security review found nothing.",
  "",
  "```json",
  JSON.stringify({
    pr_url: "https://github.com/acme/portal/pull/43",
    merged: true,
    published: "live",
    summary: "Added IRA contribution cards and an over-limit transfer warning. Verified with 44 passing tests, CI, and a browser walkthrough.",
    blocker: null,
  }),
  "```",
].join("\n");
