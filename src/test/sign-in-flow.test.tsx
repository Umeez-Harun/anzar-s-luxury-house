import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  type AnyRouter,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Route as AccountRoute } from "@/routes/account";
import { Route as AdminRoute } from "@/routes/admin";
import type { MeResponse } from "@/lib/api/types";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() } }));

const COOKIE_MESSAGE =
  "Signed in, but your browser didn't keep the session. Allow cookies for this site and try again.";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/problem+json" },
  });

/**
 * A fake API. `meAfterSignIn` is what /Auth/me answers once sign-in succeeded: a user, or null
 * for a 401 (the browser didn't send the session cookie back).
 */
function stubApi(meAfterSignIn: MeResponse | null) {
  let signedIn = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url, "http://localhost").pathname.replace(/^.*\/api/, "");
      if (path === "/Auth/sign-in" && init?.method === "POST") {
        signedIn = true;
        return json(200, { email: "a@b.co", token: null, refreshToken: null, role: null });
      }
      if (path === "/Auth/me") {
        return signedIn && meAfterSignIn
          ? json(200, meAfterSignIn)
          : json(401, { status: 401, title: "Unauthorized" });
      }
      if (path === "/Auth/token-generate") return json(401, { status: 401, title: "Unauthorized" });
      if (path.startsWith("/cart")) return json(404, { status: 404, title: "Not found" });
      if (path === "/settings") return json(200, { shippingCharges: [] });
      return json(200, []);
    }),
  );
}

function renderAt(path: "/admin" | "/account") {
  const rootRoute = createRootRoute({ component: Outlet });
  const routeTree = rootRoute.addChildren([
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/admin",
      component: AdminRoute.options.component!,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/account",
      component: AccountRoute.options.component!,
    }),
    createRoute({ getParentRoute: () => rootRoute, path: "/", component: () => <p>Home</p> }),
  ]);
  const router: AnyRouter = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

async function signIn(emailLabel: string, passwordLabel: string, button: RegExp) {
  fireEvent.change(await screen.findByLabelText(emailLabel), { target: { value: "a@b.co" } });
  fireEvent.change(screen.getByLabelText(passwordLabel), { target: { value: "Atelier2026!" } });
  fireEvent.click(screen.getByRole("button", { name: button }));
}

const admin: MeResponse = { id: "1", email: "a@b.co", name: "Owner", roles: ["Admin"] };
const customer: MeResponse = { id: "2", email: "a@b.co", name: "Amina", roles: ["Customer"] };

afterEach(() => vi.unstubAllGlobals());

describe("sign-in when the browser drops the session cookie", () => {
  it("/admin says the session wasn't kept, never that the account has no access", async () => {
    stubApi(null);
    renderAt("/admin");
    await signIn("Email", "Password", /enter the atelier/i);
    expect(await screen.findByText(COOKIE_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText(/doesn't have access/i)).not.toBeInTheDocument();
  });

  it("/account says the session wasn't kept", async () => {
    stubApi(null);
    renderAt("/account");
    await signIn("Email address", "Password", /^sign in$/i);
    expect(await screen.findByText(COOKIE_MESSAGE)).toBeInTheDocument();
  });
});

describe("one sign-in, redirected by role", () => {
  it("a Customer signing in on /admin goes to their account page", async () => {
    stubApi(customer);
    const router = renderAt("/admin");
    await signIn("Email", "Password", /enter the atelier/i);
    await waitFor(() => expect(router.state.location.pathname).toBe("/account"));
  });

  it("an Admin signing in on /account goes to the atelier", async () => {
    stubApi(admin);
    const router = renderAt("/account");
    await signIn("Email address", "Password", /^sign in$/i);
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin"));
  });

  it("an Admin signing in on /admin stays in the atelier", async () => {
    stubApi(admin);
    const router = renderAt("/admin");
    await signIn("Email", "Password", /enter the atelier/i);
    expect(await screen.findByText(/overview/i, { selector: "button, a, span" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/admin");
  });
});
