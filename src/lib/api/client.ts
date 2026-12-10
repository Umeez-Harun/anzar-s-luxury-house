import { API_BASE_URL } from "@/lib/config";
import type { ApiErrorResponse } from "@/lib/api/types";

/** The one error type every API call throws. `status` is 0 when the API could not be reached. */
export class ApiError extends Error {
  readonly status: number;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  /** What the user can do about it, from the API's `hint`. */
  readonly hint: string | undefined;
  /** The API's trace id, for finding a 500 in the server log. */
  readonly traceId: string | undefined;
  /** Field errors from the API's `errors`, keyed by field name. */
  readonly fieldErrors: Record<string, string[]>;
  /** From the Retry-After header of a 429, in seconds. */
  readonly retryAfterSeconds: number | undefined;

  constructor(
    status: number,
    message: string,
    extra: {
      title?: string | undefined;
      detail?: string | undefined;
      hint?: string | undefined;
      traceId?: string | undefined;
      fieldErrors?: Record<string, string[]>;
      retryAfterSeconds?: number | undefined;
    } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.title = extra.title;
    this.detail = extra.detail;
    this.hint = extra.hint;
    this.traceId = extra.traceId;
    this.fieldErrors = extra.fieldErrors ?? {};
    this.retryAfterSeconds = extra.retryAfterSeconds;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** A message that can be shown to a shopper or the owner for any thrown value. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (typeof error === "string") return error || fallback;
  return error instanceof Error && error.message ? error.message : fallback;
}

/** "Field.Sub[0].Name" → "name": API field keys compared with form field names. */
function normaliseField(key: string) {
  const last =
    key
      .replace(/\[\d+\]/g, "")
      .split(".")
      .pop() ?? key;
  return last.replace(/^\$/, "").toLowerCase();
}

/** The API's messages for one form field, matched by its last name segment, ignoring case. */
export function fieldErrorsFor(error: unknown, field: string): string[] {
  if (!isApiError(error)) return [];
  const wanted = normaliseField(field);
  return Object.entries(error.fieldErrors)
    .filter(([key]) => normaliseField(key) === wanted)
    .flatMap(([, messages]) => messages);
}

/** Field messages whose field is not one of `shownFields` (they need a form-level place). */
export function unmatchedFieldErrors(error: unknown, shownFields: string[] = []): string[] {
  if (!isApiError(error)) return [];
  const shown = new Set(shownFields.map(normaliseField));
  return Object.entries(error.fieldErrors)
    .filter(([key]) => !shown.has(normaliseField(key)))
    .flatMap(([, messages]) => messages);
}

/** Message, hint and (for server errors) the trace reference, ready to display. */
export function errorDetails(error: unknown, fallback?: string) {
  const api = isApiError(error) ? error : undefined;
  return {
    message: errorMessage(error, fallback),
    hint: api?.hint,
    reference: api && api.status >= 500 && api.traceId ? `Reference: ${api.traceId}` : undefined,
  };
}

type QueryValue = string | number | boolean | null | undefined;

export type ApiRequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON-serialised unless it is FormData (multipart upload). */
  body?: unknown;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
  /** Internal: set on the retry after a token refresh so a second 401 is final. */
  isRetry?: boolean;
};

type PathListener = (path: string) => void;
let unauthorizedListener: PathListener | null = null;
let conflictListener: PathListener | null = null;

/** Registers what happens when the session has ended (signed-in state cleared, redirect). */
export function setUnauthorizedListener(listener: PathListener | null) {
  unauthorizedListener = listener;
}

/** Registers what happens on a 409 (stock, duplicate or state conflict): reload the data. */
export function setConflictListener(listener: PathListener | null) {
  conflictListener = listener;
}

// Calls whose 401 is shown on their form (wrong password, not allowed) and must never trigger the
// token refresh or the redirect to sign-in.
export const NO_REFRESH_PATHS = [
  "/Auth/sign-in",
  "/Auth/sign-up",
  "/Auth/admin-create",
  "/Auth/sign-out",
  "/Auth/token-generate",
];

let refreshInFlight: Promise<boolean> | null = null;

/** POST /Auth/token-generate with body {}: the API reads and rewrites the session cookies. */
function refreshSession(): Promise<boolean> {
  refreshInFlight ??= send("/Auth/token-generate", { method: "POST", body: {} })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

export function buildUrl(path: string, query?: Record<string, QueryValue>) {
  const url = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") params.append(key, String(value));
  }
  const search = params.toString();
  return search ? `${url}?${search}` : url;
}

