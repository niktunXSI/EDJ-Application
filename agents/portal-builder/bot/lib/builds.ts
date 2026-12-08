import { randomUUID } from "node:crypto";
import type { HostKvApi } from "@grok/agent-sdk/kv";
import type { ReportedStatus } from "./cpi.js";

/** One build per approval. A re-approval after a failure gets a new record and a new Cloud Agent. */
export type BuildRecord = {
  requestId: string;
  approvedAt: string;
  issue: number;
  agentId: string;
  agentUrl: string | null;
  prUrl: string | null;
  reported: ReportedStatus[];
  startedAt: string;
  /** When the scheduled check handed a stopped Cloud Agent to the model because no outcome was reported. */
  handoffAt?: string;
};

const recordKey = (requestId: string) => `build:${requestId}`;
const ACTIVE_KEY = "builds:active";

export async function getBuild(kv: HostKvApi, requestId: string): Promise<BuildRecord | null> {
  return ((await kv.get(recordKey(requestId))) as BuildRecord | undefined) ?? null;
}

export async function saveBuild(kv: HostKvApi, record: BuildRecord) {
  await kv.put(recordKey(record.requestId), record);
}

/** The record for this approval, creating it (with the Cloud Agent id to launch under) when it is new. */
export async function buildForApproval(kv: HostKvApi, requestId: string, approvedAt: string, issue: number) {
  const existing = await getBuild(kv, requestId);
  if (existing && existing.approvedAt === approvedAt) return { record: existing, isNew: false };
  const record: BuildRecord = {
    requestId,
    approvedAt,
    issue,
    agentId: `bc-${randomUUID()}`,
    agentUrl: null,
    prUrl: null,
    reported: [],
    startedAt: new Date().toISOString(),
  };
  await saveBuild(kv, record);
  return { record, isNew: true };
}

export async function listActive(kv: HostKvApi): Promise<string[]> {
  return ((await kv.get(ACTIVE_KEY)) as string[] | undefined) ?? [];
}

export async function setActive(kv: HostKvApi, requestId: string, active: boolean) {
  const current = await listActive(kv);
  const next = active ? [...new Set([...current, requestId])] : current.filter((id) => id !== requestId);
  if (next.length !== current.length || active) await kv.put(ACTIVE_KEY, next);
}

/**
 * Statuses after which nothing is left to watch. `in_review` stays watched: the scheduled check reports the merge
 * when a person merges the pull request the Cloud Agent left open.
 */
export const FINAL: ReportedStatus[] = ["merged", "released", "failed"];
