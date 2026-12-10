import { useCallback, useRef, useState } from "react";

/**
 * Unsaved form drafts for the atelier, kept in sessionStorage (this tab only, gone when it closes)
 * so a crash, a failed save or a reload never loses what was typed. Only form text lives here:
 * never session tokens, ids from cookies or anything sent by the API.
 */
const PREFIX = "anzars:draft:";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // storage disabled (privacy mode): drafts then live only in memory
  }
}

export function readDraft<T>(key: string): T | null {
  const raw = storage()?.getItem(PREFIX + key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeDraft(key: string, value: unknown) {
  try {
    storage()?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Full or blocked storage: the draft still lives in component state.
  }
}

export function clearDraft(key: string) {
  storage()?.removeItem(PREFIX + key);
}

/**
 * Form state that survives a remount: starts from the saved draft if there is one, saves every
 * change, and `discard` drops it. `restored` says the form opened with unsaved changes.
 */
export function useDraft<T extends object>(key: string, initial: () => T) {
  const [saved] = useState(() => readDraft<T>(key));
  const [draft, setDraft] = useState<T>(() => (saved ? { ...initial(), ...saved } : initial()));
  const [restored, setRestored] = useState(saved !== null);
  const current = useRef(draft);

  const update = useCallback(
    (patch: Partial<T>) => {
      const next = { ...current.current, ...patch };
      current.current = next;
      writeDraft(key, next);
      setDraft(next);
    },
    [key],
  );

  /** Forget the saved draft (after a successful save); `reset` also puts the form back. */
  const discard = useCallback(
    (reset?: T) => {
      clearDraft(key);
      setRestored(false);
      if (reset) {
        current.current = reset;
        setDraft(reset);
      }
    },
    [key],
  );

  return { draft, update, discard, restored };
}

export const productDraftKey = (productID: string | null) => `product:${productID ?? "new"}`;
export const variantDraftKey = (productID: string) => `variant:${productID}`;
