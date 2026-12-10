import { describe, expect, it } from "vitest";
import {
  buildAddressAddRequest,
  buildCategoryAddRequest,
  buildCouponAddRequest,
  buildImageAddRequest,
  buildOrderAddRequest,
  buildProductAddRequest,
  buildVariantAddRequest,
  deliveryShippingAmount,
} from "@/lib/contracts";

describe("form request contracts", () => {
  it("keeps product prices as decimal amounts", () => {
    const request = buildProductAddRequest({
      Name: "Silk blouse",
      Description: "Natural silk",
      unitPrice: 148.75,
      wholeSalePrice: 125.5,
      categoryID: "ready",
    });
    expect(request.unitPrice).toBe(148.75);
    expect(request.wholeSalePrice).toBe(125.5);
  });

  it("adds the selected product ID to a variant and keeps stock an integer", () => {
    expect(buildVariantAddRequest("product-42", "M", "Black", 6.8)).toEqual({
      productID: "product-42",
      size: "M",
      color: "Black",
      stock: 6,
    });
  });

  it("adds the selected product ID to an uploaded image", () => {
    const image = new File(["image"], "front.jpg", { type: "image/jpeg" });
    const request = buildImageAddRequest("product-42", image, true);
    expect(request.productID).toBe("product-42");
    expect(request.isPrimary).toBe(true);
  });

  it("includes a category description in its request", () => {
    expect(
      buildCategoryAddRequest({ Name: "Objects", Description: "Small leather goods" }),
    ).toEqual({ Name: "Objects", Description: "Small leather goods" });
  });

  it("keeps coupon thresholds and caps as decimal amounts", () => {
    const request = buildCouponAddRequest({
      discountType: "Percentage",
      expiry: "2027-12-31",
      MinOrderAmount: 125.5,
      discountValue: 12.5,
      maxDiscountAmount: 45.75,
    });
    expect(request).toEqual({
      discountType: "Percentage",
      expiry: "2027-12-31",
      MinOrderAmount: 125.5,
      discountValue: 12.5,
      maxDiscountAmount: 45.75,
    });
  });

  it("keeps an optional postal code nullable inside the address request", () => {
    expect(
      buildAddressAddRequest({
        fullname: "Amina Hassan",
        phoneno: "+254700000000",
        street: "Old Town Road",
        city: "Mombasa",
        postalCode: "",
        country: "Kenya",
      }).postalCode,
    ).toBeNull();
  });

  it("nests delivery address data and sends no address for in-store pickup", () => {
    const address = {
      fullname: "Amina Hassan",
      phoneno: "+254700000000",
      street: "Old Town Road",
      city: "Mombasa",
      postalCode: null,
      country: "Kenya",
    };
    const delivery = buildOrderAddRequest({
      coupon: null,
      guestEmail: "amina@example.com",
      DeliveryMethod: "delivery",
      addressID: null,
      addressAddRequest: address,
    });
    expect(delivery.addressAddRequest).toEqual(address);
    expect(Object.keys(delivery)).not.toContain("city");
    const pickup = buildOrderAddRequest({
      coupon: null,
      guestEmail: "amina@example.com",
      DeliveryMethod: "In Store Pick-up",
      addressID: null,
      addressAddRequest: address,
    });
    expect(pickup.addressAddRequest).toBeNull();
  });

  it("uses the decimal shipping tier for each delivery destination and zero for pickup", () => {
    const rates = {
      shippingWithinCity: 12.5,
      shippingWithinCountry: 28.75,
      shippingOutsideCountry: 54.25,
    };
    expect(deliveryShippingAmount("In Store Pick-up", "Mombasa", rates)).toBe(0);
    expect(deliveryShippingAmount("delivery", "Mombasa", rates)).toBe(12.5);
    expect(deliveryShippingAmount("delivery", "Other in Kenya", rates)).toBe(28.75);
    expect(deliveryShippingAmount("delivery", "Outside Kenya", rates)).toBe(54.25);
  });
});
