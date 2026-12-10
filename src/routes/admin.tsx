import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Box,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  FolderOpen,
  LayoutDashboard,
  Package,
  Plus,
  Settings,
  Users,
  WalletCards,
  Lock,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStore } from "@/components/StoreProvider";
import { hashPassword, OWNER_KEY, OWNER_SESSION_KEY, passwordProblem } from "@/lib/accounts";
import {
  categoryImageFor,
  type Category,
  type Product,
  type ProductImage,
  type ProductVariant,
  type Promo,
} from "@/lib/store";
import {
  buildCategoryAddRequest,
  buildCouponAddRequest,
  buildImageAddRequest,
  buildProductAddRequest,
  buildStoreAddRequest,
  buildVariantAddRequest,
  type CouponAddRequest,
  type StoreAddRequest,
} from "@/lib/contracts";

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
});

const navItems = [
  { value: "overview", label: "Overview", icon: LayoutDashboard },
  { value: "products", label: "Products & stock", icon: Package },
  { value: "orders", label: "Orders", icon: ClipboardList },
  { value: "categories", label: "Collections", icon: FolderOpen },
  { value: "customers", label: "Customers", icon: Users },
  { value: "offers", label: "Offers & codes", icon: WalletCards },
  { value: "settings", label: "Store settings", icon: Settings },
];

function AdminGate() {
  const [state, setState] = useState<"loading" | "setup" | "locked" | "open">("loading");
  const [passcode, setPasscode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (window.sessionStorage.getItem(OWNER_SESSION_KEY) === "1") setState("open");
    else setState(window.localStorage.getItem(OWNER_KEY) ? "locked" : "setup");
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (state === "setup") {
      const problem = passwordProblem(passcode);
      if (problem) {
        setError(problem);
        return;
      }
      if (passcode !== confirm) {
        setError("The passcodes don't match.");
        return;
      }
      window.localStorage.setItem(OWNER_KEY, await hashPassword(passcode, "owner"));
    } else if (window.localStorage.getItem(OWNER_KEY) !== (await hashPassword(passcode, "owner"))) {
      setError("That passcode is incorrect.");
      return;
    }
    window.sessionStorage.setItem(OWNER_SESSION_KEY, "1");
    setState("open");
  }
  if (state === "open")
    return (
      <AdminPage
        onLock={() => {
          window.sessionStorage.removeItem(OWNER_SESSION_KEY);
          setPasscode("");
          setConfirm("");
          setState("locked");
        }}
      />
    );
  if (state === "loading") return null;
  return (
    <div className="admin-gate">
      <form onSubmit={submit} className="admin-gate__card">
        <Link to="/" className="admin-brand">
          ANZAR'S<span>THE ATELIER</span>
        </Link>
        <h1>{state === "setup" ? "Set your atelier passcode" : "Owner sign in"}</h1>
        <p>
          {state === "setup"
            ? "Choose a private passcode. It will be required each time the atelier is opened."
            : "Enter your passcode to manage the store."}
        </p>
        <div className="admin-field">
          <Label htmlFor="owner-pass">Passcode</Label>
          <Input
            id="owner-pass"
            type="password"
            autoComplete={state === "setup" ? "new-password" : "current-password"}
            required
            value={passcode}
            onChange={(event) => setPasscode(event.target.value)}
          />
        </div>
        {state === "setup" && (
          <div className="admin-field">
            <Label htmlFor="owner-confirm">Confirm passcode</Label>
            <Input
              id="owner-confirm"
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </div>
        )}
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full">
          {state === "setup" ? "Save and enter" : "Enter the atelier"}
        </Button>
        <Link to="/" className="admin-back-link">
          <ArrowLeft /> Return to storefront
        </Link>
      </form>
    </div>
  );
}

