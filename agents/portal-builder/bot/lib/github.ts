import { portalRepo, secret } from "./env.js";

async function github(method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = {
    authorization: `Bearer ${secret("GITHUB_TOKEN")}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "portal-builder-agent",
  };
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

export type IssueSummary = { number: number; title: string; state: string; url: string; body: string };

export async function getIssue(number: number): Promise<IssueSummary> {
  const res = await github("GET", `/repos/${portalRepo()}/issues/${number}`);
  if (res.status !== 200) throw new Error(`Could not read issue #${number} (HTTP ${res.status}).`);
  const issue = res.data as { number: number; title: string; state: string; html_url: string; body: string | null };
  return { number: issue.number, title: issue.title, state: issue.state, url: issue.html_url, body: (issue.body ?? "").slice(0, 6000) };
}

export async function commentOnIssue(number: number, body: string) {
  const res = await github("POST", `/repos/${portalRepo()}/issues/${number}/comments`, { body });
  if (res.status !== 201) throw new Error(`Could not comment on issue #${number} (HTTP ${res.status}).`);
}

export type PullState = { number: number; state: string; merged: boolean; url: string };

/** The newest pull request in the portal repository whose body closes the issue (`Closes #12`, `Fixes #12`, …). */
export async function findPullForIssue(issue: number): Promise<PullState | null> {
  const res = await github("GET", `/repos/${portalRepo()}/pulls?state=all&sort=created&direction=desc&per_page=50`);
  if (res.status !== 200) return null;
  const closes = new RegExp(`\\b(close[sd]?|fix(e[sd])?|resolve[sd]?)\\s+#${issue}\\b`, "i");
  const pulls = res.data as { number: number; state: string; merged_at: string | null; html_url: string; body: string | null }[];
  const pr = pulls.find((p) => closes.test(p.body ?? ""));
  return pr ? { number: pr.number, state: pr.state, merged: pr.merged_at !== null, url: pr.html_url } : null;
}

/** Reads a pull request in the portal repository by its URL. */
export async function getPull(prUrl: string): Promise<PullState | null> {
  const match = prUrl.match(/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)/);
  if (!match || match[1].toLowerCase() !== portalRepo().toLowerCase()) return null;
  const res = await github("GET", `/repos/${match[1]}/pulls/${match[2]}`);
  if (res.status !== 200) return null;
  const pr = res.data as { number: number; state: string; merged: boolean; html_url: string };
  return { number: pr.number, state: pr.state, merged: pr.merged, url: pr.html_url };
}
