import { API_BASE_URL } from "@/lib/config";
import type { IdentityError, ProblemDetails } from "@/lib/api/types";

/** The one error type every API call throws. `status` is 0 when the API could not be reached. */
export class ApiError extends Error {
  readonly status: number;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  /** Identity errors (sign-up, password reset) and validation messages, when the API sends them. */
  readonly errors: string[];

  constructor(
    status: number,
    message: string,
    extra: { title?: string | undefined; detail?: string | undefined; errors?: string[] } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.title = extra.title;
    this.detail = extra.detail;
    this.errors = extra.errors ?? [];
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** A message that can be shown to a shopper or the owner for any thrown value. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  return error instanceof Error && error.message ? error.message : fallback;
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

type UnauthorizedListener = (path: string) => void;
let unauthorizedListener: UnauthorizedListener | null = null;

/** Registers what happens when the session has ended (signed-in state cleared, redirect). */
export function setUnauthorizedListener(listener: UnauthorizedListener | null) {
  unauthorizedListener = listener;
}

// Auth calls whose 401 means "wrong credentials" or "no session", not "session expired".
const NO_REFRESH_PATHS = [
  "/Auth/sign-in",
  "/Auth/sign-up",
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

const RATE_LIMITED = "Too many attempts. Please wait a moment and try again.";
const STATUS_MESSAGES: Record<number, string> = {
  401: "Please sign in to continue.",
  403: "You don't have access to do that.",
  404: "We couldn't find what you were looking for.",
  429: RATE_LIMITED,
};

export function toApiError(status: number, payload: unknown): ApiError {
  const fallback =
    STATUS_MESSAGES[status] ??
    (status >= 500 ? "The store is having trouble right now. Please try again shortly." : "");

  // Identity errors: [{ code, description }]
  if (Array.isArray(payload)) {
    const errors = (payload as IdentityError[])
      .map((item) => item?.description ?? item?.code ?? "")
      .filter(Boolean);
    return new ApiError(status, errors.join(" ") || fallback || "The request was not accepted.", {
      errors,
    });
  }

  if (payload && typeof payload === "object") {
    const problem = payload as ProblemDetails & { errors?: Record<string, string[]> };
    const validation =
      problem.errors && typeof problem.errors === "object"
        ? Object.values(problem.errors)
            .flat()
            .filter((item): item is string => typeof item === "string")
        : [];
    const detail = problem.detail ?? undefined;
    const title = problem.title ?? undefined;
    const message =
      (status === 429 ? RATE_LIMITED : undefined) ??
      detail ??
      (validation.length ? validation.join(" ") : undefined) ??
      (fallback || title) ??
      "The request was not accepted.";
    return new ApiError(status, message, { title, detail, errors: validation });
  }

  if (typeof payload === "string" && payload.trim() && !payload.trim().startsWith("<")) {
    return new ApiError(status, status === 429 ? RATE_LIMITED : payload.trim());
  }
  return new ApiError(status, fallback || `The request failed (${status}).`);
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
  if (!response.ok) throw toApiError(response.status, payload);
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
