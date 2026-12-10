// Pure request builders: turn form values into the API's request DTOs (src/lib/api/types.ts),
// so every form matches the spec field-for-field before anything is sent.
import {
  DeliveryMethodValue,
  type AddressAddRequest,
  type CategoryAddRequest,
  type CouponAddRequest,
  type DeliveryMethod,
  type ImageAddRequest,
  type OrderAddRequest,
  type ProductAddRequest,
  type ProductOfferRequest,
  type ProductUpdateRequest,
  type ShippingChargesUpdateRequest,
  type SignInRequest,
  type StoreAddRequest,
  type UserAddRequest,
  type VariantAddRequest,
  type VariantUpdateRequest,
} from "@/lib/api/types";

/** Countries the store delivers to outside Kenya (the API's Country enum, minus Kenya). */
export const DELIVERY_COUNTRIES = ["Uganda", "Tanzania", "Ethiopia"] as const;
export type DeliveryDestination = "Mombasa" | "Other in Kenya" | "Outside Kenya";

export const PHONE_PATTERN = /^\+\d{9,15}$/;

/** Removes spaces, dashes and brackets so "+254 700-000 000" matches the API's phone pattern. */
export function normalizePhone(phone: string) {
  return phone.replace(/[\s\-().]/g, "");
}

export function isValidPhone(phone: string) {
  return PHONE_PATTERN.test(normalizePhone(phone));
}

export function buildSignInRequest(email: string, password: string): SignInRequest {
  return { email: email.trim().toLowerCase(), password };
}

export function buildUserAddRequest(input: Omit<UserAddRequest, "role">): UserAddRequest {
  return {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email: input.email.trim().toLowerCase(),
    role: "Customer",
    password: input.password,
    confirmPassword: input.confirmPassword,
  };
}

/** POST /Auth/admin-create takes the sign-up body; the backend forces the Admin role. */
export function buildAdminAddRequest(input: Omit<UserAddRequest, "role">): UserAddRequest {
  return { ...buildUserAddRequest(input), role: "Admin" };
}

export function buildProductAddRequest(input: ProductAddRequest): ProductAddRequest {
  return {
    name: input.name.trim(),
    description: input.description.trim(),
    unitPrice: Number(input.unitPrice),
    wholeSalePrice: Number(input.wholeSalePrice),
    categoryID: input.categoryID,
  };
}

export function buildProductUpdateRequest(input: ProductAddRequest): ProductUpdateRequest {
  return buildProductAddRequest(input);
}

export function buildProductOfferRequest(
  salePrice: number,
  offerStart: string,
  offerEnd: string,
): ProductOfferRequest {
  return { salePrice: Number(salePrice), offerStart, offerEnd };
}

export function buildVariantAddRequest(
  productID: string,
  size: string,
  color: string,
  stock: number,
): VariantAddRequest {
  return {
    productID,
    size: size.trim(),
    color: color.trim(),
    stock: Math.min(10000, Math.max(0, Math.trunc(stock))),
  };
}

export function buildVariantUpdateRequest(size: string, color: string): VariantUpdateRequest {
  return { size: size.trim(), color: color.trim() };
}

export function buildCategoryAddRequest(input: CategoryAddRequest): CategoryAddRequest {
  return { name: input.name.trim(), description: input.description.trim() };
}

export function buildCouponAddRequest(input: CouponAddRequest): CouponAddRequest {
  return {
    discountType: input.discountType,
    expiry: input.expiry,
    minOrderAmount: Number(input.minOrderAmount),
    discountValue: Number(input.discountValue),
    maxDiscountAmount: Number(input.maxDiscountAmount),
  };
}

export function buildAddressAddRequest(input: AddressAddRequest): AddressAddRequest {
  return {
    fullName: input.fullName.trim(),
    phoneNo: normalizePhone(input.phoneNo),
    street: input.street.trim(),
    city: input.city.trim(),
    postalCode: input.postalCode?.trim() || null,
    country: input.country.trim(),
  };
}

export function buildImageAddRequest(
  productID: string,
  image: File,
  isPrimary: boolean,
): ImageAddRequest {
  return { productID, image, isPrimary };
}

/**
 * Pick-up sends no address. Delivery sends the saved addressID when one is used unchanged,
 * otherwise the address itself.
 */
export function buildOrderAddRequest(input: {
  coupon: string | null;
  guestEmail: string | null;
  delivery: DeliveryMethod;
  addressID?: string | null;
  address?: AddressAddRequest | null;
}): OrderAddRequest {
  const isDelivery = input.delivery === DeliveryMethodValue.Delivery;
  const addressID = isDelivery ? (input.addressID ?? null) : null;
  return {
    coupon: input.coupon?.trim() || null,
    guestEmail: input.guestEmail?.trim().toLowerCase() || null,
    delivery: input.delivery,
    addressID,
    address: isDelivery && !addressID ? (input.address ?? null) : null,
  };
}

export function buildStoreAddRequest(input: StoreAddRequest): StoreAddRequest {
  return {
    storeName: input.storeName.trim(),
    email: input.email.trim().toLowerCase(),
    phoneNo: normalizePhone(input.phoneNo),
    country: input.country?.trim() || null,
    city: input.city?.trim() || null,
    shippingWithinCity: Number(input.shippingWithinCity),
    shippingWithinCountry: Number(input.shippingWithinCountry),
    shippingOutsideCountry: Number(input.shippingOutsideCountry),
  };
}

export function buildShippingChargesUpdateRequest(
  input: Required<{ [K in keyof ShippingChargesUpdateRequest]: number }>,
): ShippingChargesUpdateRequest {
  return {
    shippingWithinCity: Number(input.shippingWithinCity),
    shippingWithinCountry: Number(input.shippingWithinCountry),
    shippingOutsideCountry: Number(input.shippingOutsideCountry),
  };
}

/** Shipping shown in the bag before the order is placed. The API computes the charged amount. */
export function deliveryShippingAmount(
  method: DeliveryMethod,
  destination: DeliveryDestination,
  settings: Pick<
    StoreAddRequest,
    "shippingWithinCity" | "shippingWithinCountry" | "shippingOutsideCountry"
  >,
) {
  if (method !== DeliveryMethodValue.Delivery) return 0;
  if (destination === "Mombasa") return settings.shippingWithinCity;
  if (destination === "Other in Kenya") return settings.shippingWithinCountry;
  return settings.shippingOutsideCountry;
}
