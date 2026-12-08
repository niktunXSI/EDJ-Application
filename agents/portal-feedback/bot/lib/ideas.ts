import type { HostKvApi } from "@grok/agent-sdk/kv";
import { portalBaseUrl, secret, setting } from "./env.js";

/** What the portal sent. Identity and wording come from here, never from the model. */
export type StoredIdea = { ideaId: string; householdId: string; submittedBy: string; text: string; submittedAt: string };

const key = (ideaId: string) => `idea:${ideaId.toUpperCase()}`;

export async function saveIdea(kv: HostKvApi, idea: StoredIdea) {
  await kv.put(key(idea.ideaId), idea);
}

export async function loadIdea(kv: HostKvApi, ideaId: string): Promise<StoredIdea> {
  const idea = (await kv.get(key(ideaId))) as StoredIdea | undefined;
  if (!idea) throw new Error(`Idea ${ideaId} was not received from the portal.`);
  return idea;
}

export type PortalUpdate = {
  status: "filed" | "not_filed";
  message: string;
  cpiRequestId?: string;
  summary?: string;
};

/** Reports an idea's status to the client portal, which shows it to the client. */
export async function updatePortal(ideaId: string, update: PortalUpdate) {
  const headers: Record<string, string> = { "content-type": "application/json", "x-portal-agent-key": secret("PORTAL_AGENT_KEY") };
  const appToken = setting("CPI_APP_TOKEN");
  if (appToken) headers["x-cursor-app-token"] = appToken;
  const res = await fetch(`${portalBaseUrl()}/api/agent/ideas/${encodeURIComponent(ideaId)}`, {
    method: "POST",
    headers,
    body: JSON.stringify(update),
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status !== 200) throw new Error(`The client portal refused the update (HTTP ${res.status}).`);
}
