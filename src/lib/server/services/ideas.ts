import "server-only";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { IDEA_PROGRESS, type IdeaStatus } from "@/lib/domain";
import type { Idea } from "@/lib/types";
import { getIdentity } from "../../../../cursor/identity";
import { MAX_IDEAS } from "../config";
import { sql, withTransaction } from "../db";
import { ApiError, conflict, notFound } from "../http";
import { iso } from "./household";

const SENSITIVE = [/\b\d{3}-\d{2}-\d{4}\b/, /\b\d{9,17}\b/];

export const ideaSchema = z.object({
  body: z
    .string()
    .trim()
    .min(20, "Tell us a little more (at least 20 characters).")
    .max(2000, "Keep ideas under 2,000 characters.")
    .refine((v) => !SENSITIVE.some((p) => p.test(v)), "Please leave out Social Security numbers and full account numbers."),
});

/** What the portal feedback agent and the build agent may report about an idea. */
export const agentUpdateSchema = z.object({
  status: z.enum(["filed", "in_development", "delivered", "not_filed"]),
  message: z.string().trim().min(1).max(300),
  cpiRequestId: z.string().trim().regex(/^CPI-\d+$/i).optional(),
  summary: z.string().trim().min(1).max(200).optional(),
  prUrl: z.string().trim().url().startsWith("https://").max(500).optional(),
});

const MAX_DISPATCH_ATTEMPTS = 5;

interface IdeaRow {
  id: string;
  household_id: string;
  submitted_by: string;
  body: string;
  status: IdeaStatus;
  status_message: string | null;
  summary: string | null;
  cpi_request_id: string | null;
  dispatch_status: "pending" | "sent" | "skipped";
  dispatch_attempts: number;
  created_at: Date | string;
  updated_at: Date | string;
}

/** The hosted feedback agent, when FEEDBACK_AGENT_URL and FEEDBACK_AGENT_TOKEN are set. */
export function feedbackAgent() {
  const url = process.env.FEEDBACK_AGENT_URL?.trim().replace(/\/+$/, "") ?? "";
  const token = process.env.FEEDBACK_AGENT_TOKEN?.trim() ?? "";
  return url && token ? { url, token } : null;
}

async function loadIdeas(householdId: string, id?: string): Promise<Idea[]> {
  const rows = await sql<IdeaRow>(
    `select * from ideas where household_id = $1 ${id ? "and id = $2" : ""} order by created_at desc limit ${MAX_IDEAS}`,
    id ? [householdId, id] : [householdId],
  );
  if (!rows.length) return [];
  const events = await sql<{ idea_id: string; status: IdeaStatus; message: string; created_at: Date | string }>(
    "select idea_id, status, message, created_at from idea_events where idea_id = any($1::text[]) order by created_at, id",
    [rows.map((r) => r.id)],
  );
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    submittedBy: r.submitted_by,
    status: r.status,
    statusMessage: r.status_message,
    summary: r.summary,
    reference: r.cpi_request_id,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    events: events.filter((e) => e.idea_id === r.id).map((e) => ({ status: e.status, message: e.message, at: iso(e.created_at) })),
  }));
}

/** Hands an idea to the feedback agent. The hosted route answers 202 at once; the agent reports back later. */
export async function sendToAgent(id: string): Promise<"sent" | "pending" | "skipped"> {
  const [row] = await sql<IdeaRow>("select * from ideas where id = $1", [id]);
  if (!row) throw notFound("Idea");
  const agent = feedbackAgent();
  if (!agent) {
    await sql("update ideas set dispatch_status = 'skipped' where id = $1 and dispatch_status = 'pending'", [id]);
    return "skipped";
  }
  let error: string | null = null;
  try {
    const response = await fetch(`${agent.url}/v1/channels/portal/ideas`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-agent-alias-token": agent.token,
        // One hosted conversation per idea.
        "x-bdk-session-key": `idea:${id}`,
      },
      body: JSON.stringify({
        ideaId: row.id,
        householdId: row.household_id,
        submittedBy: row.submitted_by,
        text: row.body,
        submittedAt: iso(row.created_at),
      }),
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status < 200 || response.status >= 300) error = `The feedback agent answered HTTP ${response.status}.`;
  } catch (cause) {
    error = cause instanceof Error ? cause.message.slice(0, 200) : "The feedback agent could not be reached.";
  }
  await sql(
    `update ideas set dispatch_status = case when $2::text is null then 'sent' else 'pending' end,
       dispatch_attempts = dispatch_attempts + 1, dispatch_error = $2
     where id = $1`,
    [id, error],
  );
  return error ? "pending" : "sent";
}

