export type Account = { id: string; name: string; email: string; passwordHash: string; createdAt: string };
export type PaymentMethod = "Credit / Debit Card" | "Stripe" | "PayPal" | "Wire / Invoice";
export const PAYMENT_METHODS: PaymentMethod[] = ["Credit / Debit Card", "Stripe", "PayPal", "Wire / Invoice"];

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
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Include at least one letter and one number.";
  return "";
}

export async function hashPassword(password: string, email: string) {
  const bytes = new TextEncoder().encode(`anzars:${normalizeEmail(email)}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function cardNumberValid(number: string) {
  const digits = number.replace(/\s+/g, "");
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  for (let index = 0; index < digits.length; index++) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) { digit *= 2; if (digit > 9) digit -= 9; }
    sum += digit;
  }
  return sum % 10 === 0;
}

export function readAccounts(): Account[] {
  try { return JSON.parse(window.localStorage.getItem(ACCOUNTS_KEY) ?? "[]") as Account[]; } catch { return []; }
}

export function writeAccounts(accounts: Account[]) {
  window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function currentAccount(): Account | null {
  try {
    const id = window.localStorage.getItem(SESSION_KEY);
    return id ? readAccounts().find((account) => account.id === id) ?? null : null;
  } catch { return null; }
}

export async function registerAccount(name: string, email: string, password: string): Promise<Account | string> {
  if (!name.trim()) return "Please share your name.";
  if (!isValidEmail(email)) return "Enter a valid email address.";
  const problem = passwordProblem(password);
  if (problem) return problem;
  const accounts = readAccounts();
  if (accounts.some((account) => account.email === normalizeEmail(email))) return "An account with this email already exists. Sign in instead.";
  const account: Account = { id: `client-${Date.now()}`, name: name.trim(), email: normalizeEmail(email), passwordHash: await hashPassword(password, email), createdAt: new Date().toISOString() };
  writeAccounts([...accounts, account]);
  window.localStorage.setItem(SESSION_KEY, account.id);
  window.dispatchEvent(new Event("anzars:session"));
  return account;
}

export async function signIn(email: string, password: string): Promise<Account | string> {
  const account = readAccounts().find((item) => item.email === normalizeEmail(email));
  if (!account || account.passwordHash !== await hashPassword(password, email)) return "The email or password is incorrect.";
  window.localStorage.setItem(SESSION_KEY, account.id);
  window.dispatchEvent(new Event("anzars:session"));
  return account;
}

export function signOut() {
  window.localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event("anzars:session"));
}
