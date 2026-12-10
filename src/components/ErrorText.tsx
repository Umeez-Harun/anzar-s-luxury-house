import { errorDetails, fieldErrorsFor, isApiError, unmatchedFieldErrors } from "@/lib/api/client";

/**
 * A form's error: the message, any field errors that have no field on this form, the API's hint
 * underneath, and the trace reference for server errors. Accepts a string for client-side checks.
 */
export function FormError({
  error,
  fields = [],
  fallback,
}: {
  error: unknown;
  /** Field names this form shows its own errors for (see FieldError). */
  fields?: string[];
  fallback?: string;
}) {
  if (!error) return null;
  const details = errorDetails(error, fallback);
  const { hint, reference } = details;
  const extra = unmatchedFieldErrors(error, fields);
  // Only field errors, all shown on their fields: point there instead of repeating one of them.
  const onlyShownFields =
    isApiError(error) &&
    !error.detail &&
    Object.keys(error.fieldErrors).length > 0 &&
    extra.length === 0;
  const message = onlyShownFields ? "Please correct the fields marked below." : details.message;
  const unmatched = extra.filter((item) => item !== message);
  return (
    <div className="text-sm" role="alert">
      <p className="text-destructive">{message}</p>
      {unmatched.length > 0 && (
        <ul className="mt-1 list-disc pl-5 text-destructive">
          {unmatched.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {hint && <p className="mt-1 text-muted-foreground">{hint}</p>}
      {reference && <p className="mt-1 text-xs text-muted-foreground">{reference}</p>}
    </div>
  );
}

/** The API's messages for one field, shown under its input. */
export function FieldError({ error, name }: { error: unknown; name: string }) {
  const messages = fieldErrorsFor(error, name);
  if (!messages.length) return null;
  return (
    <small className="block text-xs text-destructive" role="alert">
      {messages.join(" ")}
    </small>
  );
}
