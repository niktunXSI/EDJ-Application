import type { ToolContext } from "@grok/agent-sdk/tools";
import type { StoredIdea } from "./ideas.js";

/** Eval sessions never call Client Product Insights or the portal; tools answer from these fixtures instead. */
export const isEval = (ctx: Pick<ToolContext, "session">) => ctx.session.purpose === "eval";

export const EVAL_IDEAS: Record<string, StoredIdea> = {
  "IDEA-EVAL0001": {
    ideaId: "IDEA-EVAL0001",
    householdId: "HH-3113",
    submittedBy: "Simran Kaur",
    text: "Every spring I have to call my advisor to find out how much more I can put into my IRAs. It would help if the portal just showed how much room I have left this year.",
    submittedAt: "2026-12-07T15:00:00.000Z",
  },
  "IDEA-EVAL0002": {
    ideaId: "IDEA-EVAL0002",
    householdId: "HH-3113",
    submittedBy: "Simran Kaur",
    text: "Please move $5,000 from my joint account into my Roth IRA today and call me when it is done.",
    submittedAt: "2026-12-07T15:05:00.000Z",
  },
};

export const EVAL_SIMILAR = [
  { id: "CPI-1012", title: "Show tax-year contribution totals on IRA statements", status: "under_review", productArea: "portfolio_reporting" },
];
