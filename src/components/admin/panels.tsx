import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Box,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Package,
  Plus,
  Settings,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmAction, Field, LoadState, Metric } from "@/components/admin/shared";
import { FormError } from "@/components/ErrorText";
import { ProductFlow } from "@/components/admin/ProductFlow";
import { isApiError } from "@/lib/api/client";
import { toastError } from "@/lib/notify";
import { categoryApi, couponApi, orderApi, productApi, settingsApi } from "@/lib/api/endpoints";
import {
  invalidateCatalogue,
  queryKeys,
  useAdminOrders,
  useAllProducts,
  useCategories,
  useCoupons,
  useDeletedProducts,
  useSettings,
} from "@/lib/api/queries";
import {
  DiscountTypeValue,
  type CategoryResponse,
  type DiscountType,
  type OrderResponse,
  type ProductResponse,
} from "@/lib/api/types";
import {
  categoryImage,
  categoryName,
  couponLabel,
  effectivePrice,
  formatMoney as currency,
  isOnOffer,
  nextOrderStatus,
  orderDate,
  productImage,
  shortId,
  totalStock,
} from "@/lib/catalog";
import {
  buildCategoryAddRequest,
  buildCouponAddRequest,
  buildShippingChargesUpdateRequest,
  buildStoreAddRequest,
} from "@/lib/contracts";

export type AdminTab =
  | "overview"
  | "products"
  | "orders"
  | "refunds"
  | "categories"
  | "customers"
  | "admins"
  | "offers"
  | "settings";

function useCatalogue() {
  const categoriesQuery = useCategories();
  const categories = categoriesQuery.data ?? [];
  const products = useAllProducts(categories.map((category) => category.id));
  return { categoriesQuery, categories, products };
}

function imageFor(categories: CategoryResponse[], product: ProductResponse) {
  const index = categories.findIndex((category) => category.id === product.categoryID);
  return productImage(
    product,
    categoryImage(categories[index] ?? { imageUrl: null }, Math.max(0, index)),
  );
}

// ---------- Overview ----------

