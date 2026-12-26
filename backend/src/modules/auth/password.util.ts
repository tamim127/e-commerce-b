import { hash, verify } from "@node-rs/argon2";

/**
 * argon2id (the @node-rs/argon2 default algorithm) with OWASP-recommended parameters
 * (m=19 MiB, t=2, p=1). Tests assert the `$argon2id$` prefix.
 */
const ARGON_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 } as const;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

let dummyHashPromise: Promise<string> | undefined;
/**
 * Verifying against a dummy hash when the email is unknown keeps login timing similar for
 * existing and non-existing accounts (no user enumeration via timing).
 */
export async function burnPasswordVerification(password: string): Promise<void> {
  dummyHashPromise ??= hashPassword("dummy-password-for-timing-1");
  await verifyPassword(await dummyHashPromise, password);
}

/**
 * Same rule as the storefront register form: 8+ characters, at least one digit and one non-digit,
 * no leading/trailing whitespace. Returns a Bengali error message or null.
 */
export function passwordPolicyError(password: unknown): string | null {
  if (typeof password !== "string" || password.length < PASSWORD_MIN) return "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে";
  if (password.length > PASSWORD_MAX) return "পাসওয়ার্ডটি অনেক লম্বা";
  if (!/\d/.test(password) || !/\D/.test(password) || password.trim().length !== password.length) {
    return "পাসওয়ার্ডে অক্ষর ও সংখ্যা থাকতে হবে এবং শুরুতে বা শেষে ফাঁকা থাকা যাবে না";
  }
  return null;
}

/** Stricter policy for staff/admin accounts created by the CLI: 12+ chars, upper, lower, digit, symbol. */
export function strongPasswordError(password: string): string | null {
  if (password.length < 12) return "Password must be at least 12 characters";
  if (password.length > PASSWORD_MAX) return "Password is too long";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return "Password must contain upper-case, lower-case, digit and symbol characters";
  }
  if (/^(.)\1+$/.test(password) || /password|123456|qwerty|admin/i.test(password)) return "Password is too common";
  return null;
}
