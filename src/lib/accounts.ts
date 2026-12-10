import { buildUserAddRequest, type SignInRequest, type UserAddRequest } from "@/lib/contracts";

export type Account = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
};
export const ACCOUNTS_KEY = "anzars-accounts-v1";
export const SESSION_KEY = "anzars-session-v1";
export const OWNER_KEY = "anzars-owner-v1";
export const OWNER_SESSION_KEY = "anzars-owner-session-v1";

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function passwordProblem(password: string) {
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password))
    return "Include at least one letter and one number.";
  return "";
}

export async function hashPassword(password: string, email: string) {
  const bytes = new TextEncoder().encode(`anzars:${normalizeEmail(email)}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function readAccounts(): Account[] {
  try {
    return JSON.parse(window.localStorage.getItem(ACCOUNTS_KEY) ?? "[]") as Account[];
  } catch {
    return [];
  }
}

export function writeAccounts(accounts: Account[]) {
  window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function currentAccount(): Account | null {
  try {
    const id = window.localStorage.getItem(SESSION_KEY);
    return id ? (readAccounts().find((account) => account.id === id) ?? null) : null;
  } catch {
    return null;
  }
}

export async function registerAccount(
  input: Omit<UserAddRequest, "role">,
): Promise<Account | string> {
  const request = buildUserAddRequest(input);
  if (!request.firstName || !request.lastName) return "Enter your first and last name.";
  if (!isValidEmail(request.email)) return "Enter a valid email address.";
  const problem = passwordProblem(request.password);
  if (problem) return problem;
  if (request.password !== request.confirmPassword) return "Your passwords don't match.";
  const accounts = readAccounts();
  if (accounts.some((account) => account.email === request.email))
    return "An account with this email already exists. Sign in instead.";
  const account: Account = {
    id: `client-${Date.now()}`,
    name: `${request.firstName} ${request.lastName}`,
    email: request.email,
    passwordHash: await hashPassword(request.password, request.email),
    createdAt: new Date().toISOString(),
  };
  writeAccounts([...accounts, account]);
  window.localStorage.setItem(SESSION_KEY, account.id);
  window.dispatchEvent(new Event("anzars:session"));
  return account;
}

export async function signIn(request: SignInRequest): Promise<Account | string> {
  const email = normalizeEmail(request.email);
  const account = readAccounts().find((item) => item.email === email);
  if (!account || account.passwordHash !== (await hashPassword(request.password, email)))
    return "The email or password is incorrect.";
  window.localStorage.setItem(SESSION_KEY, account.id);
  window.dispatchEvent(new Event("anzars:session"));
  return account;
}

export function signOut() {
  window.localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event("anzars:session"));
}
