// Pure helpers that turn API responses into what the storefront and atelier display.
import jewelleryImage from "@/assets/category-jewellery.jpg";
import handbagImage from "@/assets/category-handbags.jpg";
import readyToWearImage from "@/assets/category-ready-to-wear.jpg";
import footwearImage from "@/assets/category-footwear.jpg";
import { resolveApiAssetUrl, STORE_CURRENCY } from "@/lib/config";
import type {
  CategoryResponse,
  CouponResponse,
  OrderResponse,
  ProductResponse,
  VariantResponse,
} from "@/lib/api/types";

const fallbackImages = [jewelleryImage, handbagImage, readyToWearImage, footwearImage];

/** The API has no category image upload yet, so collections without one keep the house art. */
export function categoryImage(category: Pick<CategoryResponse, "imageUrl">, index: number) {
  return (
    resolveApiAssetUrl(category.imageUrl) ??
    fallbackImages[Math.abs(index) % fallbackImages.length] ??
    jewelleryImage
  );
}

export function categoryName(category: Pick<CategoryResponse, "name"> | undefined) {
  return category?.name?.trim() || "Collection";
}

export function productImage(product: Pick<ProductResponse, "images">, fallback: string) {
  const images = product.images ?? [];
  const primary = images.find((image) => image.isPrimary) ?? images[0];
  return resolveApiAssetUrl(primary?.imageUrl) ?? fallback;
}

function today(now: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** True while a sale price is set, lower than the regular price, and inside its offer dates. */
export function isOnOffer(
  product: Pick<ProductResponse, "unitPrice" | "salePrice" | "offerStart" | "offerEnd">,
  now = new Date(),
) {
  const { salePrice, unitPrice, offerStart, offerEnd } = product;
  if (salePrice === null || salePrice <= 0 || salePrice >= unitPrice) return false;
  const day = today(now);
  if (offerStart && offerStart.slice(0, 10) > day) return false;
  if (offerEnd && offerEnd.slice(0, 10) < day) return false;
  return true;
}

export function effectivePrice(
  product: Pick<ProductResponse, "unitPrice" | "salePrice" | "offerStart" | "offerEnd">,
  now = new Date(),
) {
  return isOnOffer(product, now) ? (product.salePrice as number) : product.unitPrice;
}

export function totalStock(product: Pick<ProductResponse, "variants">) {
  return (product.variants ?? []).reduce((sum, variant) => sum + Math.max(0, variant.stock), 0);
}

export function inStockVariants(product: Pick<ProductResponse, "variants">) {
  return (product.variants ?? []).filter((variant) => variant.stock > 0);
}

export function variantLabel(variant: Pick<VariantResponse, "size" | "color">) {
  return [variant.size, variant.color].filter(Boolean).join(" · ") || "One size";
}

export type PricedLine = { unitPrice: number; quantity: number };

export function lineSubtotal(lines: PricedLine[]) {
  return lines.reduce((total, line) => total + line.unitPrice * line.quantity, 0);
}

/**
 * Estimate of a coupon's saving shown in the bag. The API applies the real discount when the
 * order is placed; this mirrors the coupon's own fields (type, value, minimum, cap).
 */
export function couponDiscountEstimate(
  coupon: Pick<
    CouponResponse,
    "discountType" | "discountValue" | "minOrderAmount" | "maxDiscountAmount"
  >,
  subtotal: number,
  shipping: number,
) {
  if (subtotal <= 0 || subtotal < coupon.minOrderAmount) return 0;
  let discount = 0;
  if (coupon.discountType === "Percentage") discount = subtotal * (coupon.discountValue / 100);
  else if (coupon.discountType === "Fixed") discount = coupon.discountValue;
  else if (coupon.discountType === "FreeShipping") discount = shipping;
  discount = Math.min(discount, subtotal + shipping);
  return coupon.maxDiscountAmount > 0 ? Math.min(discount, coupon.maxDiscountAmount) : discount;
}

export function couponLabel(
  coupon: Pick<CouponResponse, "discountType" | "discountValue">,
  currency = STORE_CURRENCY,
) {
  if (coupon.discountType === "Percentage") return `${coupon.discountValue}% off`;
  if (coupon.discountType === "FreeShipping") return "Free shipping";
  return `${formatMoney(coupon.discountValue, currency)} off`;
}

export function formatMoney(amount: number, currency = STORE_CURRENCY) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(0)}`;
  }
}

export function shortId(id: string | null | undefined) {
  return id ? id.slice(0, 8).toUpperCase() : "—";
}

/** Orders carry no creation date; the payment date is the closest the API offers. */
export function orderDate(order: Pick<OrderResponse, "payment">) {
  return order.payment?.date ? new Date(order.payment.date) : null;
}

/** The next status PATCH /orders/status/{id} moves an order to, if it can move. */
export function nextOrderStatus(status: string | null | undefined) {
  if (status === "Processing") return "Shipped";
  if (status === "Shipped") return "Delivered";
  return null;
}