export function OverviewPanel({ onNavigate }: { onNavigate: (tab: AdminTab) => void }) {
  const ordersQuery = useAdminOrders();
  const { products } = useCatalogue();
  const orders = ordersQuery.data ?? [];
  const revenue = orders.reduce((sum, order) => sum + order.totalAmount, 0);
  const avg = orders.length ? revenue / orders.length : 0;
  const pending = orders.filter((order) => order.status === "Pending").length;
  const lowStock = products.data.filter((product) => totalStock(product) < 5).length;

  return (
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
          value={ordersQuery.isLoading ? "…" : currency(revenue)}
          note="All recorded orders"
          icon={<CircleDollarSign />}
          trend=""
        />
        <Metric
          label="Orders"
          value={ordersQuery.isLoading ? "…" : String(orders.length).padStart(2, "0")}
          note={`${pending} awaiting fulfillment`}
          icon={<ClipboardList />}
          trend=""
        />
        <Metric
          label="Average order"
          value={ordersQuery.isLoading ? "…" : currency(avg)}
          note="Per recorded order"
          icon={<ArrowUpRight />}
          trend=""
        />
        <Metric
          label="Active pieces"
          value={products.isLoading ? "…" : String(products.data.length).padStart(2, "0")}
          note={`${lowStock} low in stock`}
          icon={<Box />}
          trend=""
        />
      </div>
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">FULFILLMENT</p>
          <h2>Recent orders</h2>
        </div>
        <Button variant="outline" onClick={() => onNavigate("orders")}>
          View all orders <ChevronRight />
        </Button>
      </div>
      {ordersQuery.isLoading || ordersQuery.error ? (
        <LoadState
          loading={ordersQuery.isLoading}
          error={ordersQuery.error}
          onRetry={() => void ordersQuery.refetch()}
          loadingText="Loading orders…"
        />
      ) : (
        <OrderTable orders={orders.slice(0, 5)} />
      )}
      <div className="admin-callouts">
        <button onClick={() => onNavigate("products")}>
          <Package />
          <span>
            <strong>Manage your pieces</strong>
            <small>Pricing, stock, and product details</small>
          </span>
          <ChevronRight />
        </button>
        <button onClick={() => onNavigate("settings")}>
          <Settings />
          <span>
            <strong>Refine store settings</strong>
            <small>Shipping and contact</small>
          </span>
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}

// ---------- Products ----------

export function ProductsPanel() {
  const queryClient = useQueryClient();
  const { categoriesQuery, categories, products } = useCatalogue();
  const deletedQuery = useDeletedProducts();
  const [search, setSearch] = useState("");
  const [flow, setFlow] = useState<{ productID: string | null; archived: boolean } | null>(null);

  const deletedIDs = new Set((deletedQuery.data ?? []).map((product) => product.id));
  const rows = [
    ...products.data.filter((product) => !deletedIDs.has(product.id)),
    ...(deletedQuery.data ?? []),
  ];
  const filtered = rows.filter((product) =>
    `${product.name ?? ""} ${categoryName(categories.find((category) => category.id === product.categoryID))}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const activeCount = rows.length - deletedIDs.size;
  const loading = categoriesQuery.isLoading || products.isLoading || deletedQuery.isLoading;
  const error = categoriesQuery.error ?? products.error ?? deletedQuery.error;

  const restore = useMutation({
    mutationFn: (productID: string) => productApi.restore(productID),
    onSuccess: (product) => {
      invalidateCatalogue(queryClient, product.id);
      toast.success(`${product.name} restored.`);
    },
    onError: (restoreError) => toastError(restoreError),
  });

  return (
    <section className="admin-content">
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">CATALOGUE · {loading ? "…" : activeCount} ACTIVE</p>
          <h2>Products & inventory</h2>
        </div>
        <Button
          disabled={!categories.length}
          onClick={() => setFlow({ productID: null, archived: false })}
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
        <span>{filtered.length} pieces</span>
      </div>
      {flow && (
        <ProductFlow
          key={flow.productID ?? "new"}
          productID={flow.productID}
          archived={flow.archived}
          categories={categories}
          fallbackImage={categoryImage({ imageUrl: null }, 0)}
          onClose={() => setFlow(null)}
        />
      )}
      {loading || error ? (
        <LoadState
          loading={loading}
          error={error}
          onRetry={() => {
            void categoriesQuery.refetch();
            void products.refetch();
            void deletedQuery.refetch();
          }}
          loadingText="Loading the catalogue…"
        />
      ) : (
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
              {filtered.map((product) => {
                const archived = deletedIDs.has(product.id);
                const stock = totalStock(product);
                const sale = isOnOffer(product);
                return (
                  <tr key={product.id}>
                    <td>
                      <div className="admin-product-cell">
                        <img src={imageFor(categories, product)} alt="" />
                        <span>
                          <strong>{product.name}</strong>
                          <small>
                            {product.variants?.length ?? 0} variants · {product.images?.length ?? 0}{" "}
                            images
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>
                      {categoryName(categories.find((item) => item.id === product.categoryID))}
                    </td>
                    <td>
                      {currency(effectivePrice(product))}
                      {sale && <del className="admin-old-price">{currency(product.unitPrice)}</del>}
                    </td>
                    <td>{stock}</td>
                    <td>
                      <span
                        className={
                          archived
                            ? "table-status is-muted"
                            : stock < 5
                              ? "table-status is-low"
                              : "table-status is-good"
                        }
                      >
                        {archived ? "Archived" : stock < 5 ? "Low stock" : "In stock"}
                      </span>
                    </td>
                    <td>
                      {archived ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={restore.isPending}
                          onClick={() => restore.mutate(product.id)}
                        >
                          Restore
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setFlow({ productID: product.id, archived: false })}
                        >
                          Edit
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="admin-empty">
              {categories.length
                ? "No pieces yet. Add your first product."
                : "Create a collection first, then add pieces to it."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

// ---------- Orders ----------

function customerLabel(order: OrderResponse) {
  return order.userID ? "Client" : "Guest";
}

export function OrderTable({ orders }: { orders: OrderResponse[] }) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.adminOrders });

  const advance = useMutation({
    mutationFn: (orderID: string) => orderApi.advanceStatus(orderID),
    onSuccess: (order) => {
      void refresh();
      toast.success(`Order ${shortId(order.id)} is now ${order.status}.`);
    },
    onError: (error) => toastError(error),
  });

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
          {orders.map((order) => {
            const next = nextOrderStatus(order.status);
            const date = orderDate(order);
            return (
              <tr key={order.id}>
                <td>
                  <strong>{shortId(order.id)}</strong>
                  <small className="table-subline">
                    {order.items?.length ?? 0} line items · {order.deliveryMethod ?? "—"}
                  </small>
                </td>
                <td>
                  <strong>{customerLabel(order)}</strong>
                  <small className="table-subline">{shortId(order.userID ?? order.guestID)}</small>
                </td>
                <td>{date ? date.toLocaleDateString() : "—"}</td>
                <td>{currency(order.totalAmount)}</td>
                <td>
                  {order.payment
                    ? `${order.payment.paymentMethod ?? "Paystack"} · ${order.payment.status ?? "—"}`
                    : "—"}
                </td>
                <td>
                  <span className={`table-status is-${(order.status ?? "").toLowerCase()}`}>
                    {order.status}
                  </span>
                </td>
                <td>
                  <div className="flex gap-2">
                    {next && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={advance.isPending}
                        onClick={() => advance.mutate(order.id)}
                      >
                        Mark {next.toLowerCase()}
                      </Button>
                    )}
                    {(order.status === "Pending" || order.status === "Processing") && (
                      <ConfirmAction
                        label="Mark failed"
                        variant="ghost"
                        title={`Mark order ${shortId(order.id)} as failed?`}
                        description="Use this when the order cannot be fulfilled. This cannot be undone here."
                        confirmLabel="Mark failed"
                        onConfirm={async () => {
                          await orderApi.markFailed(order.id);
                          await refresh();
                          toast.success(`Order ${shortId(order.id)} marked failed.`);
                        }}
                      />
                    )}
                    {!next && order.status !== "Pending" && order.status !== "Processing" && "—"}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {orders.length === 0 && <p className="admin-empty">Your first order will appear here.</p>}
    </div>
  );
}

export function OrdersPanel() {
  const ordersQuery = useAdminOrders();
  const [search, setSearch] = useState("");
  const orders = ordersQuery.data ?? [];
  const filtered = orders.filter((order) =>
    `${order.id} ${order.status ?? ""} ${customerLabel(order)} ${order.deliveryMethod ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <section className="admin-content">
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">
            FULFILLMENT · {ordersQuery.isLoading ? "…" : orders.length} TOTAL
          </p>
          <h2>Orders</h2>
        </div>
      </div>
      <div className="admin-toolbar">
        <Input
          aria-label="Search orders"
          placeholder="Search order number or status"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <span>{filtered.length} orders</span>
      </div>
      {ordersQuery.isLoading || ordersQuery.error ? (
        <LoadState
          loading={ordersQuery.isLoading}
          error={ordersQuery.error}
          onRetry={() => void ordersQuery.refetch()}
          loadingText="Loading orders…"
        />
      ) : (
        <OrderTable orders={filtered} />
      )}
      <p className="admin-help">
        Orders move one step at a time: Processing → Shipped → Delivered.
      </p>
    </section>
  );
}

// ---------- Collections ----------

export function CollectionsPanel() {
  const queryClient = useQueryClient();
  const { categoriesQuery, categories, products } = useCatalogue();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<unknown>(null);

  const add = useMutation({
    mutationFn: () => categoryApi.add(buildCategoryAddRequest({ name, description })),
    onSuccess: (category) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories });
      setName("");
      setDescription("");
      toast.success(`${category.name} added.`);
    },
    onError: (addError) => setError(addError),
  });

  const remove = useMutation({
    mutationFn: (categoryID: string) => categoryApi.remove(categoryID),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories });
      toast.success("Collection removed.");
    },
    onError: (removeError) => toastError(removeError),
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const request = buildCategoryAddRequest({ name, description });
    if (!request.name || !request.description) return;
    if (categories.some((item) => item.name?.toLowerCase() === request.name.toLowerCase())) {
      setError("A collection with this name already exists.");
      return;
    }
    add.mutate();
  }

  return (
    <section className="admin-content">
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">THE COLLECTIONS</p>
          <h2>Organize your collections</h2>
        </div>
      </div>
      <form className="admin-inline-form" onSubmit={submit}>
        <Field label="Collection name" error={error} name="name">
          <Input
            placeholder="e.g. The Objects Collection"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </Field>
        <Field label="Description" error={error} name="description">
          <Input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
          />
        </Field>
        <Button type="submit" disabled={add.isPending}>
          <Plus /> {add.isPending ? "Adding…" : "Add collection"}
        </Button>
      </form>
      <FormError error={error} fields={["name", "description"]} />
      {categoriesQuery.isLoading || categoriesQuery.error ? (
        <LoadState
          loading={categoriesQuery.isLoading}
          error={categoriesQuery.error}
          onRetry={() => void categoriesQuery.refetch()}
          loadingText="Loading collections…"
        />
      ) : (
        <div className="collection-admin-list">
          {categories.map((category, index) => (
            <div className="collection-admin-row" key={category.id}>
              <span className="collection-admin-number">0{index + 1}</span>
              <img src={categoryImage(category, index)} alt="" />
              <div>
                <strong>{categoryName(category)}</strong>
                <small>{products.byCategory[category.id]?.length ?? "…"} active pieces</small>
              </div>
              <Button
                variant="ghost"
                size="sm"
                disabled={categories.length <= 1 || remove.isPending}
                onClick={() => remove.mutate(category.id)}
              >
                Remove
              </Button>
            </div>
          ))}
          {categories.length === 0 && (
            <p className="admin-empty">Add your first collection above.</p>
          )}
        </div>
      )}
      <p className="admin-help">
        Removing a collection hides it from the storefront. Collection pictures use the house
        artwork until the API supports uploading them.
      </p>
    </section>
  );
}

