import { json, route } from "@/lib/server/http";
import { getBranchTeam } from "@/lib/server/services/household";
import { requireClient } from "@/lib/server/session";

export const GET = route(async (request: Request) => {
  const { householdId } = await requireClient(request);
  return json(await getBranchTeam(householdId));
});
