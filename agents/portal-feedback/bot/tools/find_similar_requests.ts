import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { z } from "zod";
import { apiError, cpi } from "../lib/cpi.js";
import { EVAL_SIMILAR, isEval } from "../lib/fixtures.js";

type ListItem = { id: string; title: string; businessStatus: string; productArea: string };

export default defineTool({
  description: prompt`
    Search Client Product Insights for existing requests about the same problem, so a new request can link to
    them as related. Use two to four plain keywords, not the client's sentence.
  `,
  inputSchema: z.object({ keywords: z.string().trim().min(3).max(80) }),
  effect: "read",
  async execute({ keywords }, ctx) {
    if (isEval(ctx)) return { matches: EVAL_SIMILAR };
    const res = await cpi("GET", `/requests?q=${encodeURIComponent(keywords)}&pageSize=5&sort=updated`);
    if (res.status !== 200) throw new Error(`Search failed (HTTP ${res.status}, ${apiError(res.data)}).`);
    const items = (res.data as { data: ListItem[] }).data;
    return { matches: items.map((r) => ({ id: r.id, title: r.title, status: r.businessStatus, productArea: r.productArea })) };
  },
});
