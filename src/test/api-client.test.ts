import { afterEach, describe, expect, it, vi } from "vitest";
import {
  apiRequest,
  ApiError,
  buildUrl,
  fetchAllPages,
  setUnauthorizedListener,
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

  it("turns ProblemDetails into an ApiError with the detail as message", async () => {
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

  it("joins identity errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(400, [
          { code: "DuplicateEmail", description: "Email is taken." },
          { code: "PasswordTooShort", description: "Password is too short." },
        ]),
      ),
    );
    const error = (await apiRequest("/Auth/sign-up", { method: "POST", body: {} }).catch(
      (e) => e,
    )) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.errors).toEqual(["Email is taken.", "Password is too short."]);
  });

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

  it("does not try to refresh a failed sign-in", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(401, undefined));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiRequest("/Auth/sign-in", { method: "POST", body: {} })).rejects.toMatchObject({
      status: 401,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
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
