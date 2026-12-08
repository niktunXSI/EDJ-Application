import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { z } from "zod";
import { EVAL_IDEAS, isEval } from "../lib/fixtures.js";
import { loadIdea, updatePortal } from "../lib/ideas.js";

export default defineTool({
  description: prompt`
    Close an idea that is not product feedback, such as a service request, a trade or transfer instruction, an
    account question, or a complaint about a person. The client sees your message, which should point them to a
    message to their branch. Nothing is filed in Client Product Insights.
  `,
  inputSchema: z.object({
    ideaId: z.string().regex(/^IDEA-[A-Z0-9]+$/i),
    clientMessage: z.string().trim().min(20).max(300),
  }),
  effect: "write",
  dryRunResult: ({ ideaId }) => ({ status: "dry-run", ideaId }),
  async execute({ ideaId, clientMessage }, ctx) {
    const id = ideaId.toUpperCase();
    if (isEval(ctx)) {
      if (!EVAL_IDEAS[id]) throw new Error(`Idea ${id} was not received from the portal.`);
      return { status: "eval-closed", ideaId: id };
    }
    await loadIdea(ctx.host.kv, id);
    await updatePortal(id, { status: "not_filed", message: clientMessage });
    return { status: "closed", ideaId: id };
  },
});
