// One function per API route the app uses. Paths are relative to API_BASE_URL (which ends in /api).
// The guest cart and guest orders ride on the API's guestID cookie: no guest id appears in a URL.
import { apiRequest, fetchAllPages, UPLOAD_TIMEOUT_MS } from "@/lib/api/client";
import type {
  AddressAddRequest,
  AddressResponse,
  AuthResponse,
  CartResponse,
  CategoryAddRequest,
  CategoryResponse,
  CouponAddRequest,
  CouponResponse,
  CouponSearchParams,
  ImageAddRequest,
  ImageResponse,
  MeResponse,
  OrderAddRequest,
  OrderResponse,
  OrderStatus,
  PaymentResponse,
  ProductAddRequest,
  ProductOfferRequest,
  ProductResponse,
  ProductSearchParams,
  ProductUpdateRequest,
  RefundStatus,
  ShippingChargesUpdateRequest,
  SignInRequest,
  StoreAddRequest,
  StoreResponse,
  UserAddRequest,
  VariantAddRequest,
  VariantResponse,
  VariantUpdateRequest,
} from "@/lib/api/types";

const id = encodeURIComponent;

export const authApi = {
  signIn: (body: SignInRequest) =>
    apiRequest<AuthResponse>("/Auth/sign-in", { method: "POST", body }),
  signUp: (body: UserAddRequest) => apiRequest<void>("/Auth/sign-up", { method: "POST", body }),
  signOut: () => apiRequest<void>("/Auth/sign-out", { method: "POST" }),
  /** Admin only. The backend forces the Admin role; the signed-in admin stays signed in. */
  adminCreate: (body: UserAddRequest) =>
    apiRequest<MeResponse>("/Auth/admin-create", { method: "POST", body }),
  me: () => apiRequest<MeResponse>("/Auth/me"),
};

export const addressApi = {
  list: () => apiRequest<AddressResponse[]>("/addresses"),
  add: (body: AddressAddRequest) =>
    apiRequest<AddressResponse>("/addresses", { method: "POST", body }),
};

export const categoryApi = {
  list: () => apiRequest<CategoryResponse[]>("/Categories"),
  add: (body: CategoryAddRequest) =>
    apiRequest<CategoryResponse>("/Categories", { method: "POST", body }),
  remove: (categoryID: string) =>
    apiRequest<void>(`/Categories/${id(categoryID)}`, { method: "DELETE" }),
};

export const productApi = {
  byCategoryPage: (categoryID: string, params: ProductSearchParams = {}) =>
    apiRequest<ProductResponse[]>(`/products/category/${id(categoryID)}`, { query: params }),
  byCategory: (categoryID: string, params: Omit<ProductSearchParams, "page"> = {}) =>
    fetchAllPages((page) => productApi.byCategoryPage(categoryID, { ...params, page })),
  deleted: () =>
    fetchAllPages((page) =>
      apiRequest<ProductResponse[]>("/products/deleted", { query: { page } }),
    ),
  get: (productID: string) => apiRequest<ProductResponse>(`/products/${id(productID)}`),
  add: (body: ProductAddRequest) =>
    apiRequest<ProductResponse>("/products", { method: "POST", body }),
  update: (productID: string, body: ProductUpdateRequest) =>
    apiRequest<ProductResponse>(`/products/${id(productID)}`, { method: "PUT", body }),
  remove: (productID: string) =>
    apiRequest<void>(`/products/${id(productID)}`, { method: "DELETE" }),
  restore: (productID: string) =>
    apiRequest<ProductResponse>(`/products/${id(productID)}/restore`, { method: "PATCH" }),
  setOffer: (productID: string, body: ProductOfferRequest) =>
    apiRequest<ProductResponse>(`/products/${id(productID)}/offer/setup`, { method: "PUT", body }),
  removeOffer: (productID: string) =>
    apiRequest<ProductResponse>(`/products/${id(productID)}/offer/remove`, { method: "PATCH" }),
};

