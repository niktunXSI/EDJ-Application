import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { z } from "zod";
import { buildBrief } from "../lib/brief.js";
import { buildForApproval, saveBuild, setActive } from "../lib/builds.js";
import { launchBuildAgent, type BuildAgentLaunch } from "../lib/cloud.js";
import { getBuildRequest, issueNumber, reportBuildStatus } from "../lib/cpi.js";
import { isEval } from "../lib/fixtures.js";
import { commentOnIssue } from "../lib/github.js";
import { notifyPortal } from "../lib/portal.js";

export default defineTool({
  description: prompt`
    Launch the Cursor Cloud Agent that implements an approved request's GitHub issue, then mark the request as
    building in Client Product Insights, comment on the issue, and tell the client portal when the idea came
    from a client. Safe to call again: one approval launches at most one Cloud Agent, and a repeat call returns it.
  `,
  inputSchema: z.object({ requestId: z.string().regex(/^CPI-\d+$/i) }),
  effect: "idempotent",
  dryRunResult: ({ requestId }) => ({ status: "dry-run", requestId }),
  async execute({ requestId }, ctx) {
    const id = requestId.toUpperCase();
    if (isEval(ctx)) return { status: "eval-started", requestId: id, agentId: "bc-00000000-0000-4000-8000-000000000000", watching: true };

    const request = await getBuildRequest(id);
    const { status, approvedAt, approvedBy } = request.build;
    if (!approvedAt || (status !== "approved" && status !== "building")) {
      return { status: "not_approved", requestId: id, buildStatus: status };
    }
    const issue = issueNumber(request);
    const issueUrl = request.externalReference?.url;
    if (!issue || !issueUrl) return { status: "no_issue", requestId: id };

    const { record } = await buildForApproval(ctx.host.kv, id, approvedAt, issue);
    if (record.agentUrl) return { status: "already_started", requestId: id, agentId: record.agentId, agentUrl: record.agentUrl };

    let launch: BuildAgentLaunch;
    try {
      launch = await launchBuildAgent(ctx, {
        prompt: buildBrief({ requestId: id, requestTitle: request.request.title, issue, issueUrl, approvedBy: approvedBy ?? "a product manager" }),
        name: `${id} · issue #${issue}`,
        agentId: record.agentId,
      });
    } catch (error) {
      // A failed build lets the product manager approve again once the cause is fixed.
      const reason = (error instanceof Error ? error.message : String(error)).slice(0, 300);
      const reported = await reportBuildStatus(id, { status: "failed", summary: `The Cloud Agent could not start. ${reason}` })
        .then(() => true)
        .catch(() => false);
      return { status: "launch_failed", requestId: id, error: reason, reportedToCpi: reported };
    }
    record.agentId = launch.agentId;
    record.agentUrl = launch.url;
    record.reported = [...new Set([...record.reported, "building" as const])];
    await saveBuild(ctx.host.kv, record);
    await setActive(ctx.host.kv, id, true);

    await reportBuildStatus(id, { status: "building", summary: `A Cursor Cloud Agent is implementing issue #${issue}.`, agentUrl: launch.url });
    const notes: string[] = [];
    try {
      await commentOnIssue(
        issue,
        `Approved for build in Client Product Insights by ${approvedBy ?? "a product manager"} (${id}). A Cursor Cloud Agent is implementing this issue: ${launch.url}`,
      );
    } catch (error) {
      notes.push(error instanceof Error ? error.message : String(error));
    }
    const portal = await notifyPortal(request.source, { status: "in_development", message: "Your idea is being built." });
    return { status: "started", requestId: id, agentId: launch.agentId, agentUrl: launch.url, watching: launch.watching, portal, notes };
  },
});
