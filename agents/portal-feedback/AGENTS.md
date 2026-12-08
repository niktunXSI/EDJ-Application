# portal-feedback

Agent SDK project (`@grok/agent-sdk`) behind the portal's Ideas page. The portal posts each idea a client
shares to `POST /v1/channels/portal/ideas`. The agent decides whether it is product feedback, checks Client
Product Insights for similar requests, files a structured request (the client's household, advisor, and
original wording are attached by code, not the model), and reports back to the portal so the client sees it.
Service requests are closed with a pointer to the branch. The served prompt is `bot/instructions.md`.

## Loop

```bash
npx --yes @grok/agent-sdk@0.7.8 validate --dir .
npx --yes @grok/agent-sdk@0.7.8 info --dir . --json
npx --yes @grok/agent-sdk@0.7.8 eval --dir .   # needs a Cursor credential
npm run check
```

Run the CLI under Node, never Bun.

## Layout

- `bot/channels/portal.ts` stores the idea in `ctx.host.kv` and starts one turn with it as `idea.md`.
- `bot/tools/` searches, files, or closes. Filing is idempotent on the idea ID in Client Product Insights.
- `bot/lib/fixtures.ts` answers eval sessions, so evals call no external service.

## Secrets (deployment)

`CPI_BASE_URL`, `CPI_API_KEY`, `CPI_APP_TOKEN` (a Cursor API key that can open the private apps),
`PORTAL_BASE_URL`, and `PORTAL_AGENT_KEY` (the same value as the portal's `PORTAL_AGENT_KEY`).
