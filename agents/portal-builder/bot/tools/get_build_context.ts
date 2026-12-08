import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { z } from "zod";
import { getBuild } from "../lib/builds.js";
import { getBuildRequest, issueNumber } from "../lib/cpi.js";
import { EVAL_BUILD, isEval } from "../lib/fixtures.js";
import { getIssue } from "../lib/github.js";

export default defineTool({
  description: prompt`
    Read an approved Client Product Insights request: its build status, who approved it, the GitHub issue it
    points to, and the Cloud Agent this agent already launched for the approval, if any.
  `,
  inputSchema: z.object({ requestId: z.string().regex(/^CPI-\d+$/i) }),
  effect: "read",
  async execute({ requestId }, ctx) {
    const id = requestId.toUpperCase();
    if (isEval(ctx)) {
      return {
        requestId: id,
        title: EVAL_BUILD.request.title,
        build: EVAL_BUILD.build,
        source: EVAL_BUILD.source,
        issue: { number: 42, title: EVAL_BUILD.request.title, state: "open", url: EVAL_BUILD.externalReference!.url },
        launched: null,
      };
    }
    const request = await getBuildRequest(id);
    const number = issueNumber(request);
    const issue = number ? await getIssue(number) : null;
    const record = await getBuild(ctx.host.kv, id);
    const current = record && record.approvedAt === request.build.approvedAt ? record : null;
    return {
      requestId: id,
      title: request.request.title,
      build: request.build,
      source: request.source,
      issue: issue ? { number: issue.number, title: issue.title, state: issue.state, url: issue.url } : null,
      launched: current ? { agentId: current.agentId, agentUrl: current.agentUrl, reported: current.reported } : null,
    };
  },
});
