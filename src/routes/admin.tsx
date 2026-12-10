import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  ClipboardList,
  FolderOpen,
  LayoutDashboard,
  Lock,
  Package,
  RotateCcw,
  Settings,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CollectionsPanel,
  CustomersPanel,
  OffersPanel,
  OrdersPanel,
  OverviewPanel,
  ProductsPanel,
  SettingsPanel,
  type AdminTab,
} from "@/components/admin/panels";
import { AdminsPanel } from "@/components/admin/AdminsPanel";
import { RefundsPanel } from "@/components/admin/RefundsPanel";
import { isValidEmail } from "@/lib/accounts";
import { FieldError, FormError } from "@/components/ErrorText";
import { AdminErrorComponent, SectionBoundary } from "@/components/ErrorScreen";
import { authApi } from "@/lib/api/endpoints";
import {
  displayName,
  isAdmin,
  resetSessionData,
  signInAndLoadSession,
  useAdminOrders,
  useMe,
} from "@/lib/api/queries";
import { buildSignInRequest } from "@/lib/contracts";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Atelier — Anzar's Store Management" },
      {
        name: "description",
        content:
          "Manage Anzar's products, orders, categories, customers, offers and store settings.",
      },
      { property: "og:title", content: "Atelier — Anzar's Store Management" },
      { property: "og:description", content: "The private Anzar's atelier for store management." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminGate,
  errorComponent: AdminErrorComponent,
});

const navItems: { value: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { value: "overview", label: "Overview", icon: LayoutDashboard },
  { value: "products", label: "Products & stock", icon: Package },
  { value: "orders", label: "Orders", icon: ClipboardList },
  { value: "refunds", label: "Refunds", icon: RotateCcw },
  { value: "categories", label: "Collections", icon: FolderOpen },
  { value: "customers", label: "Customers", icon: Users },
  { value: "admins", label: "Admins", icon: ShieldCheck },
  { value: "offers", label: "Offers & codes", icon: WalletCards },
  { value: "settings", label: "Store settings", icon: Settings },
];

/** The atelier opens for an account whose /Auth/me roles include Admin. */
function AdminGate() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const meQuery = useMe();
  const me = meQuery.data;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!isValidEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    try {
      // One sign-in for both: an Admin opens the atelier here, a client goes to their account.
      const signedIn = await signInAndLoadSession(queryClient, buildSignInRequest(email, password));
      setPassword("");
      if (!isAdmin(signedIn)) {
        toast.message("Signed in. The atelier is only for owner accounts.");
        await navigate({ to: "/account" });
      }
    } catch (signInError) {
      setError(signInError);
    } finally {
      setBusy(false);
    }
  }

  async function lock() {
    try {
      await authApi.signOut();
    } catch {
      /* the signed-in state is cleared either way */
    }
    await resetSessionData(queryClient, null);
  }

  if (meQuery.isLoading) return null;
  if (isAdmin(me)) return <AdminPage onLock={() => void lock()} adminName={displayName(me)} />;

  return (
    <div className="admin-gate">
      <form onSubmit={submit} className="admin-gate__card">
        <Link to="/" className="admin-brand">
          ANZAR'S<span>THE ATELIER</span>
        </Link>
        <h1>Owner sign in</h1>
        {me ? (
          <>
            <p>
              You're signed in as {me.email}, which doesn't have access to the atelier. Sign out to
              use the owner account.
            </p>
            <Button type="button" className="w-full" onClick={() => void lock()}>
              Sign out
            </Button>
          </>
        ) : (
          <>
            <p>Sign in with the owner account to manage the store.</p>
            {meQuery.error && (
              <FormError error={meQuery.error} fallback="We couldn't check your session." />
            )}
            <div className="admin-field">
              <Label htmlFor="owner-email">Email</Label>
              <Input
                id="owner-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <FieldError error={error} name="email" />
            </div>
            <div className="admin-field">
              <Label htmlFor="owner-pass">Password</Label>
              <Input
                id="owner-pass"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <FieldError error={error} name="password" />
            </div>
            <FormError error={error} fields={["email", "password"]} />
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Signing in…" : "Enter the atelier"}
            </Button>
          </>
        )}
        <Link to="/" className="admin-back-link">
          <ArrowLeft /> Return to storefront
        </Link>
      </form>
    </div>
  );
}

function AdminPage({ onLock, adminName }: { onLock: () => void; adminName: string }) {
  const [tab, setTab] = useState<AdminTab>("overview");
  const ordersQuery = useAdminOrders();
  const pending = (ordersQuery.data ?? []).filter((order) => order.status === "Pending").length;

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link to="/" className="admin-brand">
          ANZAR'S<span>THE ATELIER</span>
        </Link>
        <div className="admin-sidebar__rule" />
        <p className="eyebrow">MANAGEMENT</p>
        <nav className="admin-nav">
          {navItems.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              className={tab === value ? "admin-nav__item is-active" : "admin-nav__item"}
              onClick={() => setTab(value)}
            >
              <Icon />
              <span>{label}</span>
              {value === "orders" && pending > 0 && <small>{pending}</small>}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar__bottom">
          <span className="admin-live">
            <i /> LIVE STORE
          </span>
          <button className="admin-back-link" onClick={onLock}>
            <Lock /> Lock atelier
          </button>
          <Link to="/" className="admin-back-link">
            <ArrowLeft /> Return to storefront
          </Link>
        </div>
      </aside>
      <main className="admin-main">
        <div className="admin-topbar">
          <div>
            <p className="eyebrow">ANZAR'S · STORE MANAGEMENT</p>
            <h1>{navItems.find((item) => item.value === tab)?.label}</h1>
          </div>
          <div className="admin-topbar__right">
            <span className="admin-date">
              {new Date().toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </span>
            <span className="admin-avatar" title={adminName}>
              {adminName.charAt(0).toUpperCase() || "A"}
            </span>
          </div>
        </div>
        {/* A crash in one panel stays in that panel; key resets it when another tab opens. */}
        <SectionBoundary key={tab} name={`admin-${tab}`}>
          {tab === "overview" && <OverviewPanel onNavigate={setTab} />}
          {tab === "products" && <ProductsPanel />}
          {tab === "orders" && <OrdersPanel />}
          {tab === "refunds" && <RefundsPanel />}
          {tab === "categories" && <CollectionsPanel />}
          {tab === "customers" && <CustomersPanel />}
          {tab === "admins" && <AdminsPanel />}
          {tab === "offers" && <OffersPanel />}
          {tab === "settings" && <SettingsPanel />}
        </SectionBoundary>
      </main>
    </div>
  );
}
