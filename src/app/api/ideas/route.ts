import { json, readJson, route } from "@/lib/server/http";
import { listIdeas, submitIdea } from "@/lib/server/services/ideas";
import { requireClient } from "@/lib/server/session";

export const GET = route(async (request: Request) => {
  const { householdId } = await requireClient(request);
  return json({ ideas: await listIdeas(householdId) });
});

export const POST = route(async (request: Request) => {
  const { householdId, viewer } = await requireClient(request);
  return json(await submitIdea(householdId, viewer.name, await readJson(request)), 201);
});
