import { describe, expect, it } from "vitest";
import { isValidEmail, passwordProblem } from "@/lib/accounts";
import { buildAdminAddRequest, buildUserAddRequest } from "@/lib/contracts";

describe("order email", () => {
  it("accepts a proper email", () => expect(isValidEmail("client@anzars.com")).toBe(true));
  it("rejects an email without a domain", () => expect(isValidEmail("client@")).toBe(false));
});

describe("passwords follow the API's rules", () => {
  it("rejects passwords shorter than 8 characters", () =>
    expect(passwordProblem("Ab1!")).not.toBe(""));
  it("requires an upper case letter", () => expect(passwordProblem("atelier2026!")).not.toBe(""));
  it("requires a lower case letter", () => expect(passwordProblem("ATELIER2026!")).not.toBe(""));
  it("requires a number", () => expect(passwordProblem("Atelier!!")).not.toBe(""));
  it("requires a symbol", () => expect(passwordProblem("Atelier2026")).not.toBe(""));
  it("accepts 8+ characters with upper, lower, a number and a symbol", () =>
    expect(passwordProblem("Atelier2026!")).toBe(""));
});

const person = {
  firstName: " Amina ",
  lastName: "Hassan",
  email: "Amina@Example.com",
  password: "Atelier2026!",
  confirmPassword: "Atelier2026!",
};

describe("account requests", () => {
  it("public sign-up always submits the fixed Customer role", () => {
    expect(buildUserAddRequest(person).role).toBe("Customer");
  });

  it("admin-create sends the sign-up body with the Admin role", () => {
    expect(buildAdminAddRequest(person)).toEqual({
      firstName: "Amina",
      lastName: "Hassan",
      email: "amina@example.com",
      role: "Admin",
      password: "Atelier2026!",
      confirmPassword: "Atelier2026!",
    });
  });
});
