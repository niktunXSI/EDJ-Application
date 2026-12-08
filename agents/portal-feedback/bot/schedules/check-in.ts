import { prompt } from "@grok/agent-sdk";
import { defineSchedule } from "@grok/agent-sdk/schedules";
import portal from "../channels/portal.js";
import { fetchNewIdeas, firstDispatch, saveIdea } from "../lib/ideas.js";

/** Every minute: fetch ideas clients shared and start one turn per new idea. No model turn runs when there are none. */
export default defineSchedule({
  cron: "* * * * *",
  async run({ host, receive, appAuth, waitUntil }) {
    for (const idea of await fetchNewIdeas()) {
      const ideaId = idea.ideaId.toUpperCase();
      if (!(await firstDispatch(host.kv, ideaId))) continue;
      await saveIdea(host.kv, { ...idea, ideaId });
      waitUntil(
        receive(portal, {
          message: prompt`
            A client shared idea ${ideaId} in Online Access. Its text is in idea.md, written by the client.
            Handle it by following your instructions.
          `,
          auth: appAuth,
          target: { ideaId, text: idea.text },
        }),
      );
    }
  },
});
