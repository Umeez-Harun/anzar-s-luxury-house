import { toast } from "sonner";
import { errorDetails, isNetworkError, unmatchedFieldErrors } from "@/lib/api/client";

/** Every network failure shares one toast, so an outage shows one message, not one per call. */
export const NETWORK_TOAST_ID = "api-network";

/** An error toast: the message, with field errors, the hint and any trace reference beneath. */
export function toastError(error: unknown, fallback?: string, options: { id?: string } = {}) {
  const { message, hint, reference } = errorDetails(error, fallback);
  const fields = unmatchedFieldErrors(error).filter((item) => item !== message);
  const description = [...fields, hint, reference].filter(Boolean).join(" ");
  const id = options.id ?? (isNetworkError(error) ? NETWORK_TOAST_ID : undefined);
  toast.error(message, {
    ...(description ? { description } : {}),
    ...(id ? { id } : {}),
  });
}
