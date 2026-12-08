/** App hosts; also listed in `hosting.egressDomains`. */
export const CPI_HOST = "client-product-insights-49a5.apps.grok.bot";
export const PORTAL_HOST = "client-portal.apps.grok.bot";
export const DEMO_PORTAL_REPO = "niktunXSI/EDJ-Application";

/** Hosted secrets arrive after modules load, so every read happens inside the tool or handler that needs it. */
export function setting(name: string, fallback = ""): string {
  return process.env[name]?.trim() || fallback;
}

export function secret(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set. Add it as a secret on this deployment.`);
  return value;
}

export const cpiBaseUrl = () => setting("CPI_BASE_URL", `https://${CPI_HOST}`).replace(/\/+$/, "");
export const portalBaseUrl = () => setting("PORTAL_BASE_URL", `https://${PORTAL_HOST}`).replace(/\/+$/, "");
/** `owner/name` of the portal repository the Cloud Agent works in. */
export const portalRepo = () => setting("GITHUB_REPO", DEMO_PORTAL_REPO);
export const portalRepoUrl = () => `https://github.com/${portalRepo()}`;
