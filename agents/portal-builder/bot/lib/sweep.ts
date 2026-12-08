import type { HostKvApi } from "@grok/agent-sdk/kv";
import { getBuild, listActive, saveBuild, setActive } from "./builds.js";
import { readBuildAgent } from "./cloud.js";
import { reportBuildStatus } from "./cpi.js";
import { commentOnIssue, findPullForIssue, getPull } from "./github.js";

export type Handoff = { requestId: string; agentStatus: string };

/**
 * Reports In review, without a model turn, when an open pull request on GitHub closes the build's issue and In review
 * isn't reported yet. This covers a pull request a person opened from the Cloud Agent's branch after it reported
 * a failure. True when it reported.
 */
export async function reportOpenPull(kv: HostKvApi, requestId: string): Promise<boolean> {
  const record = await getBuild(kv, requestId);
  if (!record?.agentUrl || record.reported.includes("in_review")) return false;
  const pull = await findPullForIssue(record.issue);
  if (!pull || pull.state !== "open") return false;
  const summary = `Pull request #${pull.number} is open from the Cloud Agent's branch and waiting for a person to review and merge.`;
  await reportBuildStatus(requestId, { status: "in_review", summary, prUrl: pull.url, agentUrl: record.agentUrl });
  record.reported = [...record.reported, "in_review"];
  record.prUrl = pull.url;
  await saveBuild(kv, record);
  await setActive(kv, requestId, true);
  await commentOnIssue(record.issue, `**Pull request open** (${requestId}): ${summary}\n\nPull request: ${pull.url}`).catch(() => undefined);
  return true;
}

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
    const agent = await readBuildAgent(record.agentId);
    if (agent.status === "creating" || agent.status === "running" || agent.status === "unknown") continue;
    record.handoffAt = new Date().toISOString();
    await saveBuild(kv, record);
    handoffs.push({ requestId, agentStatus: agent.status });
  }
  return { handoffs, merged };
}
