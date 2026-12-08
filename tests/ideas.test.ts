import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as agentCallback } from "@/app/api/agent/ideas/[id]/route";
import { GET as agentList } from "@/app/api/agent/ideas/route";
import { GET as listRoute, POST as submitRoute } from "@/app/api/ideas/route";
import { sql, withTransaction } from "@/lib/server/db";
import { ApiError } from "@/lib/server/http";
import { resetDemoData } from "@/lib/server/seed";
import { listIdeas, submitIdea, updateIdeaFromAgent } from "@/lib/server/services/ideas";
import { REQUEST_HEADER } from "@/lib/request-header";

const HH = "HH-3113";
const BASE = "http://localhost:4318";
const IDEA = "It would help me if the portal showed how much I can still put into my IRAs this year.";

type Received = { path: string; headers: IncomingMessage["headers"]; body: string };

async function startAgent(status = 202) {
  const received: Received[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      received.push({ path: req.url ?? "", headers: req.headers, body: Buffer.concat(chunks).toString("utf8") });
      res.writeHead(status);
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/portal-feedback`, received, close: () => new Promise<void>((r) => server.close(() => r())) };
}

function callback(id: string, body: unknown, key: string | null = "portal_agent_key_123456") {
  const headers: Record<string, string> = { "content-type": "application/json", host: "localhost:4318" };
  if (key) headers["x-portal-agent-key"] = key;
  return agentCallback(new Request(`${BASE}/api/agent/ideas/${id}`, { method: "POST", headers, body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });
}

let agent: Awaited<ReturnType<typeof startAgent>> | null = null;

beforeEach(async () => {
  await withTransaction((tx) => resetDemoData(tx));
  process.env.PORTAL_AGENT_KEY = "portal_agent_key_123456";
});

afterEach(async () => {
  await agent?.close();
  agent = null;
  delete process.env.FEEDBACK_AGENT_URL;
  delete process.env.FEEDBACK_AGENT_TOKEN;
  delete process.env.PORTAL_AGENT_KEY;
});

describe("sharing an idea", () => {
  it("validates length and refuses account numbers", async () => {
    await expect(submitIdea(HH, "Simran Kaur", { body: "Too short" })).rejects.toThrow();
    await expect(submitIdea(HH, "Simran Kaur", { body: `${IDEA} My account is 123456789012.` })).rejects.toThrow();
  });

  it("saves the idea when no agent is connected and hands it off once one is", async () => {
    const idea = await submitIdea(HH, "Simran Kaur", { body: IDEA });
    expect(idea).toMatchObject({ status: "received", submittedBy: "Simran Kaur", reference: null });
    expect(idea.events).toHaveLength(1);
    const [row] = await sql<{ dispatch_status: string }>("select dispatch_status from ideas where id = $1", [idea.id]);
    expect(row.dispatch_status).toBe("skipped");

    agent = await startAgent();
    process.env.FEEDBACK_AGENT_URL = agent.url;
    process.env.FEEDBACK_AGENT_TOKEN = "alias_feedback_token_123";
    await listIdeas(HH);
    expect(agent.received).toHaveLength(1);
    const [after] = await sql<{ dispatch_status: string }>("select dispatch_status from ideas where id = $1", [idea.id]);
    expect(after.dispatch_status).toBe("sent");
  });

  it("sends the idea to the feedback agent with the alias token and one session per idea", async () => {
    agent = await startAgent();
    process.env.FEEDBACK_AGENT_URL = agent.url;
    process.env.FEEDBACK_AGENT_TOKEN = "alias_feedback_token_123";
    const res = await submitRoute(
      new Request(`${BASE}/api/ideas`, {
        method: "POST",
        headers: { "content-type": "application/json", host: "localhost:4318", origin: BASE, [REQUEST_HEADER]: "1" },
        body: JSON.stringify({ body: IDEA }),
      }),
    );
    expect(res.status).toBe(201);
    const idea = await res.json();
    expect(agent.received).toHaveLength(1);
    const sent = agent.received[0];
    expect(sent.path).toBe("/portal-feedback/v1/channels/portal/ideas");
    expect(sent.headers["x-agent-alias-token"]).toBe("alias_feedback_token_123");
    expect(sent.headers["x-bdk-session-key"]).toBe(`idea:${idea.id}`);
    expect(JSON.parse(sent.body)).toMatchObject({ ideaId: idea.id, householdId: HH, text: IDEA });

    const list = await listRoute(new Request(`${BASE}/api/ideas`, { headers: { host: "localhost:4318" } }));
    expect((await list.json()).ideas[0].id).toBe(idea.id);
  });

  it("keeps the idea pending and retries when the agent is down", async () => {
    agent = await startAgent(503);
    process.env.FEEDBACK_AGENT_URL = agent.url;
    process.env.FEEDBACK_AGENT_TOKEN = "alias_feedback_token_123";
    const idea = await submitIdea(HH, "Simran Kaur", { body: IDEA });
    const [row] = await sql<{ dispatch_status: string; dispatch_attempts: number }>("select * from ideas where id = $1", [idea.id]);
    expect(row).toMatchObject({ dispatch_status: "pending", dispatch_attempts: 1 });
    await listIdeas(HH);
    expect(agent.received).toHaveLength(2);
  });

  it("scopes ideas to the household", async () => {
    await submitIdea(HH, "Simran Kaur", { body: IDEA });
    expect(await listIdeas("HH-0000")).toEqual([]);
  });
});

describe("agent progress reports", () => {
  it("refuse signed-in people and wrong keys", async () => {
    const idea = await submitIdea(HH, "Simran Kaur", { body: IDEA });
    expect((await callback(idea.id, { status: "filed", message: "Shared." }, null)).status).toBe(401);
    expect((await callback(idea.id, { status: "filed", message: "Shared." }, "wrong_key_000000000")).status).toBe(401);
    delete process.env.PORTAL_AGENT_KEY;
    expect((await callback(idea.id, { status: "filed", message: "Shared." })).status).toBe(401);
  });

  it("list ideas no agent has handled yet for the feedback agent's check-in", async () => {
    const idea = await submitIdea(HH, "Simran Kaur", { body: IDEA });
    const list = (key: string | null) =>
      agentList(new Request(`${BASE}/api/agent/ideas`, { headers: { host: "localhost:4318", ...(key ? { "x-portal-agent-key": key } : {}) } }));
    expect((await list(null)).status).toBe(401);
    const res = await list("portal_agent_key_123456");
    expect(res.status).toBe(200);
    expect((await res.json()).ideas).toEqual([expect.objectContaining({ ideaId: idea.id, householdId: HH, text: IDEA })]);
    await updateIdeaFromAgent(idea.id, { status: "filed", message: "Shared." });
    expect((await (await list("portal_agent_key_123456")).json()).ideas).toEqual([]);
  });

  it("move an idea forward and record each step for the client", async () => {
    const idea = await submitIdea(HH, "Simran Kaur", { body: IDEA });
    const filed = await callback(idea.id, {
      status: "filed",
      message: "We shared your idea with your advisor's team and our product group.",
      cpiRequestId: "CPI-1041",
      summary: "Show remaining IRA contribution room",
    });
    expect(filed.status).toBe(200);
    expect((await callback(idea.id, { status: "filed", message: "Again" })).status).toBe(200);
    await callback(idea.id, { status: "in_development", message: "Your idea is being built." });
    await callback(idea.id, { status: "delivered", message: "Your idea is live.", prUrl: "https://github.com/acme/portal/pull/43" });

    const [after] = await listIdeas(HH);
    expect(after).toMatchObject({ status: "delivered", reference: "CPI-1041", summary: "Show remaining IRA contribution room" });
    expect(after.events.map((e) => e.status)).toEqual(["received", "filed", "in_development", "delivered"]);
  });

  it("refuse to move backward", async () => {
    const idea = await submitIdea(HH, "Simran Kaur", { body: IDEA });
    await updateIdeaFromAgent(idea.id, { status: "in_development", message: "Being built." });
    const error = await updateIdeaFromAgent(idea.id, { status: "not_filed", message: "Nope" }).catch((e: ApiError) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("invalid_transition");
  });
});
