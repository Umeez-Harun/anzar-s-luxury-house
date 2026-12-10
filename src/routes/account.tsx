import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StoreFooter, StoreHeader } from "@/components/StoreHeader";
import { useStore } from "@/components/StoreProvider";
import { currentAccount, registerAccount, signIn, signOut, type Account } from "@/lib/accounts";
import { buildSignInRequest } from "@/lib/contracts";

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

const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(
    amount,
  );

function AccountPage() {
  const { data } = useStore();
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sync = () => setAccount(currentAccount());
    sync();
    setReady(true);
    window.addEventListener("anzars:session", sync);
    return () => window.removeEventListener("anzars:session", sync);
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result =
      mode === "register"
        ? await registerAccount({ firstName, lastName, email, password, confirmPassword })
        : await signIn(buildSignInRequest(email, password));
    setBusy(false);
    if (typeof result === "string") {
      setError(result);
      return;
    }
    setPassword("");
    setConfirmPassword("");
  }

  const orders = account
    ? data.orders.filter(
        (order) => order.accountId === account.id || order.email.toLowerCase() === account.email,
      )
    : [];

  return (
    <div className="store-shell">
      <StoreHeader />
      <main className="account-main">
        <Link to="/" className="back-link">
          <ArrowLeft /> All collections
        </Link>
        {!ready ? null : account ? (
          <section className="account-dashboard">
            <div className="account-dashboard__head">
              <div>
                <p className="eyebrow">PRIVATE CLIENT</p>
                <h1>Welcome, {account.name.split(" ")[0]}.</h1>
                <p className="account-sub">{account.email}</p>
              </div>
              <Button variant="outline" onClick={signOut}>
                <LogOut /> Sign out
              </Button>
            </div>
            <p className="eyebrow mt-10">YOUR ORDERS · {orders.length}</p>
            {orders.length === 0 ? (
              <p className="account-empty">
                You haven't placed an order yet. <Link to="/">Discover the collections</Link>.
              </p>
            ) : (
              <div className="account-orders">
                {orders.map((order) => (
                  <div key={order.id} className="account-order">
                    <div>
                      <strong>{order.id}</strong>
                      <small>
                        {new Date(order.createdAt).toLocaleDateString()} · {order.payment}
                      </small>
                    </div>
                    <p>
                      {order.items.map((item) => `${item.name} × ${item.quantity}`).join(" · ")}
                    </p>
                    <div className="account-order__end">
                      <span className="status-pill">{order.status}</span>
                      <strong>{money(order.total, data.settings.currency)}</strong>
                    </div>
                  </div>
                ))}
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
                  setError("");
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
                  setError("");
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
                {mode === "register" && (
                  <small className="text-xs text-muted-foreground">
                    At least 8 characters, with a letter and a number.
                  </small>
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
                </div>
              )}
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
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
