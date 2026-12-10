import { toast } from "sonner";
import { errorDetails, unmatchedFieldErrors } from "@/lib/api/client";

/** An error toast: the message, with field errors, the hint and any trace reference beneath. */
export function toastError(error: unknown, fallback?: string) {
  const { message, hint, reference } = errorDetails(error, fallback);
  const fields = unmatchedFieldErrors(error).filter((item) => item !== message);
  const description = [...fields, hint, reference].filter(Boolean).join(" ");
  toast.error(message, description ? { description } : undefined);
}
