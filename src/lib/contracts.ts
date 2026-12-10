export type SignInRequest = {
  email: string;
  password: string;
};

export type UserAddRequest = {
  firstName: string;
  lastName: string;
  email: string;
  role: "Customer";
  password: string;
  confirmPassword: string;
};

export type ProductAddRequest = {
  Name: string;
  Description: string;
  unitPrice: number;
  wholeSalePrice: number;
  categoryID: string;
};

export type VariantAddRequest = {
  productID: string;
  size: string;
  color: string;
  stock: number;
};

export type CategoryAddRequest = {
  Name: string;
  Description: string;
};

export type CouponAddRequest = {
  discountType: "Percentage" | "fixed";
  expiry: string;
  MinOrderAmount: number;
  discountValue: number;
  maxDiscountAmount: number;
};

export type ImageAddRequest = {
  productID: string;
  image: File;
  isPrimary: boolean;
};

export type AddressAddRequest = {
  fullname: string;
  phoneno: string;
  street: string;
  city: string;
  postalCode: string | null;
  country: string;
};

export type DeliveryMethod = "In Store Pick-up" | "delivery";

export type OrderAddRequest = {
  coupon: string | null;
  guestEmail: string | null;
  DeliveryMethod: DeliveryMethod;
  addressID: string | null;
  addressAddRequest: AddressAddRequest | null;
};

export type StoreAddRequest = {
  storeName: string;
  email: string;
  phoneNo: string;
  country: string;
  city: string;
  shippingWithinCity: number;
  shippingWithinCountry: number;
  shippingOutsideCountry: number;
};

export const DELIVERY_COUNTRIES = ["Uganda", "Tanzania", "Ethiopia", "Somalia"] as const;
export type DeliveryDestination = "Mombasa" | "Other in Kenya" | "Outside Kenya";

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

export function buildProductAddRequest(input: ProductAddRequest): ProductAddRequest {
  return {
    Name: input.Name.trim(),
    Description: input.Description.trim(),
    unitPrice: Number(input.unitPrice),
    wholeSalePrice: Number(input.wholeSalePrice),
    categoryID: input.categoryID,
  };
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
    stock: Math.max(0, Math.trunc(stock)),
  };
}

export function buildCategoryAddRequest(input: CategoryAddRequest): CategoryAddRequest {
  return { Name: input.Name.trim(), Description: input.Description.trim() };
}

export function buildCouponAddRequest(input: CouponAddRequest): CouponAddRequest {
  return {
    discountType: input.discountType,
    expiry: input.expiry,
    MinOrderAmount: Number(input.MinOrderAmount),
    discountValue: Number(input.discountValue),
    maxDiscountAmount: Number(input.maxDiscountAmount),
  };
}

export function buildAddressAddRequest(input: AddressAddRequest): AddressAddRequest {
  return {
    fullname: input.fullname.trim(),
    phoneno: input.phoneno.trim(),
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

export function buildOrderAddRequest(
  input: Omit<OrderAddRequest, "addressAddRequest" | "addressID"> &
    Partial<Pick<OrderAddRequest, "addressAddRequest" | "addressID">>,
): OrderAddRequest {
  return {
    coupon: input.coupon,
    guestEmail: input.guestEmail,
    DeliveryMethod: input.DeliveryMethod,
    addressID: input.addressID ?? null,
    addressAddRequest:
      input.DeliveryMethod === "delivery" ? (input.addressAddRequest ?? null) : null,
  };
}

export function buildStoreAddRequest(input: StoreAddRequest): StoreAddRequest {
  return {
    storeName: input.storeName.trim(),
    email: input.email.trim().toLowerCase(),
    phoneNo: input.phoneNo.trim(),
    country: input.country.trim(),
    city: input.city.trim(),
    shippingWithinCity: Number(input.shippingWithinCity),
    shippingWithinCountry: Number(input.shippingWithinCountry),
    shippingOutsideCountry: Number(input.shippingOutsideCountry),
  };
}

export function deliveryShippingAmount(
  method: DeliveryMethod,
  destination: DeliveryDestination,
  settings: Pick<
    StoreAddRequest,
    "shippingWithinCity" | "shippingWithinCountry" | "shippingOutsideCountry"
  >,
) {
  if (method === "In Store Pick-up") return 0;
  if (destination === "Mombasa") return settings.shippingWithinCity;
  if (destination === "Other in Kenya") return settings.shippingWithinCountry;
  return settings.shippingOutsideCountry;
}
