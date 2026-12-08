import { cpiBaseUrl, secret, setting } from "./env.js";

export type BuildStatus = "not_started" | "approved" | "building" | "in_review" | "merged" | "released" | "failed";
export type ReportedStatus = "building" | "in_review" | "merged" | "released" | "failed";

export type BuildRequest = {
  request: {
    id: string;
    revision: number;
    title: string;
    productArea: { label: string };
    priority: { label: string };
  };
  externalReference: { key: string; url: string | null; system: string | null; isSample: boolean } | null;
  build: {
    status: BuildStatus;
    summary: string | null;
    prUrl: string | null;
    agentUrl: string | null;
    approvedBy: string | null;
    approvedAt: string | null;
  };
  source: { system: string; ref: string | null } | null;
};

export type CpiResult = { status: number; data: unknown };

/** Calls the Client Product Insights Agent API through Cursor's sign-in gate. */
export async function cpi(method: string, path: string, body?: unknown): Promise<CpiResult> {
  const headers: Record<string, string> = { "x-api-key": secret("CPI_API_KEY"), accept: "application/json" };
  const appToken = setting("CPI_APP_TOKEN");
  if (appToken) headers["x-cursor-app-token"] = appToken;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${cpiBaseUrl()}/api/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status >= 300 && response.status < 400) {
    throw new Error("Client Product Insights redirected to Cursor sign-in. Set CPI_APP_TOKEN to a Cursor API key that can open the app.");
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Client Product Insights returned a non-JSON response (HTTP ${response.status}).`);
  }
  const gate = (data as { error?: unknown } | null)?.error;
  if ((response.status === 401 || response.status === 403) && typeof gate === "string") {
    throw new Error(`Cursor's sign-in gate refused the request (HTTP ${response.status}: ${gate}). Check CPI_APP_TOKEN.`);
  }
  return { status: response.status, data };
}

export function apiError(data: unknown): string {
  const error = (data as { error?: { code?: string; message?: string } } | null)?.error;
  return error ? `${error.code ?? "error"}: ${error.message ?? ""}`.trim() : "unexpected response";
}

export async function getBuildRequest(requestId: string): Promise<BuildRequest> {
  const res = await cpi("GET", `/requests/${encodeURIComponent(requestId)}`);
  if (res.status !== 200) throw new Error(`Could not read ${requestId} (HTTP ${res.status}, ${apiError(res.data)}).`);
  const data = (res.data as { data: Partial<BuildRequest> & Pick<BuildRequest, "request" | "externalReference"> }).data;
  return {
    ...data,
    // A Client Product Insights version without build tracking reports no approval.
    build: data.build ?? { status: "not_started", summary: null, prUrl: null, agentUrl: null, approvedBy: null, approvedAt: null },
    source: data.source ?? null,
  };
}

export async function reportBuildStatus(
  requestId: string,
  report: { status: ReportedStatus; summary: string; prUrl?: string; agentUrl?: string },
) {
  const res = await cpi("POST", `/requests/${encodeURIComponent(requestId)}/build-status`, report);
  if (res.status !== 200) throw new Error(`Client Product Insights refused the build status (HTTP ${res.status}, ${apiError(res.data)}).`);
  return (res.data as { data: { changed: boolean } }).data;
}

/** The issue number from a key such as `owner/repo#12`. */
export function issueNumber(request: BuildRequest): number | null {
  const match = request.externalReference?.key.match(/#(\d+)$/);
  return match ? Number(match[1]) : null;
}
