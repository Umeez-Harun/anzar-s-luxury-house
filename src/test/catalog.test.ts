import { describe, expect, it } from "vitest";
import type { ProductResponse } from "@/lib/api/types";
import {
  couponDiscountEstimate,
  effectivePrice,
  isOnOffer,
  lineSubtotal,
  nextOrderStatus,
  totalStock,
} from "@/lib/catalog";

const product: ProductResponse = {
  id: "p1",
  name: "Noor Abaya",
  description: "",
  unitPrice: 7500,
  wholeSalePrice: 5000,
  salePrice: null,
  offerStart: null,
  offerEnd: null,
  categoryID: "c1",
  variants: [
    { id: "v1", productID: "p1", size: "M", color: "Black", stock: 3 },
    { id: "v2", productID: "p1", size: "L", color: "Black", stock: 2 },
  ],
  images: [],
};

const now = new Date("2026-12-10T12:00:00");

describe("catalogue pricing", () => {
  it("uses the unit price without an offer", () => {
    expect(effectivePrice(product, now)).toBe(7500);
  });

  it("uses the sale price only inside the offer dates", () => {
    const onSale = {
      ...product,
      salePrice: 6000,
      offerStart: "2026-12-01",
      offerEnd: "2026-12-31",
    };
    expect(isOnOffer(onSale, now)).toBe(true);
    expect(effectivePrice(onSale, now)).toBe(6000);
    expect(effectivePrice({ ...onSale, offerEnd: "2026-12-05" }, now)).toBe(7500);
  });

  it("sums stock across variants", () => {
    expect(totalStock(product)).toBe(5);
  });

  it("totals bag lines", () => {
    expect(
      lineSubtotal([
        { unitPrice: 100, quantity: 2 },
        { unitPrice: 50.5, quantity: 1 },
      ]),
    ).toBe(250.5);
  });
});

describe("coupon estimate", () => {
  const base = { minOrderAmount: 0, maxDiscountAmount: 0, discountValue: 10 };
  it("applies a percentage with its cap", () => {
    expect(couponDiscountEstimate({ ...base, discountType: "Percentage" }, 1000, 0)).toBe(100);
    expect(
      couponDiscountEstimate(
        { ...base, discountType: "Percentage", maxDiscountAmount: 50 },
        1000,
        0,
      ),
    ).toBe(50);
  });
  it("respects the minimum order", () => {
    expect(
      couponDiscountEstimate({ ...base, discountType: "Fixed", minOrderAmount: 5000 }, 1000, 0),
    ).toBe(0);
  });
  it("waives shipping for a free-shipping code", () => {
    expect(couponDiscountEstimate({ ...base, discountType: "FreeShipping" }, 1000, 250)).toBe(250);
  });
});

describe("order status steps", () => {
  it("moves Processing → Shipped → Delivered only", () => {
    expect(nextOrderStatus("Processing")).toBe("Shipped");
    expect(nextOrderStatus("Shipped")).toBe("Delivered");
    expect(nextOrderStatus("Pending")).toBeNull();
    expect(nextOrderStatus("Delivered")).toBeNull();
  });
});
