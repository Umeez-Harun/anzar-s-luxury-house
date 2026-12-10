import { describe, expect, it } from "vitest";
import { DeliveryMethodValue, DiscountTypeValue } from "@/lib/api/types";
import {
  buildAddressAddRequest,
  buildCategoryAddRequest,
  buildCouponAddRequest,
  buildImageAddRequest,
  buildOrderAddRequest,
  buildProductAddRequest,
  buildProductOfferRequest,
  buildShippingChargesUpdateRequest,
  buildVariantAddRequest,
  DELIVERY_COUNTRIES,
  deliveryShippingAmount,
  isValidPhone,
} from "@/lib/contracts";

const address = {
  fullName: "Amina Hassan",
  phoneNo: "+254700000000",
  street: "Old Town Road",
  city: "Mombasa",
  postalCode: null,
  country: "Kenya",
};

describe("request builders match the API spec", () => {
  it("builds ProductAddRequest with camelCase fields and decimal prices", () => {
    expect(
      buildProductAddRequest({
        name: " Silk blouse ",
        description: "Natural silk",
        unitPrice: 148.75,
        wholeSalePrice: 125.5,
        categoryID: "c-1",
      }),
    ).toEqual({
      name: "Silk blouse",
      description: "Natural silk",
      unitPrice: 148.75,
      wholeSalePrice: 125.5,
      categoryID: "c-1",
    });
  });

  it("adds the product ID to a variant and keeps stock an integer within 0–10000", () => {
    expect(buildVariantAddRequest("product-42", "M", "Black", 6.8)).toEqual({
      productID: "product-42",
      size: "M",
      color: "Black",
      stock: 6,
    });
    expect(buildVariantAddRequest("p", "M", "Black", 20000).stock).toBe(10000);
  });

  it("keeps the product ID on an uploaded image", () => {
    const image = new File(["image"], "front.jpg", { type: "image/jpeg" });
    expect(buildImageAddRequest("product-42", image, true)).toEqual({
      productID: "product-42",
      image,
      isPrimary: true,
    });
  });

  it("builds CategoryAddRequest with name and description", () => {
    expect(
      buildCategoryAddRequest({ name: "Objects ", description: "Small leather goods" }),
    ).toEqual({
      name: "Objects",
      description: "Small leather goods",
    });
  });

  it("sends the coupon discount type as the enum number", () => {
    expect(
      buildCouponAddRequest({
        discountType: DiscountTypeValue.Fixed,
        expiry: "2027-12-31",
        minOrderAmount: 125.5,
        discountValue: 12.5,
        maxDiscountAmount: 45.75,
      }),
    ).toEqual({
      discountType: 1,
      expiry: "2027-12-31",
      minOrderAmount: 125.5,
      discountValue: 12.5,
      maxDiscountAmount: 45.75,
    });
  });

  it("builds an offer request with sale price and dates", () => {
    expect(buildProductOfferRequest(99.5, "2026-12-01", "2026-12-31")).toEqual({
      salePrice: 99.5,
      offerStart: "2026-12-01",
      offerEnd: "2026-12-31",
    });
  });

  it("nulls an empty postal code and strips phone spacing", () => {
    const request = buildAddressAddRequest({
      ...address,
      phoneNo: "+254 700-000 000",
      postalCode: "",
    });
    expect(request.postalCode).toBeNull();
    expect(request.phoneNo).toBe("+254700000000");
  });

  it("validates the phone pattern ^\\+\\d{9,15}$", () => {
    expect(isValidPhone("+254700000000")).toBe(true);
    expect(isValidPhone("0700000000")).toBe(false);
    expect(isValidPhone("+12345")).toBe(false);
  });

  it("sends delivery as a number, nests the address, and sends no address for pick-up", () => {
    const delivery = buildOrderAddRequest({
      coupon: null,
      guestEmail: "Amina@Example.com",
      delivery: DeliveryMethodValue.Delivery,
      address,
    });
    expect(delivery).toEqual({
      coupon: null,
      guestEmail: "amina@example.com",
      delivery: 2,
      addressID: null,
      address,
    });
    const pickup = buildOrderAddRequest({
      coupon: "WELCOME",
      guestEmail: null,
      delivery: DeliveryMethodValue.PickUp,
      addressID: "saved-1",
      address,
    });
    expect(pickup).toEqual({
      coupon: "WELCOME",
      guestEmail: null,
      delivery: 1,
      addressID: null,
      address: null,
    });
  });

  it("sends a saved addressID instead of the address when one is used", () => {
    const request = buildOrderAddRequest({
      coupon: null,
      guestEmail: null,
      delivery: DeliveryMethodValue.Delivery,
      addressID: "saved-1",
      address,
    });
    expect(request.addressID).toBe("saved-1");
    expect(request.address).toBeNull();
  });

  it("builds the shipping charges update", () => {
    expect(
      buildShippingChargesUpdateRequest({
        shippingWithinCity: 250,
        shippingWithinCountry: 450,
        shippingOutsideCountry: 700,
      }),
    ).toEqual({ shippingWithinCity: 250, shippingWithinCountry: 450, shippingOutsideCountry: 700 });
  });

  it("only offers countries from the API's Country enum", () => {
    expect([...DELIVERY_COUNTRIES]).toEqual(["Uganda", "Tanzania", "Ethiopia"]);
  });

  it("uses the shipping tier for each destination and zero for pick-up", () => {
    const rates = {
      shippingWithinCity: 12.5,
      shippingWithinCountry: 28.75,
      shippingOutsideCountry: 54.25,
    };
    expect(deliveryShippingAmount(DeliveryMethodValue.PickUp, "Mombasa", rates)).toBe(0);
    expect(deliveryShippingAmount(DeliveryMethodValue.Delivery, "Mombasa", rates)).toBe(12.5);
    expect(deliveryShippingAmount(DeliveryMethodValue.Delivery, "Other in Kenya", rates)).toBe(
      28.75,
    );
    expect(deliveryShippingAmount(DeliveryMethodValue.Delivery, "Outside Kenya", rates)).toBe(
      54.25,
    );
  });
});