function send(path: string, options: ApiRequestOptions) {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
    // Free ngrok tunnels answer browsers with an HTML warning page unless this is present.
    "ngrok-skip-browser-warning": "true",
  };
  // The API answers 403 to a state-changing call without it.
  if (method !== "GET") headers["X-Requested-With"] = "fetch";

  let body: BodyInit | null = null;
  if (options.body instanceof FormData) {
    body = options.body; // the browser sets the multipart boundary
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  return fetch(buildUrl(path, options.query), {
    method,
    headers,
    body,
    // The browser stores and sends the API's session and guestID cookies itself.
    credentials: "include",
    signal: options.signal ?? null,
  });
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("json")) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

const STATUS_MESSAGES: Record<number, string> = {
  401: "Please sign in to continue.",
  403: "You don't have access to do that.",
  404: "We couldn't find what you were looking for.",
  405: "That action isn't available.",
  409: "This was changed in the meantime. The latest information has been reloaded.",
  501: "That isn't available yet.",
  502: "A payment, image or email service isn't responding. Please try again shortly.",
  503: "The shop isn't set up yet.",
};
const SERVER_ERROR = "Something went wrong on our side. Please try again, or contact support.";

/** Retry-After is either seconds or an HTTP date. */
export function parseRetryAfter(value: string | null | undefined, now = Date.now()) {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, Math.ceil((date - now) / 1000));
}

function rateLimitMessage(seconds: number | undefined) {
  if (seconds === undefined) return "Too many attempts. Please wait a moment and try again.";
  const unit = seconds === 1 ? "second" : "seconds";
  return `Too many attempts. Please wait ${seconds} ${unit} and try again.`;
}

/**
 * Every API error is ApiErrorResponse (application/problem+json):
 * { status, title, detail, hint?, errors?: { field: [messages] }, traceId }.
 */
export function toApiError(status: number, payload: unknown, retryAfterSeconds?: number): ApiError {
  const problem: Partial<ApiErrorResponse> =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Partial<ApiErrorResponse>)
      : {};
  const text = typeof payload === "string" && !payload.trim().startsWith("<") ? payload.trim() : "";
  const fieldErrors: Record<string, string[]> = {};
  for (const [key, messages] of Object.entries(problem.errors ?? {})) {
    const list = (Array.isArray(messages) ? messages : [messages]).filter(
      (item): item is string => typeof item === "string" && item.length > 0,
    );
    if (list.length) fieldErrors[key] = list;
  }
  const detail = problem.detail ?? undefined;
  const title = problem.title ?? undefined;
  const firstFieldError = Object.values(fieldErrors)[0]?.[0];

  let message: string;
  if (status === 429) message = rateLimitMessage(retryAfterSeconds);
  else if (status === 500 || (status > 503 && status < 600)) message = SERVER_ERROR;
  else
    message =
      detail ??
      (text || undefined) ??
      firstFieldError ??
      STATUS_MESSAGES[status] ??
      title ??
      (status >= 500 ? SERVER_ERROR : `The request failed (${status}).`);

  return new ApiError(status, message, {
    title,
    detail,
    hint: problem.hint ?? undefined,
    traceId: problem.traceId ?? undefined,
    fieldErrors,
    retryAfterSeconds,
  });
}

/**
 * Thin fetch wrapper used by every API call. Runs in the browser only: the user's cookies are
 * attached by the browser, so calling it from an SSR loader or server function would send none.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await send(path, options);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "We couldn't reach the store. Check your connection and try again.");
  }

  if (response.status === 401 && !NO_REFRESH_PATHS.includes(path)) {
    if (!options.isRetry && (await refreshSession())) {
      return apiRequest<T>(path, { ...options, isRetry: true });
    }
    unauthorizedListener?.(path);
  }

  const payload = await readBody(response);
  if (!response.ok) {
    if (response.status === 409) conflictListener?.(path);
    throw toApiError(
      response.status,
      payload,
      response.status === 429 ? parseRetryAfter(response.headers.get("Retry-After")) : undefined,
    );
  }
  return payload as T;
}

/** Calls a paged list endpoint (page starts at 1) until it returns an empty page. */
export async function fetchAllPages<T extends { id: string }>(
  fetchPage: (page: number) => Promise<T[] | null | undefined>,
  maxPages = 50,
): Promise<T[]> {
  const all: T[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= maxPages; page += 1) {
    const items = (await fetchPage(page)) ?? [];
    const fresh = items.filter((item) => !seen.has(item.id));
    // Stop on an empty page, or if the API ignored `page` and repeated what we already have.
    if (!fresh.length) break;
    fresh.forEach((item) => seen.add(item.id));
    all.push(...fresh);
  }
  return all;
}
