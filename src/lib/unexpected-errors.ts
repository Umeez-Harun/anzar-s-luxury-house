import { isApiError } from "@/lib/api/client";
import { logError } from "@/lib/log";
import { toastError } from "@/lib/notify";

/** One toast id for unexpected errors, so a burst of them shows one message. */
export const UNEXPECTED_TOAST_ID = "unexpected-error";

/** Noise that is not the app failing: cancelled calls, a benign layout warning, extensions. */
export function isIgnorableError(error: unknown, source?: string) {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (/ResizeObserver loop/i.test(message)) return true;
  return /^(chrome|moz|safari)-extension:/.test(source ?? "");
}

/** What the listener does with a thrown value: log it (dev only) and toast a friendly message. */
export function reportUnexpectedError(error: unknown, source?: string) {
  if (isIgnorableError(error, source)) return;
  logError("unhandled", error);
  // ApiErrors carry their own safe message (and a network failure shares the network toast).
  // Anything else, a raw string included, shows the generic message: never its own text.
  if (isApiError(error)) toastError(error);
  else toastError(null, undefined, { id: UNEXPECTED_TOAST_ID });
}
