import { describe, expect, it } from "vitest";
import { isValidEmail, passwordProblem } from "@/lib/accounts";
import { buildUserAddRequest } from "@/lib/contracts";

describe("order email", () => {
  it("accepts a proper email", () => expect(isValidEmail("client@anzars.com")).toBe(true));
  it("rejects an email without a domain", () => expect(isValidEmail("client@")).toBe(false));
});

describe("account passwords", () => {
  it("rejects passwords shorter than 8 characters", () =>
    expect(passwordProblem("abc12")).not.toBe(""));
  it("accepts a letter-and-number password of 8+", () =>
    expect(passwordProblem("atelier2026")).toBe(""));
});

describe("public sign-up request", () => {
  it("always submits the fixed Customer role", () => {
    const request = buildUserAddRequest({
      firstName: "Amina",
      lastName: "Hassan",
      email: "amina@example.com",
      password: "atelier2026",
      confirmPassword: "atelier2026",
    });
    expect(request.role).toBe("Customer");
  });
});
