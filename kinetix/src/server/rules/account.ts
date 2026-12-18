export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// shortcut: a short bundled list, replace with a full breached-password corpus before production.
const COMPROMISED = new Set([
  "passwordpassword", "password12345678", "password123456789", "123456789012345", "1234567890123456", "qwertyuiopasdfgh",
  "qwertyuiop12345", "iloveyouiloveyou", "letmeinletmeinletmein", "administrator123", "aaaaaaaaaaaaaaa", "111111111111111",
  "000000000000000", "correcthorsebatterystaple", "welcome123456789", "qwerty123456789",
]);

/** Returns the reason a password is refused, or null when it is acceptable. */
export function checkPassword(password: string): string | null {
  if (password.length < 15) return "Use at least 15 characters. Spaces are allowed.";
  if (password.length > 128) return "Use at most 128 characters.";
  if (COMPROMISED.has(password.toLowerCase())) return "This password is known to be compromised. Choose another.";
  return null;
}
