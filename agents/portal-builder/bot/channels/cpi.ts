import { prompt } from "@grok/agent-sdk";
import { defineChannel, POST } from "@grok/agent-sdk/channels";
import { z } from "zod";
import { setting } from "../lib/env.js";
import { verifyCpiSignature } from "../lib/signature.js";

const approvedEvent = z.object({
  type: z.literal("feedback.request.build_approved"),
  data: z.object({
    requestId: z.string().regex(/^CPI-\d+$/i),
    issue: z.object({ number: z.number().int().nullable() }).nullable().optional(),
    approvedBy: z.object({ name: z.string(), role: z.string().optional() }).optional(),
  }),
});

const continuation = (requestId: string) => `build:${requestId.toUpperCase()}`;

/**
 * Client Product Insights posts its signed events here (the alias token is checked by the hosting platform).
 * A build approval starts the build conversation for that request; other event types are acknowledged.
 */
export default defineChannel({
  routes: [
    POST("/events", {
      description: "Signed Client Product Insights event. feedback.request.build_approved starts a build.",
      bodySchema: z.unknown(),
      handler: async (request, { body, send, waitUntil }) => {
        const secret = setting("CPI_WEBHOOK_SECRET");
        if (secret) {
          const valid = verifyCpiSignature({
            secret,
            rawBody: await request.text(),
            timestamp: request.headers.get("x-cpi-timestamp"),
            signature: request.headers.get("x-cpi-signature"),
          });
          if (!valid) return new Response(null, { status: 401 });
        }
        const event = approvedEvent.safeParse(body);
        if (!event.success) return new Response(null, { status: 202 });
        const { requestId, issue, approvedBy } = event.data.data;
        const id = requestId.toUpperCase();
        waitUntil(
          send(
            prompt`
              ${approvedBy?.name ?? "A product manager"} approved ${id} for build in Client Product Insights${issue?.number ? ` (GitHub issue #${issue.number})` : ""}.
              Start the build by following your instructions.
            `,
            { continuationToken: continuation(id), admission: "coalesce", title: `${id} → build` },
          ),
        );
        return new Response(null, { status: 202 });
      },
    }),
  ],
  // The scheduled build check hands stopped builds to the request's build conversation.
  receive: async (input, { send }) => {
    const requestId = typeof input.target?.requestId === "string" ? input.target.requestId : null;
    return send(input.message, {
      continuationToken: requestId ? continuation(requestId) : undefined,
      auth: input.auth,
      admission: "coalesce",
      title: requestId ? `${requestId.toUpperCase()} → build check` : "Build check",
    });
  },
});
