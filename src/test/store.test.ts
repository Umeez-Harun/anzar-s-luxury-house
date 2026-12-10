import { describe, expect, it } from "vitest";
import { initialStore, volumeDiscountTotal, type CartLine } from "@/lib/store";

describe("automatic volume pricing", () => {
  it("applies a 10% discount to an eligible product at ten pieces", () => {
    const lines: CartLine[] = [{ productId: "jewel-01", quantity: 10 }];
    expect(volumeDiscountTotal(lines, initialStore.products)).toBe(385);
  });

  it("does not apply a volume discount below ten pieces", () => {
    const lines: CartLine[] = [{ productId: "jewel-01", quantity: 9 }];
    expect(volumeDiscountTotal(lines, initialStore.products)).toBe(0);
  });

  it("does not discount products not marked as volume eligible", () => {
    const lines: CartLine[] = [{ productId: "bag-01", quantity: 10 }];
    expect(volumeDiscountTotal(lines, initialStore.products)).toBe(0);
  });
});
