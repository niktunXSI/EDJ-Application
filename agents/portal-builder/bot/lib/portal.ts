import { portalBaseUrl, setting } from "./env.js";

export type IdeaUpdate = { status: "in_development" | "delivered"; message: string; prUrl?: string };

/**
 * Tells the client portal how an idea a client submitted is progressing. Only requests that came from the
 * portal carry an idea reference; others are skipped. Failures never block the build report.
 */
export async function notifyPortal(source: { system: string; ref: string | null } | null, update: IdeaUpdate) {
  if (source?.system !== "client_portal" || !source.ref) return { notified: false, reason: "not a portal idea" };
  // The portal admits a Cursor API key that can open it (CPI_APP_TOKEN) or the optional shared PORTAL_AGENT_KEY.
  const headers: Record<string, string> = { "content-type": "application/json" };
  const appToken = setting("CPI_APP_TOKEN");
  if (appToken) headers["x-cursor-app-token"] = appToken;
  const sharedKey = setting("PORTAL_AGENT_KEY");
  if (sharedKey) headers["x-portal-agent-key"] = sharedKey;
  const base = portalBaseUrl();
  try {
    const res = await fetch(`${base}/api/agent/ideas/${encodeURIComponent(source.ref)}`, {
      method: "POST",
      headers,
      body: JSON.stringify(update),
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    return { notified: res.status === 200, reason: res.status === 200 ? "ok" : `HTTP ${res.status}` };
  } catch (error) {
    return { notified: false, reason: error instanceof Error ? error.message : String(error) };
  }
}
