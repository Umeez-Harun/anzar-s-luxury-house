import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

import { apiRequest, ApiError, errorMessage, NETWORK_MESSAGES } from "@/lib/api/client";
import {
  shouldRetry,
  shouldToastMutationError,
  shouldToastQueryError,
} from "@/lib/api/query-client";
import { GlobalErrorListener } from "@/components/GlobalErrorListener";
import { reportUnexpectedError } from "@/lib/unexpected-errors";
import { SectionBoundary } from "@/components/ErrorScreen";
import { clearDraft, readDraft, useDraft } from "@/lib/drafts";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.mocked(toast.error).mockClear();
});

describe("network failures", () => {
  it("times out a call that takes too long", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) =>
            init.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            ),
          ),
      ),
    );
    const call = apiRequest("/Categories", { timeoutMs: 1000 }).catch((error) => error);
    await vi.advanceTimersByTimeAsync(1000);
    const error = (await call) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe("timeout");
    expect(error.message).toBe(NETWORK_MESSAGES.timeout);
  });

  it("says the store can't be reached when fetch fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(apiRequest("/Categories")).rejects.toMatchObject({
      kind: "unreachable",
      status: 0,
      message: "Can't reach the store right now. Check your connection and try again.",
    });
  });

  it("says the browser is offline when it is", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await expect(apiRequest("/Categories")).rejects.toMatchObject({ kind: "offline" });
    online.mockRestore();
  });

  it("treats an HTML page (ngrok offline) as unreachable, not as a 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html>ERR_NGROK_3200</html>", {
          status: 404,
          headers: { "content-type": "text/html" },
        }),
      ),
    );
    await expect(apiRequest("/Categories")).rejects.toMatchObject({ kind: "unreachable" });
  });

  it("passes a caller's own cancel on as an AbortError", async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) =>
            init.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            ),
          ),
      ),
    );
    const call = apiRequest("/Categories", { signal: controller.signal }).catch((error) => error);
    controller.abort();
    expect(await call).toMatchObject({ name: "AbortError" });
  });
});

describe("no raw error text for users", () => {
  it("hides a raw TypeError behind the friendly fallback", () => {
    expect(errorMessage(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("shows the app's own messages and API messages", () => {
    expect(errorMessage("Enter a size and a colour.")).toBe("Enter a size and a colour.");
    expect(errorMessage(new ApiError(400, "Only 2 left in stock."))).toBe("Only 2 left in stock.");
  });
});

describe("React Query rules", () => {
  const http = (status: number) => new ApiError(status, "x");
  const offline = new ApiError(0, "x", { kind: "unreachable" });

  it("retries network and server errors, never 4xx", () => {
    expect(shouldRetry(0, offline)).toBe(true);
    expect(shouldRetry(0, http(502))).toBe(true);
    expect(shouldRetry(0, http(404))).toBe(false);
    expect(shouldRetry(0, http(429))).toBe(false);
    expect(shouldRetry(2, offline)).toBe(false);
    expect(shouldRetry(0, new TypeError("bug"))).toBe(false);
  });

  it("toasts a failed background refresh, and network/5xx failures on first load", () => {
    expect(shouldToastQueryError(http(404), true)).toBe(true);
    expect(shouldToastQueryError(http(404), false)).toBe(false); // the page shows it inline
    expect(shouldToastQueryError(offline, false)).toBe(true);
    expect(shouldToastQueryError(http(500), false)).toBe(true);
    expect(shouldToastQueryError(http(401), true)).toBe(false); // the session handler's job
  });

  it("toasts every failed mutation unless its form shows the error", () => {
    expect(shouldToastMutationError(http(409), undefined)).toBe(true);
    expect(shouldToastMutationError(new TypeError("bug"), undefined)).toBe(true);
    expect(shouldToastMutationError(http(400), true)).toBe(false);
    expect(shouldToastMutationError(new DOMException("x", "AbortError"), undefined)).toBe(false);
  });
});

describe("global error listener", () => {
  it("toasts a friendly message for an unexpected error, never its text", () => {
    reportUnexpectedError(new TypeError("x is undefined"));
    expect(toast.error).toHaveBeenCalledWith(
      "Something went wrong. Please try again.",
      expect.objectContaining({ id: "unexpected-error" }),
    );
    reportUnexpectedError("Script error.");
    expect(toast.error).toHaveBeenLastCalledWith(
      "Something went wrong. Please try again.",
      expect.anything(),
    );
  });

  it("ignores cancelled calls", () => {
    reportUnexpectedError(new DOMException("aborted", "AbortError"));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("catches unhandled promise rejections once mounted", () => {
    const { unmount } = render(<GlobalErrorListener />);
    const event = new Event("unhandledrejection") as PromiseRejectionEvent;
    Object.defineProperty(event, "reason", {
      value: new ApiError(0, NETWORK_MESSAGES.offline, { kind: "offline" }),
    });
    act(() => {
      window.dispatchEvent(event);
    });
    expect(toast.error).toHaveBeenCalledWith(
      NETWORK_MESSAGES.offline,
      expect.objectContaining({ id: "api-network" }),
    );
    unmount();
  });
});

describe("section boundary", () => {
  beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));

  it("shows its fallback when a child crashes, and Try again re-renders it", () => {
    let crash = true;
    function Panel() {
      if (crash) throw new Error("boom");
      return <p>Panel content</p>;
    }
    render(
      <div>
        <p>Sidebar</p>
        <SectionBoundary name="test">
          <Panel />
        </SectionBoundary>
      </div>,
    );
    expect(screen.getByText("This section didn't load.")).toBeInTheDocument();
    expect(screen.getByText("Sidebar")).toBeInTheDocument();
    expect(screen.queryByText("boom")).not.toBeInTheDocument();
    crash = false;
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(screen.getByText("Panel content")).toBeInTheDocument();
  });
});

describe("form drafts", () => {
  afterEach(() => clearDraft("test"));

  function DraftForm() {
    const { draft, update, restored } = useDraft("test", () => ({ name: "" }));
    return (
      <div>
        {restored && <p>restored</p>}
        <input
          aria-label="name"
          value={draft.name}
          onChange={(e) => update({ name: e.target.value })}
        />
      </div>
    );
  }

  it("keeps typed text through a remount (a crash and Try again, or a reload)", () => {
    const first = render(<DraftForm />);
    fireEvent.change(screen.getByLabelText("name"), { target: { value: "Linen shirt" } });
    first.unmount();
    expect(readDraft("test")).toEqual({ name: "Linen shirt" });

    render(<DraftForm />);
    expect(screen.getByLabelText("name")).toHaveValue("Linen shirt");
    expect(screen.getByText("restored")).toBeInTheDocument();
  });
});
