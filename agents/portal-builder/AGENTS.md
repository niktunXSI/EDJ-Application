# portal-builder

Agent SDK project (`@grok/agent-sdk`) that replaces the "Implement PM Approved Tickets" automation. Client
Product Insights posts a signed `feedback.request.build_approved` event to `POST /v1/channels/cpi/events` when a
product manager approves a request. The agent launches one Cursor Cloud Agent per approval (through the
`cursor-cloud-agents` extension) with a brief that points it at `automation/IMPLEMENT.md`, then reports the
outcome to Client Product Insights, the GitHub issue, and the client portal. The served prompt is
`bot/instructions.md`.

## Loop

```bash
npx --yes @grok/agent-sdk@0.7.8 validate --dir .
npx --yes @grok/agent-sdk@0.7.8 info --dir . --json
npx --yes @grok/agent-sdk@0.7.8 eval --dir .   # needs a Cursor credential
npm run check
```

Run the CLI under Node, never Bun.

## Layout

- `bot/channels/cpi.ts` receives approvals; its `receive` hook takes hand-offs from the scheduled check.
- `bot/tools/start_build.ts` is the only launch path (the extension's own `launch`, `reply`, and `cancel` are
  disabled in `bot/extensions/cloud/tools/`). Build state lives in `ctx.host.kv` (`bot/lib/builds.ts`).
- `bot/schedules/check-builds.ts` runs every 10 minutes: it reports merges people make on pull requests the
  Cloud Agent left open, and hands stopped Cloud Agents with no reported outcome to the model.
- `bot/lib/fixtures.ts` answers eval sessions, so evals call no external service.

## Secrets (deployment)

Required: `CPI_API_KEY`, `CPI_APP_TOKEN` (a Cursor API key that can open both private apps), and `GITHUB_TOKEN`
(issue reads and comments, pull request reads). Optional overrides: `CPI_BASE_URL`, `PORTAL_BASE_URL`, `GITHUB_REPO`
(defaults in `bot/lib/env.ts`), `PORTAL_AGENT_KEY`, and `CPI_WEBHOOK_SECRET`.

`CLOUD_AGENT_API_KEY` (optional): a personal Cursor API key. When set, `bot/lib/cloud.ts` launches and reads Cloud
Agents with it through the public `/v1/agents` API, so they reach the repository through that account's GitHub
access instead of the team's GitHub App installation. Those launches get no stop wake; **Check build status** in
Client Product Insights reports the outcome.

`bot/schedules/check-in.ts` runs every minute: it checks in with Client Product Insights (which then lets product
managers approve builds) and starts a build conversation for each new approval. Pushed events from a connected
URL and token work too; both paths share one dedupe key.
