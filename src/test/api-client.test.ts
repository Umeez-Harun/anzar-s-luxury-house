import { afterEach, describe, expect, it, vi } from "vitest";
import {
  apiRequest,
  ApiError,
  buildUrl,
  errorDetails,
  fetchAllPages,
  fieldErrorsFor,
  parseRetryAfter,
  setConflictListener,
  setUnauthorizedListener,
  unmatchedFieldErrors,
} from "@/lib/api/client";
import { API_BASE_URL } from "@/lib/config";

function jsonResponse(status: number, body: unknown, type = "application/json") {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": type },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedListener(null);
});

describe("API client", () => {
  it("sends credentials, the ngrok header, and no X-Requested-With on GET", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, [{ id: "c1" }]));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/Categories");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE_URL}/Categories`);
    expect(init.credentials).toBe("include");
    const headers = init.headers as Record<string, string>;
    expect(headers["ngrok-skip-browser-warning"]).toBe("true");
    expect(headers["X-Requested-With"]).toBeUndefined();
  });

  it("sends X-Requested-With and a JSON body on POST", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { id: "p1" }));
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest("/products", { method: "POST", body: { name: "A" } });
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Requested-With"]).toBe("fetch");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ name: "A" }));
  });

  it("lets the browser set the multipart boundary for FormData", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { id: "i1" }));
    vi.stubGlobal("fetch", fetchMock);
    const form = new FormData();
    form.append("productID", "p1");
    await apiRequest("/images", { method: "POST", body: form });
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
    expect(init.body).toBe(form);
  });

  it("turns an ApiErrorResponse into an ApiError with the detail as message", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(
            400,
            { title: "Bad Request", status: 400, detail: "Out of stock." },
            "application/problem+json",
          ),
        ),
    );
    await expect(apiRequest("/cart/v1", { method: "POST" })).rejects.toMatchObject({
      status: 400,
      message: "Out of stock.",
    });
  });

  it("reads hint, field errors and traceId from the problem shape", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          400,
          {
            status: 400,
            title: "Validation failed",
            detail: "Account not created",
            hint: "The email may already be used, or the password is too weak.",
            errors: {
              Email: ["The email field is required."],
              "Address.PhoneNo": ["Invalid phone."],
            },
            traceId: "00-abc-00",
          },
          "application/problem+json",
        ),
      ),
    );
    const error = (await apiRequest("/Auth/admin-create", { method: "POST", body: {} }).catch(
      (e) => e,
    )) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe("Account not created");
    expect(error.hint).toBe("The email may already be used, or the password is too weak.");
    expect(fieldErrorsFor(error, "email")).toEqual(["The email field is required."]);
    expect(fieldErrorsFor(error, "phoneNo")).toEqual(["Invalid phone."]);
    expect(unmatchedFieldErrors(error, ["email"])).toEqual(["Invalid phone."]);
    expect(errorDetails(error).reference).toBeUndefined();
  });

  it("uses a generic message and shows the traceId for a 500", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(500, {
          status: 500,
          title: "Error",
          detail: "NullReferenceException",
          traceId: "00-xyz-00",
        }),
      ),
    );
    const error = await apiRequest("/orders", { method: "POST", body: {} }).catch((e) => e);
    const details = errorDetails(error);
    expect(details.message).toMatch(/contact support/);
    expect(details.reference).toBe("Reference: 00-xyz-00");
  });

  it("uses Retry-After in the 429 message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 429, title: "Too many requests" }), {
          status: 429,
          headers: { "content-type": "application/problem+json", "Retry-After": "42" },
        }),
      ),
    );
    await expect(apiRequest("/Auth/sign-in", { method: "POST", body: {} })).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 42,
      message: "Too many attempts. Please wait 42 seconds and try again.",
    });
  });

  it("parses Retry-After as seconds or an HTTP date", () => {
    expect(parseRetryAfter("7")).toBe(7);
    expect(parseRetryAfter(new Date(10_000 + 5_000).toUTCString(), 10_000)).toBe(5);
    expect(parseRetryAfter(null)).toBeUndefined();
  });

  it("reports a 409 so the data on screen can be reloaded", async () => {
    const listener = vi.fn();
    setConflictListener(listener);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(409, { status: 409, title: "Conflict", detail: "Only 2 left in stock." }),
        ),
    );
    await expect(apiRequest("/cart/v1", { method: "POST" })).rejects.toMatchObject({
      status: 409,
      message: "Only 2 left in stock.",
    });
    expect(listener).toHaveBeenCalledWith("/cart/v1");
    setConflictListener(null);
  });

  it.each(["/Auth/sign-in", "/Auth/sign-up", "/Auth/admin-create"])(
    "shows a 401 from %s on the form: no refresh, no sign-out redirect",
    async (path) => {
      const listener = vi.fn();
      setUnauthorizedListener(listener);
      const fetchMock = vi.fn().mockResolvedValue(
        jsonResponse(401, {
          status: 401,
          title: "Unauthorized",
          detail: "Wrong email or password.",
        }),
      );
      vi.stubGlobal("fetch", fetchMock);
      await expect(apiRequest(path, { method: "POST", body: {} })).rejects.toMatchObject({
        status: 401,
        message: "Wrong email or password.",
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(listener).not.toHaveBeenCalled();
    },
  );

  it("refreshes the session once on 401 and retries the call", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(401, undefined))
      .mockResolvedValueOnce(jsonResponse(200, {}))
      .mockResolvedValueOnce(jsonResponse(200, [{ id: "o1" }]));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiRequest("/orders")).resolves.toEqual([{ id: "o1" }]);
    const [refreshUrl, refreshInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(refreshUrl).toBe(`${API_BASE_URL}/Auth/token-generate`);
    expect(refreshInit.method).toBe("POST");
    expect(refreshInit.body).toBe("{}");
  });

  it("reports an unrecoverable 401 to the session listener", async () => {
    const listener = vi.fn();
    setUnauthorizedListener(listener);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(401, undefined))
        .mockResolvedValueOnce(jsonResponse(401, undefined)),
    );
    await expect(apiRequest("/orders")).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenCalledWith("/orders");
  });

  it("builds query strings without empty values", () => {
    expect(buildUrl("/orders", { page: 2, status: undefined })).toBe(
      `${API_BASE_URL}/orders?page=2`,
    );
  });

  it("reads paged lists until an empty page", async () => {
    const pages: Record<number, { id: string }[]> = { 1: [{ id: "a" }], 2: [{ id: "b" }], 3: [] };
    const fetchPage = vi.fn((page: number) => Promise.resolve(pages[page] ?? []));
    await expect(fetchAllPages(fetchPage)).resolves.toEqual([{ id: "a" }, { id: "b" }]);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });
});
