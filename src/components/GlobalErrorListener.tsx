import { useEffect } from "react";
import { reportUnexpectedError } from "@/lib/unexpected-errors";

/** Catches window errors and unhandled promise rejections, so no failure is silent. */
export function GlobalErrorListener() {
  useEffect(() => {
    const onError = (event: ErrorEvent) =>
      reportUnexpectedError(event.error ?? event.message, event.filename);
    const onRejection = (event: PromiseRejectionEvent) => reportUnexpectedError(event.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
