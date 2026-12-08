import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { z } from "zod";
import { FINAL, getBuild, saveBuild, setActive } from "../lib/builds.js";
import { getBuildRequest, reportBuildStatus } from "../lib/cpi.js";
import { isEval } from "../lib/fixtures.js";
import { commentOnIssue } from "../lib/github.js";
import { notifyPortal } from "../lib/portal.js";

const LABEL = {
  in_review: "Pull request open",
  merged: "Merged",
  released: "Released",
  failed: "Build failed",
} as const;

export default defineTool({
  description: prompt`
    Report a build's outcome to Client Product Insights, comment on the GitHub issue, and tell the client portal
    when a client's idea is released. Statuses: in_review (pull request open, waiting for a person to merge),
    merged (merged, release still pending), released (merged and republished live), failed (no usable result).
  `,
  inputSchema: z.object({
    requestId: z.string().regex(/^CPI-\d+$/i),
    status: z.enum(["in_review", "merged", "released", "failed"]),
    summary: z.string().trim().min(10).max(600).describe("Two sentences for product managers: what changed and how it was verified, or what blocked it."),
    prUrl: z.string().url().startsWith("https://github.com/").optional(),
  }),
  effect: "write",
  dryRunResult: ({ requestId, status }) => ({ status: "dry-run", requestId, reported: status }),
  async execute({ requestId, status, summary, prUrl }, ctx) {
    const id = requestId.toUpperCase();
    if (isEval(ctx)) return { status: "eval-reported", requestId: id, reported: status };

    const record = await getBuild(ctx.host.kv, id);
    if (!record?.agentUrl) return { status: "not_launched", requestId: id };
    if (record.reported.includes(status)) return { status: "already_reported", requestId: id, reported: status };

    await reportBuildStatus(id, { status, summary, prUrl, agentUrl: record.agentUrl });
    record.reported = [...record.reported, status];
    record.prUrl = prUrl ?? record.prUrl;
    await saveBuild(ctx.host.kv, record);
    if (FINAL.includes(status)) await setActive(ctx.host.kv, id, false);

    const notes: string[] = [];
    try {
      await commentOnIssue(record.issue, `**${LABEL[status]}** (${id}): ${summary}${prUrl ? `\n\nPull request: ${prUrl}` : ""}`);
    } catch (error) {
      notes.push(error instanceof Error ? error.message : String(error));
    }
    let portal: { notified: boolean; reason: string } = { notified: false, reason: "not released" };
    if (status === "released") {
      const request = await getBuildRequest(id);
      portal = await notifyPortal(request.source, { status: "delivered", message: "Your idea is live in Online Access.", prUrl: prUrl ?? record.prUrl ?? undefined });
    }
    return { status: "reported", requestId: id, reported: status, portal, notes };
  },
});
