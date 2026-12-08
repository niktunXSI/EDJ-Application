import { prompt } from "@grok/agent-sdk";

/** The self-contained prompt the Cloud Agent receives. The workflow itself lives in automation/IMPLEMENT.md. */
export function buildBrief(options: {
  requestId: string;
  requestTitle: string;
  issue: number;
  issueUrl: string;
  approvedBy: string;
}) {
  return prompt`
    Implement GitHub issue #${options.issue} (${options.issueUrl}) in this repository.

    A product manager, ${options.approvedBy}, approved it for build in Client Product Insights
    (request ${options.requestId}: "${options.requestTitle}"). That approval replaces the trigger checks in
    step 1 of automation/IMPLEMENT.md: use issue #${options.issue}.

    Follow automation/IMPLEMENT.md from step 2 onward: plan, build with helper agents, test, run the Bugbot
    and security reviews, open the pull request with "Closes #${options.issue}" and a mention of
    ${options.requestId}, wait for CI, merge, and republish the app. You are explicitly authorized to merge
    once CI is green and Bugbot has no unresolved findings, and to republish the app afterwards. If GitHub
    refuses the merge or the publish needs a person to confirm, stop there and say so.

    End your final message with exactly one fenced json block, and nothing after it:

    \`\`\`json
    {"pr_url": "https://github.com/…/pull/…" or null, "merged": true or false,
     "published": "live" | "awaiting_confirmation" | "not_published",
     "summary": "two sentences on what changed and how it was verified",
     "blocker": null or "what a person must do next"}
    \`\`\`
  `;
}
