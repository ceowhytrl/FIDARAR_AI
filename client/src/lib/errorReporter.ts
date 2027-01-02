/**
 * Local-only error reporting — the privacy-safe equivalent of the old
 * platform debug collector that was removed with the Manus code.
 * Errors are kept in this browser's session storage (last 20) and the
 * console. Nothing is sent to any server or third party.
 */
const STORAGE_KEY = "fidarar-error-log";
const MAX_ENTRIES = 20;

export interface ReportedError {
  at: string;
  message: string;
  path: string;
}

export function reportError(error: unknown) {
  const entry: ReportedError = {
    at: new Date().toISOString(),
    message:
      error instanceof Error ? error.message : String(error ?? "unknown"),
    path: typeof window !== "undefined" ? window.location.pathname : "",
  };
  console.error("[FIDARAR AI]", entry.message);
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const entries: ReportedError[] = raw ? JSON.parse(raw) : [];
    entries.push(entry);
    window.sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(entries.slice(-MAX_ENTRIES))
    );
  } catch {
    // Storage unavailable (private mode etc.) — console log already done.
  }
}

export function readReportedErrors(): ReportedError[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ReportedError[]) : [];
  } catch {
    return [];
  }
}
