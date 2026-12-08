import { prompt } from "@grok/agent-sdk";
import { defineChannel, hmacSignatureAuth, localDevStrict, POST } from "@grok/agent-sdk/channels";
import { z } from "zod";
import { firstDispatch } from "../lib/dispatch.js";
import { reportOpenPull } from "../lib/sweep.js";
import { setting } from "../lib/env.js";
import { verifyCpiSignature } from "../lib/signature.js";

const approvedEvent = z.object({
  id: z.string().min(1),
  type: z.literal("feedback.request.build_approved"),
  data: z.object({
    requestId: z.string().regex(/^CPI-\d+$/i),
    issue: z.object({ number: z.number().int().nullable() }).nullable().optional(),
    approvedBy: z.object({ name: z.string(), role: z.string().optional() }).optional(),
  }),
});

const checkEvent = z.object({
  type: z.literal("feedback.request.build_check"),
  data: z.object({ requestId: z.string().regex(/^CPI-\d+$/i), requestedBy: z.string().optional() }),
});

const continuation = (requestId: string) => `build:${requestId.toUpperCase()}`;

/**
 * Client Product Insights posts its signed events here when the agent is connected with a URL and token. Without
 * that, the check-in schedule finds approvals instead. A build approval starts the build conversation for that
 * request; other event types are acknowledged.
 */
export default defineChannel({
  // Hosting admits a custom route only through a catch policy: the app signs each body with its Agent API keys, and
  // one signature must match CPI_API_KEY.
  auth: [hmacSignatureAuth({ header: "x-cpi-agent-signature", secret: "CPI_API_KEY", prefix: "sha256=", separator: "," }), localDevStrict()],
  routes: [
    POST("/events", {
      description: "Signed Client Product Insights event. feedback.request.build_approved starts a build.",
      bodySchema: z.unknown(),
      handler: async (request, { body, host, send, waitUntil }) => {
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
        const check = checkEvent.safeParse(body);
        if (check.success) {
          const id = check.data.data.requestId.toUpperCase();
          const requestedBy = check.data.data.requestedBy ?? "Someone";
          waitUntil(
            (async () => {
              if (await reportOpenPull(host.kv, id).catch(() => false)) return;
              await send(
                prompt`
                  [build check] ${requestedBy} asked for the latest status of the build for ${id}.
                  Call get_build_result for ${id}. If it shows a prUrl and in_review isn't reported yet, report in_review
                  with it, even after an earlier failure. Otherwise, if the Cloud Agent stopped and no outcome was
                  reported, call report_build.
                `,
                { continuationToken: continuation(id), admission: "coalesce", title: `${id} → build` },
              );
            })(),
          );
          return new Response(null, { status: 202 });
        }
        const event = approvedEvent.safeParse(body);
        if (!event.success) return new Response(null, { status: 202 });
        const { requestId, issue, approvedBy } = event.data.data;
        const id = requestId.toUpperCase();
        if (!(await firstDispatch(host.kv, id, event.data.id))) return new Response(null, { status: 202 });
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
  // The check-in hands new approvals, and the build check hands stopped builds, to the request's build conversation.
  receive: async (input, { send }) => {
    const requestId = typeof input.target?.requestId === "string" ? input.target.requestId : null;
    return send(input.message, {
      continuationToken: requestId ? continuation(requestId) : undefined,
      auth: input.auth,
      admission: "coalesce",
      title: requestId ? `${requestId.toUpperCase()} → build` : "Build",
    });
  },
});
