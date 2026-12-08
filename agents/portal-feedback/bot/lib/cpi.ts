import { cpiBaseUrl, secret, setting } from "./env.js";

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

/** `code: message` plus any field errors from an Agent API error body, so the model can fix its input. */
export function apiError(data: unknown): string {
  const error = (data as { error?: { code?: string; message?: string; details?: { fields?: { path: string; message: string }[] } } } | null)?.error;
  if (!error) return "unexpected response";
  const fields = error.details?.fields?.map((f) => `${f.path}: ${f.message}`).join("; ");
  return `${error.code ?? "error"}: ${error.message ?? ""}${fields ? ` (${fields})` : ""}`.trim();
}
