import { describe, expect, it } from "vitest";
import { cardNumberValid, isValidEmail, passwordProblem } from "@/lib/accounts";

describe("order email", () => {
  it("accepts a proper email", () => expect(isValidEmail("client@anzars.com")).toBe(true));
  it("rejects an email without a domain", () => expect(isValidEmail("client@")).toBe(false));
});

describe("account passwords", () => {
  it("rejects passwords shorter than 8 characters", () => expect(passwordProblem("abc12")).not.toBe(""));
  it("accepts a letter-and-number password of 8+", () => expect(passwordProblem("atelier2026")).toBe(""));
});

describe("debit / credit card numbers", () => {
  it("accepts a valid test card", () => expect(cardNumberValid("4242 4242 4242 4242")).toBe(true));
  it("rejects a mistyped card", () => expect(cardNumberValid("4242 4242 4242 4241")).toBe(false));
});
