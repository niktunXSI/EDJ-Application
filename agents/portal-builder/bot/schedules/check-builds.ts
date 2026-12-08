import { prompt } from "@grok/agent-sdk";
import { defineSchedule } from "@grok/agent-sdk/schedules";
import cpi from "../channels/cpi.js";
import { sweepBuilds } from "../lib/sweep.js";

export default defineSchedule({
  cron: "*/10 * * * *",
  async run({ host, receive, appAuth, waitUntil }) {
    const { handoffs } = await sweepBuilds(host.kv);
    for (const { requestId, agentStatus } of handoffs) {
      waitUntil(
        receive(cpi, {
          message: prompt`
            [build check] The Cloud Agent building ${requestId} stopped (${agentStatus}) and no outcome was reported.
            Call get_build_result for ${requestId}, then report_build.
          `,
          auth: appAuth,
          target: { requestId },
        }),
      );
    }
  },
});
