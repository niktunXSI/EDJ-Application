import { getCloudAgent, launchCloudAgent } from "@grok/agent-sdk/extensions/cursor-cloud-agents";
import type { ToolContext } from "@grok/agent-sdk/tools";
import { portalRepoUrl, setting } from "./env.js";

/** Public Cloud Agents API, the same one the cursor-cloud-agents extension calls. Listed in `hosting.egressDomains`. */
export const CLOUD_API_HOST = "api.cursor.com";
const REQUEST_TIMEOUT_MS = 60_000;

/**
 * A personal Cursor API key. When set, Cloud Agents launch as that account and reach the repository through its
 * GitHub access; otherwise they launch as the deployment, which needs the team's GitHub App installation to cover
 * the repository. The extension's own `apiKey` is fixed when modules load, before hosted secrets arrive, so the
 * key is read here at call time instead.
 */
const launchKey = () => setting("CLOUD_AGENT_API_KEY");

export type BuildAgentLaunch = { agentId: string; url: string; watching: boolean };

export type BuildAgentView = {
  agentId: string;
  url: string;
  status: string;
  branch: string | null;
  prUrl: string | null;
  error: string | null;
  changes: NonNullable<Awaited<ReturnType<typeof getCloudAgent>>["changes"]> | null;
  result: string | null;
};

const agentUrl = (agentId: string) => `https://cursor.com/agents/${agentId}`;

async function cloudApi(path: string, key: string, body?: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const response = await fetch(`https://${CLOUD_API_HOST}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const text = await response.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { message: text.slice(0, 300) };
  }
  return { status: response.status, json };
}

function apiError(action: string, status: number, json: Record<string, unknown>) {
  const message = typeof json.message === "string" ? json.message : typeof json.error === "string" ? json.error : JSON.stringify(json).slice(0, 300);
  return new Error(`Cloud agent ${action} failed (${status}): ${message}`);
}

/** Launches the build's Cloud Agent on the portal repository. Retrying with the same `agentId` returns that agent. */
export async function launchBuildAgent(ctx: ToolContext, request: { agentId: string; prompt: string; name: string }): Promise<BuildAgentLaunch> {
  const repos = [{ url: portalRepoUrl(), startingRef: "main" }];
  const key = launchKey();
  if (!key) {
    const launch = await launchCloudAgent(ctx, { ...request, cloud: { repos, autoCreatePR: false } });
    return { agentId: launch.agentId, url: launch.url, watching: launch.watching };
  }
  const { status, json } = await cloudApi("/v1/agents", key, {
    agentId: request.agentId,
    prompt: { text: request.prompt },
    name: request.name,
    repos,
    autoCreatePR: false,
  });
  // 409: an earlier attempt with this id already created the agent.
  if (status === 409) return { agentId: request.agentId, url: agentUrl(request.agentId), watching: false };
  if (status < 200 || status >= 300) throw apiError("launch", status, json);
  const agent = (json.agent ?? {}) as { id?: string; url?: string };
  const id = agent.id ?? request.agentId;
  return { agentId: id, url: agent.url ?? agentUrl(id), watching: false };
}

/** The build's Cloud Agent: its status and, once its latest run finished, the final report it ended with. */
export async function readBuildAgent(agentId: string): Promise<BuildAgentView> {
  const key = launchKey();
  if (!key) {
    const agent = await getCloudAgent(agentId);
    return {
      agentId: agent.agentId,
      url: agent.url,
      status: agent.status,
      branch: agent.branch ?? null,
      prUrl: agent.prUrl ?? null,
      error: agent.error ?? null,
      changes: agent.changes ?? null,
      result: agent.result ?? null,
    };
  }
  const base = { agentId, url: agentUrl(agentId), branch: null, prUrl: null, changes: null };
  const record = await cloudApi(`/v1/agents/${encodeURIComponent(agentId)}`, key);
  if (record.status < 200 || record.status >= 300) throw apiError("read", record.status, record.json);
  const runId = typeof record.json.latestRunId === "string" ? record.json.latestRunId : null;
  if (!runId) return { ...base, status: "creating", error: null, result: null };
  const run = await cloudApi(`/v1/agents/${encodeURIComponent(agentId)}/runs/${encodeURIComponent(runId)}`, key);
  if (run.status < 200 || run.status >= 300) throw apiError("run read", run.status, run.json);
  const status = typeof run.json.status === "string" ? run.json.status.toLowerCase() : "unknown";
  const result = typeof run.json.result === "string" ? run.json.result : null;
  return { ...base, status, error: status === "error" ? "The Cloud Agent's run ended with an error." : null, result };
}
