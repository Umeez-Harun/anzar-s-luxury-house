// Request and response types of the ECom API, field-for-field from docs/api/swagger.json.
// Nullable fields in the spec are typed `T | null`; fields the spec marks optional are `?`.
// Enums: request bodies send the NUMBER (see the *Value maps); responses send the NAME as a string.

type Uuid = string;
/** `string(date)` in the spec: "YYYY-MM-DD". */
type DateOnly = string;
/** `string(date-time)` in the spec: ISO 8601. */
type DateTime = string;

// ---------- Enums ----------

export const OrderStatusValue = {
  Pending: 0,
  Processing: 1,
  Shipped: 2,
  Delivered: 3,
  Cancelled: 4,
  Returned: 5,
  Expired: 6,
  Failed: 7,
} as const;
export type OrderStatusName = keyof typeof OrderStatusValue;
export type OrderStatus = (typeof OrderStatusValue)[OrderStatusName];

export const PaymentStatusValue = {
  Pending: 0,
  Processing: 1,
  Paid: 2,
  Failed: 3,
  Refunded: 4,
} as const;
export type PaymentStatusName = keyof typeof PaymentStatusValue;

export const RefundStatusValue = { Requested: 0, Authorized: 1, Refunded: 2 } as const;
export type RefundStatusName = keyof typeof RefundStatusValue;
export type RefundStatus = (typeof RefundStatusValue)[RefundStatusName];

export const ShipmentStatusValue = {
  Pending: 0,
  Processing: 1,
  Shipped: 2,
  Delivered: 3,
  Returned: 4,
  Cancelled: 5,
  Failed: 6,
} as const;
export type ShipmentStatusName = keyof typeof ShipmentStatusValue;

/** 0 NotSet is refused when placing an order. */
export const DeliveryMethodValue = { NotSet: 0, PickUp: 1, Delivery: 2 } as const;
export type DeliveryMethodName = keyof typeof DeliveryMethodValue;
export type DeliveryMethod = (typeof DeliveryMethodValue)[DeliveryMethodName];

export const DiscountTypeValue = { Percentage: 0, Fixed: 1, FreeShipping: 2 } as const;
export type DiscountTypeName = keyof typeof DiscountTypeValue;
export type DiscountType = (typeof DiscountTypeValue)[DiscountTypeName];

export const CountryValue = { Kenya: 0, Tanzania: 1, Uganda: 2, Ethiopia: 3 } as const;
export type CountryName = keyof typeof CountryValue;

export type RoleName = "Customer" | "Admin";

// ---------- Errors ----------

/** Every error the API returns (application/problem+json). `errors` only with field errors. */
export type ApiErrorResponse = {
  status: number;
  title: string | null;
  detail: string | null;
  /** What the user can do about it. */
  hint: string | null;
  /** Field errors keyed by field name (or Identity error code). */
  errors: Record<string, string[]> | null;
  traceId: string | null;
};

/** Only the 200 answers of account-deactivate / account-reactivate still use these. */
export type IdentityError = { code: string | null; description: string | null };
export type IdentityResult = { succeeded: boolean; errors: IdentityError[] | null };

// ---------- Auth ----------

export type SignInRequest = { email: string; password: string };

export type UserAddRequest = {
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  password: string;
  confirmPassword: string;
};

export type PasswordChangeRequest = { oldPassword: string; newPassword: string };
export type PasswordResetRequest = { email: string; token: string; newPassword?: string | null };
export type ConfirmEmailRequest = { email: string; token: string };
export type TokenRequest = { token?: string | null; refreshToken?: string | null };

/** The app never stores `token` or `refreshToken`: the session lives in the API's cookies. */
export type AuthResponse = {
  email: string | null;
  token: string | null;
  refreshToken: string | null;
  role: string | null;
  expiresAt: DateTime;
};

export type MeResponse = {
  id: Uuid;
  email: string | null;
  name: string | null;
  roles: string[] | null;
};

export type ApplicationUser = {
  id: Uuid;
  userName: string | null;
  normalizedUserName: string | null;
  email: string | null;
  normalizedEmail: string | null;
  emailConfirmed: boolean;
  passwordHash: string | null;
  securityStamp: string | null;
  concurrencyStamp: string | null;
  phoneNumber: string | null;
  phoneNumberConfirmed: boolean;
  twoFactorEnabled: boolean;
  lockoutEnd: DateTime | null;
  lockoutEnabled: boolean;
  accessFailedCount: number;
  firstName: string | null;
  lastName: string | null;
  isActive: boolean;
  refreshToken: string | null;
  refreshTokenExpirationTime: DateTime;
};

// ---------- Addresses ----------

export type AddressAddRequest = {
  fullName: string;
  /** Must match ^\+\d{9,15}$ */
  phoneNo: string;
  street: string;
  city: string;
  postalCode?: string | null;
  country: string;
};

export type AddressUpdateRequest = Partial<{ [K in keyof AddressAddRequest]: string | null }>;

export type AddressResponse = {
  id: Uuid;
  userID: Uuid | null;
  fullName: string | null;
  phoneNo: string | null;
  street: string | null;
  city: string | null;
  postalCode: string | null;
  country: string | null;
  user: ApplicationUser | null;
};

// ---------- Categories ----------

export type CategoryAddRequest = { name: string; description: string };
export type CategoryUpdateRequest = { name?: string | null; description?: string | null };

export type CategoryResponse = {
  id: Uuid;
  name: string | null;
  description: string | null;
  imageUrl: string | null;
  createdAt: DateTime;
  updatedAt: DateTime | null;
  deletedAt: DateTime | null;
  createdBy: Uuid | null;
  updatedBy: Uuid | null;
  deletedBy: Uuid | null;
  isDeleted: boolean;
};

