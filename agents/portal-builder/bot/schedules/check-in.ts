import { prompt } from "@grok/agent-sdk";
import { defineSchedule } from "@grok/agent-sdk/schedules";
import cpi from "../channels/cpi.js";
import { apiError, cpi as cpiApi } from "../lib/cpi.js";
import { firstDispatch } from "../lib/dispatch.js";

type Approved = { id: string };

/**
 * Every minute: tell Client Product Insights this agent is running (so product managers can approve builds), then
 * start the build conversation for each new approval. No model turn runs when nothing is approved.
 */
export default defineSchedule({
  cron: "* * * * *",
  async run({ host, receive, appAuth, waitUntil }) {
    const beat = await cpiApi("POST", "/agents/build/heartbeat", {});
    if (beat.status !== 200) throw new Error(`Check-in failed (HTTP ${beat.status}, ${apiError(beat.data)}).`);
    const res = await cpiApi("GET", "/requests?buildStatus=approved&sort=updated&dir=asc&pageSize=10");
    if (res.status !== 200) throw new Error(`Listing approvals failed (HTTP ${res.status}, ${apiError(res.data)}).`);
    for (const { id } of (res.data as { data: Approved[] }).data) {
      if (!(await firstDispatch(host.kv, id))) continue;
      waitUntil(
        receive(cpi, {
          message: prompt`
            ${id} was approved for build in Client Product Insights.
            Start the build by following your instructions.
          `,
          auth: appAuth,
          target: { requestId: id },
        }),
      );
    }
  },
});