// ---------- Customers ----------

export function CustomersPanel() {
  const ordersQuery = useAdminOrders();
  const customers = useMemo(() => {
    const groups = new Map<string, OrderResponse[]>();
    for (const order of ordersQuery.data ?? []) {
      const key = order.userID ?? order.guestID ?? order.id;
      groups.set(key, [...(groups.get(key) ?? []), order]);
    }
    return Array.from(groups.entries()).map(([key, orders]) => ({ key, orders }));
  }, [ordersQuery.data]);

  return (
    <section className="admin-content">
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">CUSTOMER RELATIONSHIPS</p>
          <h2>Customers</h2>
        </div>
        <span className="customer-count">{customers.length} customers</span>
      </div>
      {ordersQuery.isLoading || ordersQuery.error ? (
        <LoadState
          loading={ordersQuery.isLoading}
          error={ordersQuery.error}
          onRetry={() => void ordersQuery.refetch()}
          loadingText="Loading customers…"
        />
      ) : (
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
              {customers.map(({ key, orders }) => {
                const dates = orders
                  .map(orderDate)
                  .filter((date): date is Date => Boolean(date))
                  .sort((a, b) => b.getTime() - a.getTime());
                return (
                  <tr key={key}>
                    <td>
                      <div>
                        <strong>{orders[0] ? customerLabel(orders[0]) : "Client"}</strong>
                        <small className="table-subline">{shortId(key)}</small>
                      </div>
                    </td>
                    <td>{orders.length}</td>
                    <td>{currency(orders.reduce((sum, order) => sum + order.totalAmount, 0))}</td>
                    <td>{dates[0] ? dates[0].toLocaleDateString() : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {customers.length === 0 && (
            <p className="admin-empty">Customer records will appear here after the first order.</p>
          )}
        </div>
      )}
    </section>
  );
}

// ---------- Offers ----------

const EMPTY_COUPON = {
  discountType: DiscountTypeValue.Percentage as DiscountType,
  discountValue: 10,
  minOrderAmount: 0,
  maxDiscountAmount: 0,
  expiry: "2027-12-31",
};

export function OffersPanel() {
  const queryClient = useQueryClient();
  const couponsQuery = useCoupons();
  const [draft, setDraft] = useState(EMPTY_COUPON);
  const [error, setError] = useState<unknown>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.coupons });

  const add = useMutation({
    mutationFn: () => couponApi.add(buildCouponAddRequest(draft)),
    onSuccess: (coupon) => {
      void refresh();
      setDraft(EMPTY_COUPON);
      toast.success(`Code ${coupon.code ?? ""} created.`);
    },
    onError: (addError) => setError(addError),
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      active ? couponApi.deactivate(id) : couponApi.reactivate(id),
    onSuccess: () => void refresh(),
    onError: (toggleError) => toastError(toggleError),
  });

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (draft.discountType !== DiscountTypeValue.FreeShipping && draft.discountValue <= 0) {
      setError("Enter a discount value above zero.");
      return;
    }
    add.mutate();
  }

  const coupons = couponsQuery.data ?? [];
  const isFixed = draft.discountType === DiscountTypeValue.Fixed;

  return (
    <section className="admin-content">
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">PRIVATE OFFERS</p>
          <h2>Discount codes</h2>
        </div>
      </div>
      <form className="admin-form" onSubmit={submit}>
        <p className="eyebrow">CREATE A CODE</p>
        <div className="admin-form__grid">
          <Field label="Discount type" error={error} name="discountType">
            <select
              value={draft.discountType}
              onChange={(event) =>
                setDraft({ ...draft, discountType: Number(event.target.value) as DiscountType })
              }
            >
              <option value={DiscountTypeValue.Percentage}>Percentage</option>
              <option value={DiscountTypeValue.Fixed}>Fixed amount</option>
              <option value={DiscountTypeValue.FreeShipping}>Free shipping</option>
            </select>
          </Field>
          <Field
            label={isFixed ? "Discount value" : "Percentage off"}
            error={error}
            name="discountValue"
          >
            <Input
              required
              min="0"
              step="0.01"
              type="number"
              disabled={draft.discountType === DiscountTypeValue.FreeShipping}
              value={draft.discountValue}
              onChange={(event) =>
                setDraft({ ...draft, discountValue: Number(event.target.value) })
              }
            />
          </Field>
          <Field label="Minimum order amount" error={error} name="minOrderAmount">
            <Input
              required
              min="0"
              step="0.01"
              type="number"
              value={draft.minOrderAmount}
              onChange={(event) =>
                setDraft({ ...draft, minOrderAmount: Number(event.target.value) })
              }
            />
          </Field>
          <Field label="Maximum discount amount" error={error} name="maxDiscountAmount">
            <Input
              required
              min="0"
              step="0.01"
              type="number"
              value={draft.maxDiscountAmount}
              onChange={(event) =>
                setDraft({ ...draft, maxDiscountAmount: Number(event.target.value) })
              }
            />
          </Field>
          <Field label="Expiry" error={error} name="expiry">
            <Input
              required
              type="date"
              value={draft.expiry}
              onChange={(event) => setDraft({ ...draft, expiry: event.target.value })}
            />
          </Field>
        </div>
        <FormError
          error={error}
          fields={[
            "discountType",
            "discountValue",
            "minOrderAmount",
            "maxDiscountAmount",
            "expiry",
          ]}
        />
        <Button type="submit" disabled={add.isPending}>
          <Plus /> {add.isPending ? "Creating…" : "Create code"}
        </Button>
        <p className="admin-help">The code itself is generated by the store when you create it.</p>
      </form>
      {couponsQuery.isLoading || couponsQuery.error ? (
        <LoadState
          loading={couponsQuery.isLoading}
          error={couponsQuery.error}
          onRetry={() => void couponsQuery.refetch()}
          loadingText="Loading codes…"
        />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Offer</th>
                <th>Minimum order</th>
                <th>Expires</th>
                <th>Status</th>
                <th>Manage</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((coupon) => (
                <tr key={coupon.id}>
                  <td>
                    <strong className="promo-code">{coupon.code}</strong>
                  </td>
                  <td>
                    {couponLabel(coupon)}
                    {coupon.maxDiscountAmount > 0 && (
                      <small>Up to {currency(coupon.maxDiscountAmount)}</small>
                    )}
                  </td>
                  <td>{coupon.minOrderAmount > 0 ? currency(coupon.minOrderAmount) : "—"}</td>
                  <td>{coupon.expiry || "No expiry"}</td>
                  <td>
                    <span
                      className={coupon.isActive ? "table-status is-good" : "table-status is-muted"}
                    >
                      {coupon.isActive ? "Active" : "Paused"}
                    </span>
                  </td>
                  <td>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate({ id: coupon.id, active: coupon.isActive })}
                    >
                      {coupon.isActive ? "Pause" : "Activate"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {coupons.length === 0 && <p className="admin-empty">No discount codes yet.</p>}
        </div>
      )}
    </section>
  );
}

// ---------- Settings ----------

export function SettingsPanel() {
  const queryClient = useQueryClient();
  const settingsQuery = useSettings();
  const settings = settingsQuery.data;
  // GET /settings answers 503 ("shop not set up") before the store exists; then the form creates it.
  const missing =
    isApiError(settingsQuery.error) &&
    (settingsQuery.error.status === 503 || settingsQuery.error.status === 404);

  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const number = (key: string) => Number(form.get(key));
      if (settings) {
        return settingsApi.updateShipping(
          buildShippingChargesUpdateRequest({
            shippingWithinCity: number("shippingWithinCity"),
            shippingWithinCountry: number("shippingWithinCountry"),
            shippingOutsideCountry: number("shippingOutsideCountry"),
          }),
        );
      }
      return settingsApi.create(
        buildStoreAddRequest({
          storeName: String(form.get("storeName") ?? ""),
          email: String(form.get("email") ?? ""),
          phoneNo: String(form.get("phoneNo") ?? ""),
          country: String(form.get("country") ?? ""),
          city: String(form.get("city") ?? ""),
          shippingWithinCity: number("shippingWithinCity"),
          shippingWithinCountry: number("shippingWithinCountry"),
          shippingOutsideCountry: number("shippingOutsideCountry"),
        }),
      );
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.settings, saved);
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings });
      toast.success("Store settings saved.");
    },
    onError: (error) => toastError(error),
  });

  function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate(new FormData(event.currentTarget));
  }

  if (settingsQuery.isLoading || (settingsQuery.error && !missing)) {
    return (
      <section className="admin-content">
        <LoadState
          loading={settingsQuery.isLoading}
          error={settingsQuery.error}
          onRetry={() => void settingsQuery.refetch()}
          loadingText="Loading store settings…"
        />
      </section>
    );
  }

  // Only the shipping charges can be changed once the store exists (PUT /settings).
  const locked = Boolean(settings);
  return (
    <section className="admin-content">
      <div className="admin-section-head">
        <div>
          <p className="eyebrow">THE HOUSE</p>
          <h2>Store settings</h2>
        </div>
      </div>
      <form
        key={settings?.updatedAt ?? "new"}
        className="admin-form settings-form"
        onSubmit={saveSettings}
      >
        <div className="admin-form__grid">
          <Field label="Store name" error={save.error} name="storeName">
            <Input
              name="storeName"
              defaultValue={settings?.storeName}
              maxLength={100}
              required
              readOnly={locked}
            />
          </Field>
          <Field label="Email" error={save.error} name="email">
            <Input
              name="email"
              type="email"
              defaultValue={settings?.email}
              maxLength={256}
              required
              readOnly={locked}
            />
          </Field>
          <Field label="Phone number" error={save.error} name="phoneNo">
            <Input
              name="phoneNo"
              type="tel"
              defaultValue={settings?.phoneNo}
              maxLength={16}
              required
              readOnly={locked}
            />
          </Field>
          <Field label="Country" error={save.error} name="country">
            <Input
              name="country"
              defaultValue={settings?.country ?? ""}
              maxLength={50}
              readOnly={locked}
            />
          </Field>
          <Field label="City" error={save.error} name="city">
            <Input
              name="city"
              defaultValue={settings?.city ?? ""}
              maxLength={50}
              readOnly={locked}
            />
          </Field>
          <Field label="Shipping within city" error={save.error} name="shippingWithinCity">
            <Input
              name="shippingWithinCity"
              type="number"
              min="0"
              step="0.01"
              defaultValue={settings?.shippingWithinCity}
              required
            />
          </Field>
          <Field label="Shipping within country" error={save.error} name="shippingWithinCountry">
            <Input
              name="shippingWithinCountry"
              type="number"
              min="0"
              step="0.01"
              defaultValue={settings?.shippingWithinCountry}
              required
            />
          </Field>
          <Field label="Shipping outside country" error={save.error} name="shippingOutsideCountry">
            <Input
              name="shippingOutsideCountry"
              type="number"
              min="0"
              step="0.01"
              defaultValue={settings?.shippingOutsideCountry}
              required
            />
          </Field>
        </div>
        <Button type="submit" disabled={save.isPending}>
          <Check /> {save.isPending ? "Saving…" : "Save store settings"}
        </Button>
      </form>
      <div className="local-note">
        <Settings />
        <p>
          <strong>Connected store</strong>
          <br />
          {locked
            ? "Shipping charges can be changed here. The store name, email, phone, country and city can't be changed through the API yet."
            : "Set up the store's details once; afterwards only the shipping charges can be changed here."}
        </p>
      </div>
    </section>
  );
}
