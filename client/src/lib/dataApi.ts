/**
 * Small typed helpers for FIDARAR AI's own HTTP endpoints — the
 * product's equivalent of the old platform data API that was removed
 * with the Manus code. Same-origin only; no keys, no third parties.
 */
export interface ApiHealth {
  ok: boolean;
  service: string;
  environment: string;
  timestamp: string;
}

export interface AppVersion {
  name: string;
  version: string;
}

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(path, { credentials: "include" });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export const dataApi = {
  health: () => getJson<ApiHealth>("/api/health"),
  version: () => getJson<AppVersion>("/version.json"),
};