export const variantApi = {
  get: (variantID: string) => apiRequest<VariantResponse>(`/variants/${id(variantID)}`),
  add: (body: VariantAddRequest) =>
    apiRequest<VariantResponse>("/variants", { method: "POST", body }),
  update: (variantID: string, body: VariantUpdateRequest) =>
    apiRequest<VariantResponse>(`/variants/${id(variantID)}`, { method: "PUT", body }),
  remove: (variantID: string) =>
    apiRequest<void>(`/variants/${id(variantID)}`, { method: "DELETE" }),
  restock: (variantID: string, quantity: number) =>
    apiRequest<VariantResponse>(`/variants/${id(variantID)}/restock`, {
      method: "POST",
      query: { quantity },
    }),
};

export const imageApi = {
  /** multipart/form-data with productID, image and isPrimary, as the spec defines. */
  add: (request: ImageAddRequest) => {
    const form = new FormData();
    form.append("productID", request.productID);
    form.append("image", request.image, request.image.name);
    form.append("isPrimary", String(request.isPrimary));
    return apiRequest<ImageResponse>("/images", {
      method: "POST",
      body: form,
      timeoutMs: UPLOAD_TIMEOUT_MS,
    });
  },
  remove: (imageID: string) => apiRequest<void>(`/images/${id(imageID)}`, { method: "DELETE" }),
};

export const cartApi = {
  get: () => apiRequest<CartResponse>("/cart"),
  add: (variantID: string, quantity = 1) =>
    apiRequest<CartResponse>(`/cart/${id(variantID)}`, { method: "POST", query: { quantity } }),
  setQuantity: (itemID: string, quantity: number) =>
    apiRequest<CartResponse>(`/cart/${id(itemID)}`, { method: "PATCH", query: { quantity } }),
  removeItem: (itemID: string) =>
    apiRequest<CartResponse>(`/cart/items/${id(itemID)}`, { method: "DELETE" }),
};

export const couponApi = {
  list: () =>
    fetchAllPages((page) => apiRequest<CouponResponse[]>("/coupons", { query: { page } })),
  search: (params: CouponSearchParams) =>
    apiRequest<CouponResponse[]>("/coupons/search", { query: params }),
  add: (body: CouponAddRequest) => apiRequest<CouponResponse>("/coupons", { method: "POST", body }),
  deactivate: (couponID: string) =>
    apiRequest<CouponResponse>(`/coupons/${id(couponID)}/deactivate`, { method: "PATCH" }),
  reactivate: (couponID: string) =>
    apiRequest<CouponResponse>(`/coupons/${id(couponID)}/reactivate`, { method: "PATCH" }),
};

export const orderApi = {
  place: (body: OrderAddRequest) => apiRequest<OrderResponse>("/orders", { method: "POST", body }),
  mine: (status?: OrderStatus) =>
    fetchAllPages((page) =>
      apiRequest<OrderResponse[]>("/orders/myorders", { query: { page, status } }),
    ),
  all: (status?: OrderStatus) =>
    fetchAllPages((page) => apiRequest<OrderResponse[]>("/orders", { query: { page, status } })),
  /** Moves the order one step on (Processing → Shipped → Delivered). */
  advanceStatus: (orderID: string) =>
    apiRequest<OrderResponse>(`/orders/status/${id(orderID)}`, { method: "PATCH" }),
  markFailed: (orderID: string) =>
    apiRequest<OrderResponse>(`/orders/failed/${id(orderID)}`, { method: "PATCH" }),
};

export const paymentApi = {
  refunds: (status?: RefundStatus) =>
    fetchAllPages((page) =>
      apiRequest<PaymentResponse[]>("/payments/refunds", { query: { page, status } }),
    ),
  authorizeRefund: (paymentID: string) =>
    apiRequest<PaymentResponse>(`/payments/refund/${id(paymentID)}`, { method: "POST" }),
};

export const settingsApi = {
  get: () => apiRequest<StoreResponse>("/settings"),
  create: (body: StoreAddRequest) =>
    apiRequest<StoreResponse>("/settings", { method: "POST", body }),
  updateShipping: (body: ShippingChargesUpdateRequest) =>
    apiRequest<StoreResponse>("/settings", { method: "PUT", body }),
};
