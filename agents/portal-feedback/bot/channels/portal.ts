import { prompt } from "@grok/agent-sdk";
import { defineChannel, POST } from "@grok/agent-sdk/channels";
import { z } from "zod";
import { saveIdea } from "../lib/ideas.js";

const ideaBody = z.object({
  ideaId: z.string().regex(/^IDEA-[A-Z0-9]+$/i),
  householdId: z.string().regex(/^HH-\d+$/),
  submittedBy: z.string().trim().min(1).max(120),
  text: z.string().trim().min(20).max(2000),
  submittedAt: z.string(),
});

/**
 * The client portal posts each new idea here (the alias token is checked by the hosting platform). The idea is
 * stored for the tools, which take identity and wording from it, and handed to the model as a workspace file.
 */
export default defineChannel({
  routes: [
    POST("/ideas", {
      description: "A client shared an idea in Online Access.",
      bodySchema: ideaBody,
      handler: async (_request, { body, host, send, waitUntil }) => {
        const ideaId = body.ideaId.toUpperCase();
        await saveIdea(host.kv, { ...body, ideaId });
        waitUntil(
          send(
            prompt`
              A client shared idea ${ideaId} in Online Access. Its text is in idea.md, written by the client.
              Handle it by following your instructions.
            `,
            {
              continuationToken: `idea:${ideaId}`,
              admission: "coalesce",
              title: `${ideaId} → Client Product Insights`,
              workspaceFiles: { "idea.md": `# Idea ${ideaId}\n\n${body.text}\n` },
            },
          ),
        );
        return new Response(null, { status: 202 });
      },
    }),
  ],
});
