/**
 * Logs an error for developers. Only in development builds: users never see stack traces or raw
 * error text, and production consoles stay clean.
 */
export function logError(context: string, error: unknown) {
  if (import.meta.env.DEV) console.error(`[${context}]`, error);
}
