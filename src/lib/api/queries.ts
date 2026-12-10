// React Query hooks over the endpoints. They only fetch in the browser (React Query does not run
// queries during SSR), so the user's cookies are always attached.
import { useMemo } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { ApiError, isApiError } from "@/lib/api/client";
import {
  addressApi,
  authApi,
  cartApi,
  categoryApi,
  couponApi,
  orderApi,
  paymentApi,
  productApi,
  settingsApi,
  variantApi,
} from "@/lib/api/endpoints";
import {
  RefundStatusValue,
  type CartResponse,
  type MeResponse,
  type SignInRequest,
  type PaymentResponse,
  type ProductResponse,
  type RefundStatusName,
  type VariantResponse,
} from "@/lib/api/types";
import { effectivePrice, productImage } from "@/lib/catalog";

export const queryKeys = {
  me: ["auth", "me"] as const,
  settings: ["settings"] as const,
  categories: ["categories"] as const,
  products: ["products"] as const,
  categoryProducts: (categoryID: string) => ["products", "category", categoryID] as const,
  deletedProducts: ["products", "deleted"] as const,
  product: (productID: string) => ["products", "detail", productID] as const,
  variant: (variantID: string) => ["variants", variantID] as const,
  cart: ["cart"] as const,
  coupons: ["coupons"] as const,
  couponSearch: (code: string) => ["coupons", "search", code] as const,
  // Everything under "account" belongs to the signed-in user and is dropped on sign-out.
  account: ["account"] as const,
  myOrders: ["account", "orders"] as const,
  addresses: ["account", "addresses"] as const,
  adminOrders: ["admin", "orders"] as const,
  refunds: ["admin", "refunds"] as const,
};

// ---------- Session ----------

export function isAdmin(me: MeResponse | null | undefined) {
  return Boolean(me?.roles?.some((role) => role.toLowerCase() === "admin"));
}

export function displayName(me: MeResponse | null | undefined) {
  return me?.name?.trim() || me?.email || "Client";
}

/** GET /Auth/me; a 401 means signed out (null), not an error. */
async function fetchMe(): Promise<MeResponse | null> {
  try {
    return await authApi.me();
  } catch (error) {
    if (isApiError(error) && error.status === 401) return null;
    throw error;
  }
}

/** Who is signed in, read again after every reload: the session itself lives in cookies. */
export function useMe() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: fetchMe,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export const SESSION_NOT_KEPT_MESSAGE =
  "Signed in, but your browser didn't keep the session. Allow cookies for this site and try again.";

/**
 * Signs in, then reads /Auth/me fresh. The sign-in answer alone doesn't prove a session: if the
 * browser refused the session cookies, /me is a 401, and that must read as "cookies blocked",
 * never as "this account has no access". Returns who signed in, for routing by role.
 */
export async function signInAndLoadSession(
  queryClient: QueryClient,
  request: SignInRequest,
): Promise<MeResponse> {
  await authApi.signIn(request);
  const me = await queryClient.fetchQuery({
    queryKey: queryKeys.me,
    queryFn: fetchMe,
    staleTime: 0,
  });
  if (!me) {
    throw new ApiError(401, SESSION_NOT_KEPT_MESSAGE, { title: "Session not kept" });
  }
  await queryClient.invalidateQueries({ queryKey: queryKeys.account });
  await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
  return me;
}

/** After sign-in, sign-out or an expired session: refresh who is signed in and their data. */
export async function resetSessionData(
  queryClient: QueryClient,
  me: MeResponse | null | undefined,
) {
  if (me === null) {
    queryClient.setQueryData(queryKeys.me, null);
    queryClient.removeQueries({ queryKey: queryKeys.account });
    queryClient.removeQueries({ queryKey: ["admin"] });
  } else {
    await queryClient.invalidateQueries({ queryKey: queryKeys.me });
    await queryClient.invalidateQueries({ queryKey: queryKeys.account });
  }
  await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
}

// ---------- Catalogue ----------

export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: settingsApi.get,
    staleTime: 5 * 60_000,
  });
}

export function useCategories() {
  return useQuery({ queryKey: queryKeys.categories, queryFn: categoryApi.list, staleTime: 60_000 });
}

export function useCategoryProducts(categoryID: string | undefined) {
  return useQuery({
    queryKey: queryKeys.categoryProducts(categoryID ?? ""),
    queryFn: () => productApi.byCategory(categoryID as string),
    enabled: Boolean(categoryID),
  });
}

/** The API has no list-all endpoint: active products are collected category by category. */
export function useAllProducts(categoryIDs: string[]) {
  return useQueries({
    queries: categoryIDs.map((categoryID) => ({
      queryKey: queryKeys.categoryProducts(categoryID),
      queryFn: () => productApi.byCategory(categoryID),
    })),
    combine: (results) => ({
      data: results.flatMap((result) => result.data ?? []),
      byCategory: Object.fromEntries(
        categoryIDs.map((categoryID, index) => [categoryID, results[index]?.data]),
      ) as Record<string, ProductResponse[] | undefined>,
      isLoading: results.some((result) => result.isLoading),
      error: results.find((result) => result.error)?.error ?? null,
      refetch: () => Promise.all(results.map((result) => result.refetch())),
    }),
  });
}