/** Retries hand-offs that failed, and ideas saved while no agent was connected. */
async function retryHandOffs(householdId: string) {
  if (!feedbackAgent()) return;
  const due = await sql<{ id: string }>(
    `select id from ideas where household_id = $1 and status = 'received'
       and (dispatch_status = 'skipped' or (dispatch_status = 'pending' and dispatch_attempts < $2))
     order by created_at limit 5`,
    [householdId, MAX_DISPATCH_ATTEMPTS],
  );
  for (const { id } of due) await sendToAgent(id);
}

export async function listIdeas(householdId: string): Promise<Idea[]> {
  await retryHandOffs(householdId);
  return loadIdeas(householdId);
}

export async function submitIdea(householdId: string, submittedBy: string, raw: unknown): Promise<Idea> {
  const input = ideaSchema.parse(raw);
  const id = `IDEA-${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
  await withTransaction(async (tx) => {
    await tx.query("select pg_advisory_xact_lock(hashtext($1))", [`ideas:${householdId}`]);
    const [{ count }] = await tx.query<{ count: number }>("select count(*)::int as count from ideas where household_id = $1", [householdId]);
    if (count >= MAX_IDEAS) throw conflict("too_many_ideas", "You have shared the maximum number of ideas. Please send your branch a message instead.");
    await tx.query("insert into ideas (id, household_id, submitted_by, body) values ($1, $2, $3, $4)", [id, householdId, submittedBy, input.body]);
    await tx.query("insert into idea_events (idea_id, status, message) values ($1, 'received', $2)", [
      id,
      "We received your idea and are sharing it with your advisor's team.",
    ]);
  });
  await sendToAgent(id);
  const [idea] = await loadIdeas(householdId, id);
  return idea;
}

function canMove(from: IdeaStatus, to: IdeaStatus) {
  if (to === "not_filed") return from === "received";
  if (from === "not_filed") return false;
  return IDEA_PROGRESS.indexOf(to) > IDEA_PROGRESS.indexOf(from);
}

/** An agent reports progress. Statuses only move forward; repeating the current status changes nothing. */
export async function updateIdeaFromAgent(id: string, raw: unknown) {
  const input = agentUpdateSchema.parse(raw);
  return withTransaction(async (tx) => {
    const [row] = await tx.query<IdeaRow>("select * from ideas where id = $1 for update", [id.toUpperCase()]);
    if (!row) throw notFound("Idea");
    if (row.status === input.status) return { id: row.id, status: row.status, changed: false };
    if (!canMove(row.status, input.status)) {
      throw conflict("invalid_transition", `An idea that is ${row.status} cannot move to ${input.status}.`);
    }
    await tx.query(
      `update ideas set status = $2, status_message = $3, cpi_request_id = coalesce($4, cpi_request_id),
         summary = coalesce($5, summary), pr_url = coalesce($6, pr_url), dispatch_status = 'sent', updated_at = now()
       where id = $1`,
      [row.id, input.status, input.message, input.cpiRequestId?.toUpperCase() ?? null, input.summary ?? null, input.prUrl ?? null],
    );
    await tx.query("insert into idea_events (idea_id, status, message) values ($1, $2, $3)", [row.id, input.status, input.message]);
    return { id: row.id, status: input.status, changed: true };
  });
}

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Agent routes admit a Cursor API key that Cursor's sign-in gate let open this private app (the agents send the same
 * key they use for Client Product Insights), or the optional shared PORTAL_AGENT_KEY. Signed-in people are refused.
 */
export async function requireAgentCaller(request: Request) {
  const expected = process.env.PORTAL_AGENT_KEY?.trim() ?? "";
  const presented = request.headers.get("x-portal-agent-key")?.trim() ?? "";
  if (expected && presented && timingSafeEqual(digest(presented), digest(expected))) return;
  const identity = await getIdentity(request);
  if (identity.verified && identity.kind === "key") return;
  throw new ApiError(401, "unauthorized", "Agent routes need a Cursor API key that can open this app, or the agent key.");
}

/** Ideas no agent has handled yet, oldest first, for the feedback agent's check-in. */
export async function listNewIdeas() {
  const rows = await sql<IdeaRow>(
    `select * from ideas where status = 'received' and created_at > now() - interval '14 days' order by created_at limit 20`,
  );
  return rows.map((r) => ({ ideaId: r.id, householdId: r.household_id, submittedBy: r.submitted_by, text: r.body, submittedAt: iso(r.created_at) }));
}