// ---------- Coupons ----------

export type CouponAddRequest = {
  discountType: DiscountType;
  expiry: DateOnly;
  minOrderAmount: number;
  discountValue: number;
  maxDiscountAmount: number;
};

export type CouponUpdateRequest = {
  discountType?: string | null;
  expiry?: DateOnly | null;
  minOrderAmount?: number | null;
  discountValue?: number | null;
  maxDiscountAmount?: number | null;
};

export type CouponSearchParams = {
  search?: string;
  isActive?: boolean;
  isExpired?: boolean;
  page?: number;
};

export type CouponResponse = {
  id: Uuid;
  code: string | null;
  discountType: DiscountTypeName | string | null;
  expiry: DateOnly;
  minOrderAmount: number;
  discountValue: number;
  maxDiscountAmount: number;
  isActive: boolean;
};

// ---------- Products, variants, images ----------

export type ProductAddRequest = {
  name: string;
  description: string;
  unitPrice: number;
  wholeSalePrice: number;
  categoryID: Uuid;
};

export type ProductUpdateRequest = {
  name?: string | null;
  description?: string | null;
  unitPrice?: number | null;
  wholeSalePrice?: number | null;
  categoryID?: Uuid | null;
};

export type ProductOfferRequest = { salePrice: number; offerStart: DateOnly; offerEnd: DateOnly };

export type ProductSearchParams = { page?: number; SearchTerm?: string; PriceDescending?: boolean };

export type VariantAddRequest = { productID: Uuid; size: string; color: string; stock: number };
export type VariantUpdateRequest = { size?: string | null; color?: string | null };

export type VariantResponse = {
  id: Uuid;
  productID: Uuid;
  size: string | null;
  color: string | null;
  stock: number;
};

/** Sent as multipart/form-data. */
export type ImageAddRequest = { productID: Uuid; image: File; isPrimary: boolean };

export type ImageResponse = {
  id: Uuid;
  productID: Uuid;
  imageUrl: string | null;
  isPrimary: boolean;
};

export type ProductResponse = {
  id: Uuid;
  name: string | null;
  description: string | null;
  unitPrice: number;
  wholeSalePrice: number;
  salePrice: number | null;
  offerStart: DateOnly | null;
  offerEnd: DateOnly | null;
  categoryID: Uuid;
  variants: VariantResponse[] | null;
  images: ImageResponse[] | null;
};

// ---------- Cart ----------

export type CartItemResponse = {
  id: Uuid;
  cartID: Uuid;
  productVariantID: Uuid;
  quantity: number;
  imageUrl: string | null;
};

export type CartResponse = {
  id: Uuid;
  userID: Uuid | null;
  guestID: Uuid | null;
  items: CartItemResponse[] | null;
};

// ---------- Orders, payments, shipments ----------

export type OrderAddRequest = {
  coupon?: string | null;
  guestEmail?: string | null;
  delivery: DeliveryMethod;
  addressID?: Uuid | null;
  address?: AddressAddRequest | null;
};

export type OrderItemResponse = {
  id: Uuid;
  orderID: Uuid;
  productVariantID: Uuid;
  productName: string | null;
  size: string | null;
  color: string | null;
  quantity: number;
  unitPrice: number;
  image: string | null;
};

export type PaymentResponse = {
  id: Uuid;
  orderID: Uuid;
  amount: number;
  paymentMethod: string | null;
  status: PaymentStatusName | string | null;
  date: DateTime;
  transaction: string | null;
  order: OrderResponse | null;
};

export type OrderResponse = {
  id: Uuid;
  userID: Uuid | null;
  status: OrderStatusName | string | null;
  deliveryMethod: DeliveryMethodName | string | null;
  subTotal: number;
  discountAmount: number | null;
  totalAmount: number;
  couponID: Uuid | null;
  guestID: Uuid | null;
  paymentUrl: string | null;
  items: OrderItemResponse[] | null;
  payment: PaymentResponse | null;
};

export type ShipmentResponse = {
  id: Uuid;
  orderID: Uuid;
  addressID: Uuid;
  carrier: string | null;
  trackingNo: string | null;
  status: ShipmentStatusName | string | null;
  cost: number;
  shippedAt: DateOnly | null;
  deliveredAt: DateOnly | null;
  order: OrderResponse | null;
  address: AddressResponse | null;
};

export type PaystackVerifyCustomer = { email: string | null };
export type PaystackVerifyData = {
  id: number;
  status: string | null;
  reference: string | null;
  amount: number;
  currency: string | null;
  gateway_response: string | null;
  receipt_number: string | null;
  paid_at: DateTime | null;
  channel: string | null;
  customer: PaystackVerifyCustomer | null;
};
export type PaystackVerifyResponse = {
  status: boolean;
  message: string | null;
  data: PaystackVerifyData | null;
};

// ---------- Store settings ----------

export type StoreAddRequest = {
  storeName: string;
  email: string;
  phoneNo: string;
  country?: string | null;
  city?: string | null;
  shippingWithinCity: number;
  shippingWithinCountry: number;
  shippingOutsideCountry: number;
};

export type ShippingChargesUpdateRequest = {
  shippingWithinCity?: number | null;
  shippingWithinCountry?: number | null;
  shippingOutsideCountry?: number | null;
};

export type StoreResponse = {
  id: Uuid;
  storeName: string;
  email: string;
  phoneNo: string;
  country: string | null;
  city: string | null;
  shippingWithinCity: number;
  shippingWithinCountry: number;
  shippingOutsideCountry: number;
  updatedAt: DateTime;
  updatedBy: Uuid | null;
  user: ApplicationUser | null;
};
