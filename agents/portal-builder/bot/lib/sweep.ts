import { getCloudAgent } from "@grok/agent-sdk/extensions/cursor-cloud-agents";
import type { HostKvApi } from "@grok/agent-sdk/kv";
import { getBuild, listActive, saveBuild, setActive } from "./builds.js";
import { reportBuildStatus } from "./cpi.js";
import { commentOnIssue, getPull } from "./github.js";

export type Handoff = { requestId: string; agentStatus: string };

/**
 * Backstop for the stop wake: finds Cloud Agents that stopped without a reported outcome (handed to the model,
 * once each) and reports merges a person made on pull requests the Cloud Agent left open (no model turn).
 */
export async function sweepBuilds(kv: HostKvApi): Promise<{ handoffs: Handoff[]; merged: string[] }> {
  const handoffs: Handoff[] = [];
  const merged: string[] = [];
  for (const requestId of await listActive(kv)) {
    const record = await getBuild(kv, requestId);
    if (!record?.agentUrl) {
      await setActive(kv, requestId, false);
      continue;
    }

    if (record.reported.includes("in_review") && !record.reported.includes("merged") && record.prUrl) {
      const pr = await getPull(record.prUrl);
      if (pr?.merged) {
        const summary = `Pull request #${pr.number} was merged by a person. Republishing the portal is the remaining step.`;
        await reportBuildStatus(requestId, { status: "merged", summary, prUrl: pr.url, agentUrl: record.agentUrl });
        await commentOnIssue(record.issue, `**Merged** (${requestId}): ${summary}`).catch(() => undefined);
        record.reported = [...record.reported, "merged"];
        await saveBuild(kv, record);
        await setActive(kv, requestId, false);
        merged.push(requestId);
      }
      continue;
    }

    const outcomeReported = record.reported.some((status) => status !== "building");
    if (outcomeReported || record.handoffAt) continue;
    const agent = await getCloudAgent(record.agentId);
    if (agent.status === "creating" || agent.status === "running" || agent.status === "unknown") continue;
    record.handoffAt = new Date().toISOString();
    await saveBuild(kv, record);
    handoffs.push({ requestId, agentStatus: agent.status });
  }
  return { handoffs, merged };
}
