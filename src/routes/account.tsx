import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StoreFooter, StoreHeader } from "@/components/StoreHeader";
import { FieldError, FormError } from "@/components/ErrorText";
import { isValidEmail, PASSWORD_RULES, passwordProblem } from "@/lib/accounts";
import { authApi } from "@/lib/api/endpoints";
import {
  displayName,
  isAdmin,
  resetSessionData,
  signInAndLoadSession,
  useMe,
  useMyOrders,
} from "@/lib/api/queries";
import type { MeResponse } from "@/lib/api/types";
import { formatMoney as money, orderDate, shortId } from "@/lib/catalog";
import { buildSignInRequest, buildUserAddRequest } from "@/lib/contracts";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "Client Account — Anzar's" },
      {
        name: "description",
        content: "Sign in or create your Anzar's client account to follow your orders.",
      },
      { property: "og:title", content: "Client Account — Anzar's" },
      {
        property: "og:description",
        content: "Your private Anzar's client account and order history.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

function AccountPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const meQuery = useMe();
  const me = meQuery.data;
  const ordersQuery = useMyOrders(Boolean(me));
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice("");
    if (!isValidEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (mode === "register") {
      const request = buildUserAddRequest({
        firstName,
        lastName,
        email,
        password,
        confirmPassword,
      });
      if (!request.firstName || !request.lastName) {
        setError("Enter your first and last name.");
        return;
      }
      const problem = passwordProblem(password);
      if (problem) {
        setError(problem);
        return;
      }
      if (password !== confirmPassword) {
        setError("Your passwords don't match.");
        return;
      }
    }
    setBusy(true);
    try {
      if (mode === "register") {
        await authApi.signUp(
          buildUserAddRequest({ firstName, lastName, email, password, confirmPassword }),
        );
      }
      let signedIn: MeResponse;
      try {
        signedIn = await signInAndLoadSession(queryClient, buildSignInRequest(email, password));
      } catch (signInError) {
        if (mode === "register") {
          // The account exists; signing in may need a confirmed email first.
          setMode("signin");
          setNotice("Your account was created.");
          setError(signInError);
          return;
        }
        throw signInError;
      }
      setPassword("");
      setConfirmPassword("");
      // One sign-in for both: an Admin goes straight to the atelier.
      if (isAdmin(signedIn)) await navigate({ to: "/admin" });
    } catch (submitError) {
      setError(submitError);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await authApi.signOut();
    } catch {
      /* the local signed-in state is cleared either way */
    } finally {
      await resetSessionData(queryClient, null);
      setSigningOut(false);
    }
  }

  const orders = ordersQuery.data ?? [];

  return (
    <div className="store-shell">
      <StoreHeader />
      <main className="account-main">
        <Link to="/" className="back-link">
          <ArrowLeft /> All collections
        </Link>
        {meQuery.isLoading ? null : meQuery.error ? (
          <section className="account-auth">
            <FormError error={meQuery.error} fallback="We couldn't check your account." />
            <Button variant="outline" className="mt-4" onClick={() => void meQuery.refetch()}>
              Try again
            </Button>
          </section>
        ) : me ? (
          <section className="account-dashboard">
            <div className="account-dashboard__head">
              <div>
                <p className="eyebrow">PRIVATE CLIENT</p>
                <h1>Welcome, {displayName(me).split(" ")[0]}.</h1>
                <p className="account-sub">{me.email}</p>
              </div>
              <Button variant="outline" onClick={() => void signOut()} disabled={signingOut}>
                <LogOut /> Sign out
              </Button>
            </div>
            <p className="eyebrow mt-10">
              YOUR ORDERS · {ordersQuery.isLoading ? "…" : orders.length}
            </p>
            {ordersQuery.isLoading ? (
              <p className="account-empty">Gathering your orders…</p>
            ) : ordersQuery.error ? (
              <div className="account-empty">
                <FormError error={ordersQuery.error} fallback="Your orders couldn't be loaded." />
                <button className="mt-2 underline" onClick={() => void ordersQuery.refetch()}>
                  Try again
                </button>
              </div>
            ) : orders.length === 0 ? (
              <p className="account-empty">
                You haven't placed an order yet. <Link to="/">Discover the collections</Link>.
              </p>
            ) : (
              <div className="account-orders">
                {orders.map((order) => {
                  const date = orderDate(order);
                  return (
                    <div key={order.id} className="account-order">
                      <div>
                        <strong>{shortId(order.id)}</strong>
                        <small>
                          {[
                            date?.toLocaleDateString(),
                            order.payment
                              ? `${order.payment.paymentMethod ?? "Paystack"} · ${order.payment.status ?? ""}`
                              : order.deliveryMethod,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      </div>
                      <p>
                        {(order.items ?? [])
                          .map((item) => `${item.productName ?? "Piece"} × ${item.quantity}`)
                          .join(" · ")}
                      </p>
                      <div className="account-order__end">
                        <span className="status-pill">{order.status}</span>
                        <strong>{money(order.totalAmount)}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section className="account-auth">
            <p className="eyebrow">ANZAR'S CLIENT ACCOUNT</p>
            <h1>{mode === "signin" ? "Sign in" : "Create an account"}</h1>
            <p className="account-sub">
              {mode === "signin"
                ? "Follow your orders and check out faster."
                : "Join Anzar's to keep every order in one place."}
            </p>
            <div className="account-switch" role="tablist">
              <button
                role="tab"
                aria-selected={mode === "signin"}
                className={mode === "signin" ? "is-active" : ""}
                onClick={() => {
                  setMode("signin");
                  setError(null);
                  setNotice("");
                }}
              >
                Sign in
              </button>
              <button
                role="tab"
                aria-selected={mode === "register"}
                className={mode === "register" ? "is-active" : ""}
                onClick={() => {
                  setMode("register");
                  setError(null);
                  setNotice("");
                }}
              >
                Create account
              </button>
            </div>
            <form onSubmit={submit} className="space-y-4">
              {mode === "register" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="acc-first-name">First name</Label>
                    <Input
                      id="acc-first-name"
                      autoComplete="given-name"
                      required
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                    />
                    <FieldError error={error} name="firstName" />
                  </div>
                  <div>
                    <Label htmlFor="acc-last-name">Last name</Label>
                    <Input
                      id="acc-last-name"
                      autoComplete="family-name"
                      required
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                    />
                    <FieldError error={error} name="lastName" />
                  </div>
                </div>
              )}
              <div>
                <Label htmlFor="acc-email">Email address</Label>
                <Input
                  id="acc-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
                <FieldError error={error} name="email" />
              </div>
              <div>
                <Label htmlFor="acc-password">Password</Label>
                <Input
                  id="acc-password"
                  type="password"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <FieldError error={error} name="password" />
                {mode === "register" && (
                  <small className="text-xs text-muted-foreground">{PASSWORD_RULES}</small>
                )}
              </div>
              {mode === "register" && (
                <div>
                  <Label htmlFor="acc-confirm-password">Confirm password</Label>
                  <Input
                    id="acc-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                  <FieldError error={error} name="confirmPassword" />
                </div>
              )}
              {notice && <p className="text-sm text-foreground">{notice}</p>}
              <FormError
                error={error}
                fields={["firstName", "lastName", "email", "password", "confirmPassword"]}
              />
              <Button type="submit" className="w-full" disabled={busy}>
                {mode === "signin" ? "Sign in" : "Create account"}
              </Button>
            </form>
          </section>
        )}
      </main>
      <StoreFooter />
    </div>
  );
}
