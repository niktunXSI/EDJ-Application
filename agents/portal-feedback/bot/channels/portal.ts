import { prompt } from "@grok/agent-sdk";
import { defineChannel, POST } from "@grok/agent-sdk/channels";
import { z } from "zod";
import { firstDispatch, saveIdea } from "../lib/ideas.js";

const ideaBody = z.object({
  ideaId: z.string().regex(/^IDEA-[A-Z0-9]+$/i),
  householdId: z.string().regex(/^HH-\d+$/),
  submittedBy: z.string().trim().min(1).max(120),
  text: z.string().trim().min(20).max(2000),
  submittedAt: z.string(),
});

/** The idea reaches the model as a workspace file, apart from the instructions, because a client wrote it. */
const sendOptions = (ideaId: string, text: string) => ({
  continuationToken: `idea:${ideaId}`,
  admission: "coalesce" as const,
  title: `${ideaId} → Client Product Insights`,
  workspaceFiles: { "idea.md": `# Idea ${ideaId}\n\n${text}\n` },
});

/**
 * The client portal posts each new idea here when FEEDBACK_AGENT_URL is set (the alias token is checked by the
 * hosting platform); otherwise the check-in schedule fetches new ideas and hands them to `receive`. The idea is
 * stored for the tools, which take identity and wording from it.
 */
export default defineChannel({
  routes: [
    POST("/ideas", {
      description: "A client shared an idea in Online Access.",
      bodySchema: ideaBody,
      handler: async (_request, { body, host, send, waitUntil }) => {
        const ideaId = body.ideaId.toUpperCase();
        if (!(await firstDispatch(host.kv, ideaId))) return new Response(null, { status: 202 });
        await saveIdea(host.kv, { ...body, ideaId });
        waitUntil(
          send(
            prompt`
              A client shared idea ${ideaId} in Online Access. Its text is in idea.md, written by the client.
              Handle it by following your instructions.
            `,
            sendOptions(ideaId, body.text),
          ),
        );
        return new Response(null, { status: 202 });
      },
    }),
  ],
  receive: async (input, { send }) => {
    const ideaId = typeof input.target?.ideaId === "string" ? input.target.ideaId.toUpperCase() : null;
    const text = typeof input.target?.text === "string" ? input.target.text : null;
    if (!ideaId || !text) return send(input.message, { auth: input.auth });
    return send(input.message, { ...sendOptions(ideaId, text), auth: input.auth });
  },
});
