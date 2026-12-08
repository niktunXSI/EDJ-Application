import type { HostKvApi } from "@grok/agent-sdk/kv";

const WINDOW_MS = 30 * 60 * 1000;

/**
 * True the first time an approval is seen within the window, whether it arrived as a pushed event or was found by
 * the check-in. After the window, a request still waiting for its build is handed over again.
 */
export async function firstDispatch(kv: HostKvApi, requestId: string) {
  const key = `approval:${requestId.toUpperCase()}`;
  const prior = (await kv.get(key)) as { exp: number } | undefined;
  if (prior && prior.exp > Date.now()) return false;
  await kv.put(key, { exp: Date.now() + WINDOW_MS });
  return true;
}
