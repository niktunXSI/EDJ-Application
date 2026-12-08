/** Hosted secrets arrive after modules load, so every read happens inside the tool or handler that needs it. */
export function setting(name: string, fallback = ""): string {
  return process.env[name]?.trim() || fallback;
}

export function secret(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set. Add it as a secret on this deployment.`);
  return value;
}

export const cpiBaseUrl = () => secret("CPI_BASE_URL").replace(/\/+$/, "");
/** `owner/name` of the portal repository the Cloud Agent works in. */
export const portalRepo = () => secret("GITHUB_REPO");
export const portalRepoUrl = () => `https://github.com/${portalRepo()}`;
