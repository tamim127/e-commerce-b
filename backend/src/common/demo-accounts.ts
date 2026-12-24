/**
 * Demo-account guard (security audit M7). Synthetic accounts (`*@example.test`, other reserved/example domains) must never be
 * created in a production database, least of all staff/admin ones with predictable names. Seed scripts call
 * `assertSeedableAccount(email)` for every account they create; `prisma/seed.ts` also scans the target database.
 */
const DEMO_DOMAINS = new Set(["example.com", "example.org", "example.net", "example.test"]);
const DEMO_TLDS = new Set(["test", "example", "invalid", "localhost"]);

/** True for reserved/example domains (RFC 2606 / 6761) and local-part markers such as `demo@` or `admin@example...`. */
export function isDemoAccountEmail(email: string): boolean {
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return false;
  const domain = e.slice(at + 1);
  const tld = domain.slice(domain.lastIndexOf(".") + 1);
  return DEMO_DOMAINS.has(domain) || DEMO_TLDS.has(tld) || domain.endsWith(".example.com") || /^demo[._-]/.test(e.slice(0, at));
}

/** Throws when NODE_ENV=production and the address is a demo/example one. Returns the normalised email otherwise. */
export function assertSeedableAccount(email: string, nodeEnv: string | undefined = process.env.NODE_ENV): string {
  if (nodeEnv === "production" && isDemoAccountEmail(email)) {
    throw new Error(`refusing to create demo/example account "${email}" with NODE_ENV=production: use a real address owned by the shop`);
  }
  return email.trim().toLowerCase();
}