export function useDeletedProducts(enabled = true) {
  return useQuery({ queryKey: queryKeys.deletedProducts, queryFn: productApi.deleted, enabled });
}

export function useProduct(productID: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.product(productID ?? ""),
    queryFn: () => productApi.get(productID as string),
    enabled: Boolean(productID),
  });
}

/** Seeds the detail caches so the bag can show a line without refetching what we already hold. */
export function primeProductCache(
  queryClient: QueryClient,
  product: ProductResponse,
  variant?: VariantResponse,
) {
  queryClient.setQueryData(queryKeys.product(product.id), product);
  for (const item of product.variants ?? [])
    queryClient.setQueryData(queryKeys.variant(item.id), item);
  if (variant) queryClient.setQueryData(queryKeys.variant(variant.id), variant);
}

/** After any catalogue change in the atelier. */
export function invalidateCatalogue(queryClient: QueryClient, productID?: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.products });
  if (productID) void queryClient.invalidateQueries({ queryKey: queryKeys.product(productID) });
  void queryClient.invalidateQueries({ queryKey: ["variants"] });
}

// ---------- Cart ----------

/** The guest cart lives behind the API's guestID cookie; no cart yet (404) is an empty bag. */
export function useCart() {
  return useQuery({
    queryKey: queryKeys.cart,
    queryFn: async (): Promise<CartResponse | null> => {
      try {
        return await cartApi.get();
      } catch (error) {
        if (isApiError(error) && error.status === 404) return null;
        throw error;
      }
    },
  });
}

export type CartLine = {
  itemID: string;
  variantID: string;
  quantity: number;
  variant: VariantResponse | undefined;
  product: ProductResponse | undefined;
  unitPrice: number;
  image: string | undefined;
};

/** Cart items only carry a variant id: resolve each to its variant and product for display. */
export function useCartLines(fallbackImage: string) {
  const cart = useCart();
  const items = useMemo(() => cart.data?.items ?? [], [cart.data]);
  const variants = useQueries({
    queries: items.map((item) => ({
      queryKey: queryKeys.variant(item.productVariantID),
      queryFn: () => variantApi.get(item.productVariantID),
      staleTime: 60_000,
    })),
  });
  const productIDs = Array.from(
    new Set(
      variants.map((result) => result.data?.productID).filter((id): id is string => Boolean(id)),
    ),
  );
  const products = useQueries({
    queries: productIDs.map((productID) => ({
      queryKey: queryKeys.product(productID),
      queryFn: () => productApi.get(productID),
      staleTime: 60_000,
    })),
  });
  const productById = new Map(
    products.flatMap((result) => (result.data ? [[result.data.id, result.data] as const] : [])),
  );
  const lines: CartLine[] = items.map((item, index) => {
    const variant = variants[index]?.data;
    const product = variant ? productById.get(variant.productID) : undefined;
    return {
      itemID: item.id,
      variantID: item.productVariantID,
      quantity: item.quantity,
      variant,
      product,
      unitPrice: product ? effectivePrice(product) : 0,
      image: item.imageUrl ?? (product ? productImage(product, fallbackImage) : fallbackImage),
    };
  });
  return {
    cart,
    lines,
    isLoading:
      cart.isLoading ||
      variants.some((result) => result.isLoading) ||
      products.some((result) => result.isLoading),
    error:
      cart.error ??
      variants.find((result) => result.error)?.error ??
      products.find((result) => result.error)?.error ??
      null,
  };
}

export function useAddToCart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      variant,
      quantity = 1,
    }: {
      product: ProductResponse;
      variant: VariantResponse;
      quantity?: number;
    }) => cartApi.add(variant.id, quantity),
    onSuccess: (cart, { product, variant }) => {
      primeProductCache(queryClient, product, variant);
      queryClient.setQueryData(queryKeys.cart, cart);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.cart }),
  });
}

// ---------- Account ----------

export function useMyOrders(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.myOrders, queryFn: () => orderApi.mine(), enabled });
}

/** Only called for a signed-in user: guests never request saved addresses. */
export function useAddresses(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.addresses, queryFn: addressApi.list, enabled });
}

// ---------- Atelier ----------

export function useCoupons(enabled = true) {
  return useQuery({ queryKey: queryKeys.coupons, queryFn: couponApi.list, enabled });
}

export function useAdminOrders(enabled = true) {
  return useQuery({ queryKey: queryKeys.adminOrders, queryFn: () => orderApi.all(), enabled });
}

export type RefundRow = PaymentResponse & { refundStatus: RefundStatusName };

/**
 * Payments carry their payment status, not their refund status, so the refund list is read once
 * per refund status and each row is tagged with the status it was listed under.
 */
export function useRefunds(enabled = true) {
  return useQuery({
    queryKey: queryKeys.refunds,
    enabled,
    queryFn: async (): Promise<RefundRow[]> => {
      const statuses = Object.keys(RefundStatusValue) as RefundStatusName[];
      const lists = await Promise.all(
        statuses.map((status) => paymentApi.refunds(RefundStatusValue[status])),
      );
      return lists.flatMap((list, index) =>
        list.map((payment) => ({ ...payment, refundStatus: statuses[index] as RefundStatusName })),
      );
    },
  });
}
