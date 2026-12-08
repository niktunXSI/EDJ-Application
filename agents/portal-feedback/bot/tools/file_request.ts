import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { z } from "zod";
import { apiError, cpi } from "../lib/cpi.js";
import { EVAL_IDEAS, isEval } from "../lib/fixtures.js";
import { loadIdea, updatePortal } from "../lib/ideas.js";

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

export default defineTool({
  description: prompt`
    File a client's idea as a request in Client Product Insights and tell the client it was shared. The client's
    household, advisor, and original wording are attached automatically. Safe to call again for the same idea:
    it returns the request the first call created.
  `,
  inputSchema: z.object({
    ideaId: z.string().regex(/^IDEA-[A-Z0-9]+$/i),
    title: text(8, 140).describe("The requested change, in product terms, at most 140 characters."),
    requestType: z.enum(["enhancement", "defect", "usability", "reporting", "integration"]),
    productArea: z.enum([
      "client_portal",
      "advisor_workstation",
      "portfolio_reporting",
      "document_center",
      "account_opening",
      "transfers_payments",
      "mobile_experience",
      "notifications",
    ]),
    priority: z.enum(["low", "medium", "high"]),
    problemStatement: text(10, 2000),
    requestedOutcome: text(10, 2000),
    businessImpact: text(10, 2000),
    expectedBenefit: z.string().trim().max(2000).default(""),
    currentWorkaround: z.string().trim().max(2000).default(""),
    relatedRequestIds: z.array(z.string().regex(/^CPI-\d+$/i)).max(5).default([]),
    clientMessage: text(20, 300).describe("What the client sees: thanks, and that their advisor's team and product group have the idea. No promises."),
  }),
  effect: "idempotent",
  dryRunResult: ({ ideaId }) => ({ status: "dry-run", ideaId }),
  async execute(input, ctx) {
    const ideaId = input.ideaId.toUpperCase();
    if (isEval(ctx)) {
      if (!EVAL_IDEAS[ideaId]) throw new Error(`Idea ${ideaId} was not received from the portal.`);
      return { status: "eval-filed", ideaId, requestId: "CPI-9101" };
    }
    const idea = await loadIdea(ctx.host.kv, ideaId);
    const res = await cpi("POST", "/requests", {
      title: input.title,
      requestType: input.requestType,
      productArea: input.productArea,
      channel: "client_web",
      priority: input.priority,
      clientId: idea.householdId,
      originalFeedback: idea.text,
      problemStatement: input.problemStatement,
      requestedOutcome: input.requestedOutcome,
      currentWorkaround: input.currentWorkaround,
      businessImpact: input.businessImpact,
      expectedBenefit: input.expectedBenefit,
      tags: ["client-idea"],
      relatedRequestIds: input.relatedRequestIds,
      source: { system: "client_portal", ref: ideaId },
    });
    if (res.status !== 201 && res.status !== 200) {
      return { status: "rejected", ideaId, error: apiError(res.data) };
    }
    const created = (res.data as { data: { id: string; created: boolean; autoQueued: boolean } }).data;
    await updatePortal(ideaId, { status: "filed", message: input.clientMessage, cpiRequestId: created.id, summary: input.title });
    return { status: created.created ? "filed" : "already_filed", ideaId, requestId: created.id, autoQueued: created.autoQueued };
  },
});
