// Client-side checks shown before a form is sent. The API applies its own rules as well.

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/** The API's password rules: 8+ characters with upper and lower case, a digit and a symbol. */
export const PASSWORD_RULES =
  "At least 8 characters, with an upper case letter, a lower case letter, a number and a symbol.";

export function passwordProblem(password: string) {
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[A-Z]/.test(password)) return "Include an upper case letter.";
  if (!/[a-z]/.test(password)) return "Include a lower case letter.";
  if (!/\d/.test(password)) return "Include a number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Include a symbol, such as ! or #.";
  return "";
}
