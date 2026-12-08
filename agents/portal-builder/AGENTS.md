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

`CPI_BASE_URL`, `CPI_API_KEY`, `CPI_APP_TOKEN` (a Cursor API key that can open the private apps), `GITHUB_REPO`
(`owner/name` of the portal repository), `GITHUB_TOKEN` (issue comments and pull request reads),
`PORTAL_BASE_URL` and `PORTAL_AGENT_KEY` (the portal's idea callback), and optionally `CPI_WEBHOOK_SECRET`.
