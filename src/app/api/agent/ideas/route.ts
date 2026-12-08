import { json, route } from "@/lib/server/http";
import { listNewIdeas, requireAgentCaller } from "@/lib/server/services/ideas";

/** The feedback agent fetches ideas it has not handled yet. */
export const GET = route(async (request: Request) => {
  await requireAgentCaller(request);
  return json({ ideas: await listNewIdeas() });
});
