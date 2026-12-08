import { json, readJson, route } from "@/lib/server/http";
import { requireAgentCaller, updateIdeaFromAgent } from "@/lib/server/services/ideas";

/** Progress reports from the portal feedback agent and the build agent. */
export const POST = route(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  await requireAgentCaller(request);
  const { id } = await params;
  return json(await updateIdeaFromAgent(id, await readJson(request)));
});
