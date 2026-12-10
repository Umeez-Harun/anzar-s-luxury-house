import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { isApiError, isNetworkError } from "@/lib/api/client";
import { logError } from "@/lib/log";
import { toastError } from "@/lib/notify";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      /** The form shows this mutation's error itself; the global toast stays quiet. */
      inlineError?: boolean;
    };
  }
}

function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

/** Network trouble and server errors are worth retrying; a 4xx answer or a bug is not. */
export function shouldRetry(failureCount: number, error: unknown) {
  if (failureCount >= 2) return false;
  return isNetworkError(error) || (isApiError(error) && error.status >= 500);
}

/**
 * A failed query gets a toast when nothing else would show it: a background refresh failing while
 * data is on screen, or (alongside the page's inline error) a network or server failure.
 * 401s are left to the session handler, which signs the user out with its own message.
 */
export function shouldToastQueryError(error: unknown, hadData: boolean) {
  if (isAbort(error)) return false;
  if (isApiError(error) && error.status === 401) return false;
  if (hadData) return true;
  return isNetworkError(error) || (isApiError(error) && error.status >= 500);
}

/** Every failed mutation gets a toast, unless its form shows the error inline. */
export function shouldToastMutationError(error: unknown, inlineError: boolean | undefined) {
  if (inlineError || isAbort(error)) return false;
  return !(isApiError(error) && error.status === 401);
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        logError(`query ${query.queryHash}`, error);
        if (shouldToastQueryError(error, query.state.data !== undefined)) {
          // One toast per query (or one for all network failures), however often it retries.
          toastError(error, undefined, isNetworkError(error) ? {} : { id: query.queryHash });
        }
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        logError("mutation", error);
        if (shouldToastMutationError(error, mutation.meta?.inlineError)) toastError(error);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: shouldRetry,
      },
      mutations: { retry: false },
    },
  });
}
