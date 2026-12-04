export type SignInRequest = {
  email: string;
  password: string;
};

export type UserAddRequest = {
  firstName: string;
  lastName: string;
  email: string;
  role: string;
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

export type DeliveryMethod = "Store" | "Pick-up" | "delivery";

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

export function buildVariantAddRequest(
  productID: string,
  size: string,
  color: string,
  stock: number,
): VariantAddRequest {
  return { productID, size: size.trim(), color: color.trim(), stock: Math.trunc(stock) };
}

export function buildImageAddRequest(
  productID: string,
  image: File,
  isPrimary: boolean,
): ImageAddRequest {
  return { productID, image, isPrimary };
}

export function buildOrderAddRequest(input: OrderAddRequest): OrderAddRequest {
  return {
    coupon: input.coupon,
    guestEmail: input.guestEmail,
    DeliveryMethod: input.DeliveryMethod,
    addressID: input.addressID,
    addressAddRequest: input.addressAddRequest,
  };
}