import type { HostKvApi } from "@grok/agent-sdk/kv";

const WINDOW_MS = 30 * 60 * 1000;

/**
 * True the first time an approval is seen within the window. A pushed event passes its event id, which stays the
 * same across delivery retries but is new for every approval, so "Approve again" after a failed launch is handed
 * over at once. The check-in has no event id and dedupes by request; after the window, a request still waiting for
 * its build is handed over again.
 */
export async function firstDispatch(kv: HostKvApi, requestId: string, eventId?: string) {
  const key = `approval:${requestId.toUpperCase()}${eventId ? `:${eventId}` : ""}`;
  const prior = (await kv.get(key)) as { exp: number } | undefined;
  if (prior && prior.exp > Date.now()) return false;
  await kv.put(key, { exp: Date.now() + WINDOW_MS });
  return true;
}