function AdminPage({ onLock }: { onLock: () => void }) {
  const { data, setData } = useStore();
  const [tab, setTab] = useState("overview");
  const [productDraft, setProductDraft] = useState<Partial<Product> | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [promoDraft, setPromoDraft] = useState<Partial<CouponAddRequest>>({
    discountType: "Percentage",
    discountValue: 10,
    MinOrderAmount: 0,
    maxDiscountAmount: 0,
    expiry: "2027-12-31",
  });
  const [couponCode, setCouponCode] = useState("");
  const [search, setSearch] = useState("");

  const revenue = data.orders.reduce((sum, order) => sum + order.total, 0);
  const avg = data.orders.length ? revenue / data.orders.length : 0;
  const activeProducts = data.products.filter((product) => !product.archived).length;
  const uniqueCustomers = useMemo(
    () =>
      Array.from(new Map(data.orders.map((order) => [order.email.toLowerCase(), order])).values()),
    [data.orders],
  );
  const filteredOrders = data.orders.filter((order) =>
    `${order.id} ${order.name} ${order.email}`.toLowerCase().includes(search.toLowerCase()),
  );
  const filteredProducts = data.products.filter((product) =>
    `${product.name} ${data.categories.find((category) => category.id === product.categoryId)?.name ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  function saveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !productDraft?.name ||
      !productDraft.categoryId ||
      Number(productDraft.price) <= 0 ||
      !Number.isFinite(Number(productDraft.wholeSalePrice))
    )
      return;
    const category = data.categories.find((item) => item.id === productDraft.categoryId);
    const request = buildProductAddRequest({
      Name: productDraft.name,
      Description: productDraft.description ?? "",
      unitPrice: Number(productDraft.price),
      wholeSalePrice: Number(productDraft.wholeSalePrice),
      categoryID: productDraft.categoryId,
    });
    const salePrice = productDraft.salePrice ? Number(productDraft.salePrice) : undefined;
    const product: Product = {
      id: productDraft.id ?? `product-${Date.now()}`,
      name: request.Name,
      categoryId: request.categoryID,
      description: request.Description,
      price: request.unitPrice,
      wholeSalePrice: request.wholeSalePrice,
      ...(salePrice ? { salePrice } : {}),
      stock: Math.max(0, Math.trunc(Number(productDraft.stock ?? 0))),
      volumeDiscount: Boolean(productDraft.volumeDiscount),
      image: productDraft.image ?? category?.image ?? categoryImageFor(request.categoryID),
      archived: Boolean(productDraft.archived),
    };
    setData((previous) => ({
      ...previous,
      products: productDraft.id
        ? previous.products.map((item) => (item.id === product.id ? product : item))
        : [product, ...previous.products],
    }));
    setProductDraft(null);
  }

  function addCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const request = buildCategoryAddRequest({
      Name: categoryName,
      Description: categoryDescription,
    });
    if (
      !request.Name ||
      data.categories.some((item) => item.name.toLowerCase() === request.Name.toLowerCase())
    )
      return;
    const category: Category = {
      id: `collection-${Date.now()}`,
      name: request.Name,
      description: request.Description,
      image: categoryImageFor("jewellery"),
    };
    setData((previous) => ({ ...previous, categories: [...previous.categories, category] }));
    setCategoryName("");
    setCategoryDescription("");
  }

  function addPromo(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const request = buildCouponAddRequest({
      discountType: promoDraft.discountType === "fixed" ? "fixed" : "Percentage",
      expiry: promoDraft.expiry ?? "",
      MinOrderAmount: Number(promoDraft.MinOrderAmount ?? 0),
      discountValue: Number(promoDraft.discountValue ?? 0),
      maxDiscountAmount: Number(promoDraft.maxDiscountAmount ?? 0),
    });
    const code = couponCode.trim().toUpperCase();
    if (
      !code ||
      request.discountValue <= 0 ||
      data.promos.some((item) => item.code.toLowerCase() === code.toLowerCase())
    )
      return;
    const promo: Promo = {
      id: `promo-${Date.now()}`,
      code,
      kind: request.discountType === "fixed" ? "fixed" : "percent",
      value: request.discountValue,
      usageLimit: 100,
      used: 0,
      expiresAt: request.expiry,
      active: true,
      minimumOrderAmount: request.MinOrderAmount,
      maximumDiscountAmount: request.maxDiscountAmount,
    };
    setData((previous) => ({ ...previous, promos: [promo, ...previous.promos] }));
    setPromoDraft({
      discountType: "Percentage",
      discountValue: 10,
      MinOrderAmount: 0,
      maxDiscountAmount: 0,
      expiry: "2027-12-31",
    });
    setCouponCode("");
  }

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
              onClick={() => {
                setTab(value);
                setSearch("");
              }}
            >
              <Icon />
              <span>{label}</span>
              {value === "orders" &&
                data.orders.filter((order) => order.status === "Pending").length > 0 && (
                  <small>{data.orders.filter((order) => order.status === "Pending").length}</small>
                )}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar__bottom">
          <span className="admin-live">
            <i /> LOCAL STORE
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
            <span className="admin-avatar">A</span>
          </div>
        </div>
        {tab === "overview" && (
          <section className="admin-content">
            <div className="admin-welcome">
              <div>
                <p className="eyebrow">YOUR ATELIER AT A GLANCE</p>
                <h2>Good day.</h2>
                <p>Here is the latest from Anzar's.</p>
              </div>
              <div className="admin-welcome__mark">A</div>
            </div>
            <div className="metric-grid">
              <Metric
                label="Gross revenue"
                value={currency(revenue, data.settings.currency)}
                note="All recorded orders"
                icon={<CircleDollarSign />}
                trend=""
              />
              <Metric
                label="Orders"
                value={String(data.orders.length).padStart(2, "0")}
                note={`${data.orders.filter((order) => order.status === "Pending").length} awaiting fulfillment`}
                icon={<ClipboardList />}
                trend=""
              />
              <Metric
                label="Average order"
                value={currency(avg, data.settings.currency)}
                note="Per completed order"
                icon={<ArrowUpRight />}
                trend=""
              />
              <Metric
                label="Active pieces"
                value={String(activeProducts).padStart(2, "0")}
                note={`${data.products.filter((product) => product.stock < 5 && !product.archived).length} low in stock`}
                icon={<Box />}
                trend=""
              />
            </div>
            <div className="admin-section-head">
              <div>
                <p className="eyebrow">FULFILLMENT</p>
                <h2>Recent orders</h2>
              </div>
              <Button variant="outline" onClick={() => setTab("orders")}>
                View all orders <ChevronRight />
              </Button>
            </div>
            <OrderTable
              orders={data.orders.slice(0, 5)}
              currency={data.settings.currency}
              onStatus={(id, status) =>
                setData((previous) => ({
                  ...previous,
                  orders: previous.orders.map((order) =>
                    order.id === id ? { ...order, status } : order,
                  ),
                }))
              }
            />
            <div className="admin-callouts">
              <button onClick={() => setTab("products")}>
                <Package />
                <span>
                  <strong>Manage your pieces</strong>
                  <small>Pricing, stock, and product details</small>
                </span>
                <ChevronRight />
              </button>
              <button onClick={() => setTab("settings")}>
                <Settings />
                <span>
                  <strong>Refine store settings</strong>
                  <small>Shipping, currency, and contact</small>
                </span>
                <ChevronRight />
              </button>
            </div>
          </section>
        )}
        {tab === "products" && (
          <section className="admin-content">
            <div className="admin-section-head">
              <div>
                <p className="eyebrow">CATALOGUE · {activeProducts} ACTIVE</p>
                <h2>Products & inventory</h2>
              </div>
              <Button
                onClick={() => {
                  const firstCategory = data.categories[0];
                  if (firstCategory)
                    setProductDraft({
                      categoryId: firstCategory.id,
                      stock: 0,
                      wholeSalePrice: 0,
                      volumeDiscount: false,
                    });
                }}
              >
                <Plus /> Add product
              </Button>
            </div>
            <div className="admin-toolbar">
              <Input
                aria-label="Search products"
                placeholder="Search pieces or collections"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <span>{filteredProducts.length} pieces</span>
            </div>
            {productDraft && (
              <form onSubmit={saveProduct} className="admin-form">
                <div className="admin-form__heading">
                  <div>
                    <p className="eyebrow">{productDraft.id ? "EDIT PIECE" : "NEW PIECE"}</p>
                    <h3>{productDraft.id ? "Update product" : "Add a product"}</h3>
                  </div>
                  <Button type="button" variant="ghost" onClick={() => setProductDraft(null)}>
                    Cancel
                  </Button>
                </div>
                <div className="admin-form__grid">
                  <Field label="Product name">
                    <Input
                      required
                      value={productDraft.name ?? ""}
                      onChange={(event) =>
                        setProductDraft({ ...productDraft, name: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Collection">
                    <select
                      required
                      value={productDraft.categoryId ?? ""}
                      onChange={(event) => {
                        const image = data.categories.find(
                          (item) => item.id === event.target.value,
                        )?.image;
                        setProductDraft({
                          ...productDraft,
                          categoryId: event.target.value,
                          ...(image ? { image } : {}),
                        });
                      }}
                    >
                      {data.categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Regular price">
                    <Input
                      required
                      min="0.01"
                      step="0.01"
                      type="number"
                      value={productDraft.price ?? ""}
                      onChange={(event) =>
                        setProductDraft({ ...productDraft, price: Number(event.target.value) })
                      }
                    />
                  </Field>
                  <Field label="Wholesale price">
                    <Input
                      required
                      min="0"
                      step="0.01"
                      type="number"
                      value={productDraft.wholeSalePrice ?? 0}
                      onChange={(event) =>
                        setProductDraft({
                          ...productDraft,
                          wholeSalePrice: Number(event.target.value),
                        })
                      }
                    />
                  </Field>
                  <Field label="Sale price (optional)">
                    <Input
                      min="0.01"
                      step="0.01"
                      type="number"
                      value={productDraft.salePrice ?? ""}
                      onChange={(event) => {
                        const salePrice = event.target.value
                          ? Number(event.target.value)
                          : undefined;
                        setProductDraft((previous) => {
                          const { salePrice: _salePrice, ...rest } = previous ?? {};
                          return salePrice ? { ...rest, salePrice } : rest;
                        });
                      }}
                    />
                  </Field>
                  <Field label="Stock quantity">
                    <Input
                      required
                      min="0"
                      type="number"
                      value={productDraft.stock ?? 0}
                      onChange={(event) =>
                        setProductDraft({ ...productDraft, stock: Number(event.target.value) })
                      }
                    />
                  </Field>
                  <Field label="Description">
                    <Input
                      value={productDraft.description ?? ""}
                      onChange={(event) =>
                        setProductDraft({ ...productDraft, description: event.target.value })
                      }
                    />
                  </Field>
                </div>
                <label className="admin-check">
                  <input
                    type="checkbox"
                    checked={Boolean(productDraft.volumeDiscount)}
                    onChange={(event) =>
                      setProductDraft({ ...productDraft, volumeDiscount: event.target.checked })
                    }
                  />
                  <span>Offer automatic volume discount at 10+ pieces</span>
                </label>
                <label className="admin-check">
                  <input
                    type="checkbox"
                    checked={Boolean(productDraft.archived)}
                    onChange={(event) =>
                      setProductDraft({ ...productDraft, archived: event.target.checked })
                    }
                  />
                  <span>Archive this product</span>
                </label>
                <Button type="submit">
                  Save product <Check />
                </Button>
              </form>
            )}
            <CatalogRelationshipForms />
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Piece</th>
                    <th>Collection</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Availability</th>
                    <th>Manage</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <div className="admin-product-cell">
                          <img src={product.image} alt="" />
                          <span>
                            <strong>{product.name}</strong>
                            <small>
                              {product.volumeDiscount ? "10+ tier eligible" : "Standard pricing"}
                            </small>
                          </span>
                        </div>
                      </td>
                      <td>
                        {data.categories.find((item) => item.id === product.categoryId)?.name ??
                          "—"}
                      </td>
                      <td>
                        {currency(product.salePrice ?? product.price, data.settings.currency)}
                        {product.salePrice && (
                          <del className="admin-old-price">
                            {currency(product.price, data.settings.currency)}
                          </del>
                        )}
                      </td>
                      <td>{product.stock}</td>
                      <td>
                        <span
                          className={
                            product.archived
                              ? "table-status is-muted"
                              : product.stock < 5
                                ? "table-status is-low"
                                : "table-status is-good"
                          }
                        >
                          {product.archived
                            ? "Archived"
                            : product.stock < 5
                              ? "Low stock"
                              : "In stock"}
                        </span>
                      </td>
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setProductDraft({ ...product })}
                        >
                          Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {tab === "orders" && (
          <section className="admin-content">
            <div className="admin-section-head">
              <div>
                <p className="eyebrow">FULFILLMENT · {data.orders.length} TOTAL</p>
                <h2>Orders</h2>
              </div>
            </div>
            <div className="admin-toolbar">
              <Input
                aria-label="Search orders"
                placeholder="Search order, customer, or email"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <span>{filteredOrders.length} orders</span>
            </div>
            <OrderTable
              orders={filteredOrders}
              currency={data.settings.currency}
              onStatus={(id, status) =>
                setData((previous) => ({
                  ...previous,
                  orders: previous.orders.map((order) =>
                    order.id === id ? { ...order, status } : order,
                  ),
                }))
              }
            />
          </section>
        )}
        {tab === "categories" && (
          <section className="admin-content">
            <div className="admin-section-head">
              <div>
                <p className="eyebrow">THE COLLECTIONS</p>
                <h2>Organize your collections</h2>
              </div>
            </div>
            <form className="admin-inline-form" onSubmit={addCategory}>
              <Field label="Collection name">
                <Input
                  placeholder="e.g. The Objects Collection"
                  value={categoryName}
                  onChange={(event) => setCategoryName(event.target.value)}
                  required
                />
              </Field>
              <Field label="Description">
                <Input
                  value={categoryDescription}
                  onChange={(event) => setCategoryDescription(event.target.value)}
                  required
                />
              </Field>
              <Button type="submit">
                <Plus /> Add collection
              </Button>
            </form>
            <div className="collection-admin-list">
              {data.categories.map((category, index) => (
                <div className="collection-admin-row" key={category.id}>
                  <span className="collection-admin-number">0{index + 1}</span>
                  <img src={category.image} alt="" />
                  <div>
                    <strong>{category.name}</strong>
                    <small>
                      {
                        data.products.filter(
                          (product) => product.categoryId === category.id && !product.archived,
                        ).length
                      }{" "}
                      active pieces
                    </small>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (data.categories.length <= 1) return;
                      setData((previous) => ({
                        ...previous,
                        categories: previous.categories.filter((item) => item.id !== category.id),
                      }));
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
            <p className="admin-help">
              Removing a collection does not delete its products. Products remain in your catalogue
              but will need a collection before they can be listed.
            </p>
          </section>
        )}
        {tab === "customers" && (
          <section className="admin-content">
            <div className="admin-section-head">
              <div>
                <p className="eyebrow">CUSTOMER RELATIONSHIPS</p>
                <h2>Customers</h2>
              </div>
              <span className="customer-count">{uniqueCustomers.length} customers</span>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Orders</th>
                    <th>Lifetime value</th>
                    <th>Most recent</th>
                  </tr>
                </thead>
                <tbody>
                  {uniqueCustomers.map((customer) => {
                    const orders = data.orders.filter(
                      (order) => order.email.toLowerCase() === customer.email.toLowerCase(),
                    );
                    return (
                      <tr key={customer.email}>
                        <td>
                          <div>
                            <strong>{customer.name}</strong>
                            <small className="table-subline">{customer.email}</small>
                          </div>
                        </td>
                        <td>{orders.length}</td>
                        <td>
                          {currency(
                            orders.reduce((sum, order) => sum + order.total, 0),
                            data.settings.currency,
                          )}
                        </td>
                        <td>
                          {new Date(
                            orders[0]?.createdAt ?? customer.createdAt,
                          ).toLocaleDateString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {uniqueCustomers.length === 0 && (
                <p className="admin-empty">
                  Customer records will appear here after the first order.
                </p>
              )}
            </div>
          </section>
        )}
        {tab === "offers" && (
          <section className="admin-content">
            <div className="admin-section-head">
              <div>
                <p className="eyebrow">PRIVATE OFFERS</p>
                <h2>Discount codes</h2>
              </div>
            </div>
            <form className="admin-form" onSubmit={addPromo}>
              <p className="eyebrow">CREATE A CODE</p>
              <div className="admin-form__grid">
                <Field label="Code">
                  <Input
                    required
                    placeholder="AUTUMN15"
                    value={couponCode}
                    onChange={(event) => setCouponCode(event.target.value)}
                  />
                </Field>
                <Field label="Discount type">
                  <select
                    value={promoDraft.discountType ?? "Percentage"}
                    onChange={(event) =>
                      setPromoDraft({
                        ...promoDraft,
                        discountType: event.target.value as CouponAddRequest["discountType"],
                      })
                    }
                  >
                    <option value="Percentage">Percentage</option>
                    <option value="fixed">Fixed amount</option>
                  </select>
                </Field>
                <Field
                  label={promoDraft.discountType === "fixed" ? "Discount value" : "Percentage off"}
                >
                  <Input
                    required
                    min="0.01"
                    step="0.01"
                    type="number"
                    value={promoDraft.discountValue ?? ""}
                    onChange={(event) =>
                      setPromoDraft({ ...promoDraft, discountValue: Number(event.target.value) })
                    }
                  />
                </Field>
                <Field label="Minimum order amount">
                  <Input
                    required
                    min="0"
                    step="0.01"
                    type="number"
                    value={promoDraft.MinOrderAmount ?? 0}
                    onChange={(event) =>
                      setPromoDraft({ ...promoDraft, MinOrderAmount: Number(event.target.value) })
                    }
                  />
                </Field>
                <Field label="Maximum discount amount">
                  <Input
                    required
                    min="0"
                    step="0.01"
                    type="number"
                    value={promoDraft.maxDiscountAmount ?? 0}
                    onChange={(event) =>
                      setPromoDraft({
                        ...promoDraft,
                        maxDiscountAmount: Number(event.target.value),
                      })
                    }
                  />
                </Field>
                <Field label="Expiry">
                  <Input
                    required
                    type="date"
                    value={promoDraft.expiry ?? ""}
                    onChange={(event) =>
                      setPromoDraft({ ...promoDraft, expiry: event.target.value })
                    }
                  />
                </Field>
              </div>
              <Button type="submit">
                <Plus /> Create code
              </Button>
            </form>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Offer</th>
                    <th>Used</th>
                    <th>Expires</th>
                    <th>Status</th>
                    <th>Manage</th>
                  </tr>
                </thead>
                <tbody>
                  {data.promos.map((promo) => (
                    <tr key={promo.id}>
                      <td>
                        <strong className="promo-code">{promo.code}</strong>
                      </td>
                      <td>
                        {promo.kind === "percent"
                          ? `${promo.value}% off`
                          : `${currency(promo.value, data.settings.currency)} off`}
                      </td>
                      <td>
                        {promo.used} / {promo.usageLimit}
                      </td>
                      <td>{promo.expiresAt || "No expiry"}</td>
                      <td>
                        <span
                          className={
                            promo.active ? "table-status is-good" : "table-status is-muted"
                          }
                        >
                          {promo.active ? "Active" : "Paused"}
                        </span>
                      </td>
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setData((previous) => ({
                              ...previous,
                              promos: previous.promos.map((item) =>
                                item.id === promo.id ? { ...item, active: !item.active } : item,
                              ),
                            }))
                          }
                        >
                          {promo.active ? "Pause" : "Activate"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {tab === "settings" && <SettingsPanel />}
      </main>
    </div>
  );
}

function CatalogRelationshipForms() {
  const { data, setData } = useStore();
  const [variantProductID, setVariantProductID] = useState("");
  const [variantSize, setVariantSize] = useState("");
  const [variantColor, setVariantColor] = useState("");
  const [variantStock, setVariantStock] = useState(0);
  const [imageProductID, setImageProductID] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePrimary, setImagePrimary] = useState(false);
  const [imageError, setImageError] = useState("");
  const variantProduct = variantProductID || data.products[0]?.id || "";
  const imageProduct = imageProductID || data.products[0]?.id || "";

  function addVariant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!variantProduct || !variantSize.trim() || !variantColor.trim()) return;
    const request = buildVariantAddRequest(variantProduct, variantSize, variantColor, variantStock);
    const variant: ProductVariant = { id: `variant-${Date.now()}`, ...request };
    setData((previous) => ({ ...previous, variants: [...previous.variants, variant] }));
    setVariantSize("");
    setVariantColor("");
    setVariantStock(0);
  }

  async function addImage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!imageProduct || !imageFile) return;
    setImageError("");
    try {
      const request = buildImageAddRequest(imageProduct, imageFile, imagePrimary);
      const src = await readImageDataUrl(request.image);
      const image: ProductImage = {
        id: `image-${Date.now()}`,
        productID: request.productID,
        src,
        fileName: request.image.name,
        isPrimary: request.isPrimary,
      };
      setData((previous) => ({
        ...previous,
        images: [...previous.images, image],
        products: request.isPrimary
          ? previous.products.map((product) =>
              product.id === request.productID ? { ...product, image: src } : product,
            )
          : previous.products,
      }));
      setImageFile(null);
      setImagePrimary(false);
      event.currentTarget.reset();
    } catch {
      setImageError("That image could not be saved in this browser. Try a smaller image.");
    }
  }

  return (
    <div className="catalog-relation-grid">
      <form className="admin-form" onSubmit={addVariant}>
        <p className="eyebrow">ADD VARIANT</p>
        <div className="admin-form__grid">
          <Field label="Product">
            <select
              required
              value={variantProduct}
              onChange={(event) => setVariantProductID(event.target.value)}
            >
              {data.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Size">
            <Input
              required
              value={variantSize}
              onChange={(event) => setVariantSize(event.target.value)}
            />
          </Field>
          <Field label="Color">
            <Input
              required
              value={variantColor}
              onChange={(event) => setVariantColor(event.target.value)}
            />
          </Field>
          <Field label="Stock quantity">
            <Input
              required
              type="number"
              min="0"
              step="1"
              value={variantStock}
              onChange={(event) =>
                setVariantStock(Math.max(0, Math.trunc(Number(event.target.value))))
              }
            />
          </Field>
        </div>
        <Button type="submit" disabled={!data.products.length}>
          <Plus /> Add variant
        </Button>
        <p className="admin-help">The selected product is attached automatically.</p>
      </form>
      <form className="admin-form" onSubmit={addImage}>
        <p className="eyebrow">ADD PRODUCT IMAGE</p>
        <div className="admin-form__grid">
          <Field label="Product">
            <select
              required
              value={imageProduct}
              onChange={(event) => setImageProductID(event.target.value)}
            >
              {data.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Image file">
            <Input
              required
              type="file"
              accept="image/*"
              onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
            />
          </Field>
        </div>
        <label className="admin-check">
          <input
            type="checkbox"
            checked={imagePrimary}
            onChange={(event) => setImagePrimary(event.target.checked)}
          />
          <span>Use as primary product image</span>
        </label>
        {imageError && (
          <p className="text-sm text-destructive" role="alert">
            {imageError}
          </p>
        )}
        <Button type="submit" disabled={!data.products.length || !imageFile}>
          <Plus /> Add image
        </Button>
        <p className="admin-help">
          The selected product is attached automatically. Smaller image files save best in this
          browser.
        </p>
      </form>
    </div>
  );
}

function readImageDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Image data is unavailable."));
    reader.onerror = () => reject(reader.error ?? new Error("Image could not be read."));
    reader.readAsDataURL(file);
  });
}

function SettingsPanel() {
  const { data, setData } = useStore();
  function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const request = buildStoreAddRequest({
      storeName: String(form.get("storeName") ?? ""),
      email: String(form.get("email") ?? ""),
      phoneNo: String(form.get("phoneNo") ?? ""),
      country: String(form.get("country") ?? ""),
      city: String(form.get("city") ?? ""),
      shippingWithinCity: Number(form.get("shippingWithinCity")),
      shippingWithinCountry: Number(form.get("shippingWithinCountry")),
      shippingOutsideCountry: Number(form.get("shippingOutsideCountry")),
    });
    setData((previous) => ({
      ...previous,
      settings: { ...request, currency: previous.settings.currency },
    }));
  }
  return (
    <section className="admin-content">
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">THE HOUSE</p>
          <h2>Store settings</h2>
        </div>
      </div>
      <form className="admin-form settings-form" onSubmit={saveSettings}>
        <div className="admin-form__grid">
          <Field label="Store name">
            <Input
              name="storeName"
              defaultValue={data.settings.storeName}
              maxLength={100}
              required
            />
          </Field>
          <Field label="Email">
            <Input
              name="email"
              type="email"
              defaultValue={data.settings.email}
              maxLength={256}
              required
            />
          </Field>
          <Field label="Phone number">
            <Input
              name="phoneNo"
              type="tel"
              defaultValue={data.settings.phoneNo}
              maxLength={16}
              required
            />
          </Field>
          <Field label="Country">
            <Input name="country" defaultValue={data.settings.country} maxLength={50} required />
          </Field>
          <Field label="City">
            <Input name="city" defaultValue={data.settings.city} maxLength={50} required />
          </Field>
          <Field label="Shipping within city">
            <Input
              name="shippingWithinCity"
              type="number"
              min="0"
              step="0.01"
              defaultValue={data.settings.shippingWithinCity}
              required
            />
          </Field>
          <Field label="Shipping within country">
            <Input
              name="shippingWithinCountry"
              type="number"
              min="0"
              step="0.01"
              defaultValue={data.settings.shippingWithinCountry}
              required
            />
          </Field>
          <Field label="Shipping outside country">
            <Input
              name="shippingOutsideCountry"
              type="number"
              min="0"
              step="0.01"
              defaultValue={data.settings.shippingOutsideCountry}
              required
            />
          </Field>
        </div>
        <Button type="submit">
          <Check /> Save store settings
        </Button>
      </form>
      <div className="local-note">
        <Settings />
        <p>
          <strong>Local-first store</strong>
          <br />
          Catalog, inventory, customer orders, discount codes, and settings live in this browser
          only. The atelier passcode keeps casual visitors out on this device, but it is not a
          server-side lock.
        </p>
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="admin-field">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Metric({
  label,
  value,
  note,
  icon,
  trend,
}: {
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
  trend: string;
}) {
  return (
    <div className="metric">
      <div className="metric__top">
        <span>{label}</span>
        <span className="metric__icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <p>
        {trend ? (
          <>
            <ArrowDownRight />
            {trend}
          </>
        ) : (
          note
        )}
      </p>
    </div>
  );
}

function OrderTable({
  orders,
  currency: currencyCode,
  onStatus,
}: {
  orders: ReturnType<typeof useStore>["data"]["orders"];
  currency: string;
  onStatus: (id: string, status: "Pending" | "Processing" | "Shipped" | "Delivered") => void;
}) {
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Date</th>
            <th>Total</th>
            <th>Payment</th>
            <th>Status</th>
            <th>Update status</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td>
                <strong>{order.id}</strong>
                <small className="table-subline">{order.items.length} line items</small>
              </td>
              <td>
                <strong>{order.name}</strong>
                <a
                  className="table-subline table-mail"
                  href={`mailto:${order.email}?subject=${encodeURIComponent(`Anzar's order ${order.id}`)}`}
                >
                  <Mail /> {order.email}
                </a>
              </td>
              <td>{new Date(order.createdAt).toLocaleDateString()}</td>
              <td>{currency(order.total, currencyCode)}</td>
              <td>{order.payment}</td>
              <td>
                <span className={`table-status is-${order.status.toLowerCase()}`}>
                  {order.status}
                </span>
              </td>
              <td>
                <select
                  aria-label={`Update ${order.id} status`}
                  value={order.status}
                  onChange={(event) =>
                    onStatus(
                      order.id,
                      event.target.value as "Pending" | "Processing" | "Shipped" | "Delivered",
                    )
                  }
                >
                  <option>Pending</option>
                  <option>Processing</option>
                  <option>Shipped</option>
                  <option>Delivered</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {orders.length === 0 && <p className="admin-empty">Your first order will appear here.</p>}
    </div>
  );
}

function currency(amount: number, currencyCode: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(0)}`;
  }
}
