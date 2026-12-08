import { prompt } from "@grok/agent-sdk";
import { getCloudAgent } from "@grok/agent-sdk/extensions/cursor-cloud-agents";
import { defineTool } from "@grok/agent-sdk/tools";
import { z } from "zod";
import { getBuild } from "../lib/builds.js";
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
    const agent = await getCloudAgent(record.agentId);
    return {
      requestId: id,
      agentId: agent.agentId,
      agentUrl: agent.url,
      status: agent.status,
      branch: agent.branch ?? null,
      prUrl: agent.prUrl ?? null,
      error: agent.error ?? null,
      changes: agent.changes ?? null,
      result: agent.result ? agent.result.slice(-6000) : null,
      reported: record.reported,
    };
  },
});
