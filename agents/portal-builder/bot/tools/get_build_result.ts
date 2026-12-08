import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { z } from "zod";
import { getBuild } from "../lib/builds.js";
import { readBuildAgent } from "../lib/cloud.js";
import { findPullForIssue } from "../lib/github.js";
import { EVAL_AGENT_RESULT, isEval } from "../lib/fixtures.js";

export default defineTool({
  description: prompt`
    Read the Cloud Agent this agent launched for a request: its status, branch, pull request, and the final
    report it ended with (which carries a JSON block). Call it when a Cloud Agent stopped, before report_build.
  `,
  inputSchema: z.object({ requestId: z.string().regex(/^CPI-\d+$/i) }),
  effect: "read",
  async execute({ requestId }, ctx) {
    const id = requestId.toUpperCase();
    if (isEval(ctx)) {
      return { requestId: id, status: "finished", prUrl: "https://github.com/acme/portal/pull/43", result: EVAL_AGENT_RESULT };
    }
    const record = await getBuild(ctx.host.kv, id);
    if (!record?.agentUrl) return { requestId: id, status: "not_launched" };
    const pull = await findPullForIssue(record.issue).catch(() => null);
    let agent;
    try {
      agent = await readBuildAgent(record.agentId);
    } catch (error) {
      return {
        requestId: id,
        agentId: record.agentId,
        agentUrl: record.agentUrl,
        status: "unknown",
        prUrl: pull?.url ?? null,
        prMerged: pull?.merged ?? null,
        error: `Could not read the Cloud Agent: ${error instanceof Error ? error.message : String(error)}`,
        reported: record.reported,
      };
    }
    return {
      requestId: id,
      agentId: agent.agentId,
      agentUrl: agent.url,
      status: agent.status,
      branch: agent.branch,
      prUrl: agent.prUrl ?? pull?.url ?? null,
      prMerged: pull?.merged ?? null,
      error: agent.error,
      changes: agent.changes,
      result: agent.result ? agent.result.slice(-6000) : null,
      reported: record.reported,
    };
  },
});
