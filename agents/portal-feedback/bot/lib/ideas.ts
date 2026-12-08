import type { HostKvApi } from "@grok/agent-sdk/kv";
import { portalBaseUrl, setting } from "./env.js";

/** What the portal sent. Identity and wording come from here, never from the model. */
export type StoredIdea = { ideaId: string; householdId: string; submittedBy: string; text: string; submittedAt: string };

const key = (ideaId: string) => `idea:${ideaId.toUpperCase()}`;
const dispatchKey = (ideaId: string) => `idea-dispatch:${ideaId.toUpperCase()}`;
const WINDOW_MS = 20 * 60 * 1000;

export async function saveIdea(kv: HostKvApi, idea: StoredIdea) {
  await kv.put(key(idea.ideaId), idea);
}

export async function loadIdea(kv: HostKvApi, ideaId: string): Promise<StoredIdea> {
  const idea = (await kv.get(key(ideaId))) as StoredIdea | undefined;
  if (!idea) throw new Error(`Idea ${ideaId} was not received from the portal.`);
  return idea;
}

/** True the first time an idea is seen within the window, whether it was pushed by the portal or fetched. */
export async function firstDispatch(kv: HostKvApi, ideaId: string) {
  const prior = (await kv.get(dispatchKey(ideaId))) as { exp: number } | undefined;
  if (prior && prior.exp > Date.now()) return false;
  await kv.put(dispatchKey(ideaId), { exp: Date.now() + WINDOW_MS });
  return true;
}

/** The portal admits a Cursor API key that can open it (CPI_APP_TOKEN) or the optional shared PORTAL_AGENT_KEY. */
function portalHeaders(): Record<string, string> {
  const headers: Record<string, string> = { accept: "application/json" };
  const appToken = setting("CPI_APP_TOKEN");
  if (appToken) headers["x-cursor-app-token"] = appToken;
  const sharedKey = setting("PORTAL_AGENT_KEY");
  if (sharedKey) headers["x-portal-agent-key"] = sharedKey;
  return headers;
}

/** Ideas clients shared that no agent has handled yet. */
export async function fetchNewIdeas(): Promise<StoredIdea[]> {
  const res = await fetch(`${portalBaseUrl()}/api/agent/ideas`, {
    headers: portalHeaders(),
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status !== 200) throw new Error(`The client portal refused the idea list (HTTP ${res.status}).`);
  return ((await res.json()) as { ideas: StoredIdea[] }).ideas;
}

export type PortalUpdate = {
  status: "filed" | "not_filed";
  message: string;
  cpiRequestId?: string;
  summary?: string;
};

/** Reports an idea's status to the client portal, which shows it to the client. */
export async function updatePortal(ideaId: string, update: PortalUpdate) {
  const res = await fetch(`${portalBaseUrl()}/api/agent/ideas/${encodeURIComponent(ideaId)}`, {
    method: "POST",
    headers: { ...portalHeaders(), "content-type": "application/json" },
    body: JSON.stringify(update),
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status !== 200) throw new Error(`The client portal refused the update (HTTP ${res.status}).`);
}
