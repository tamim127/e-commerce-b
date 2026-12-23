import { createHash, randomBytes } from "node:crypto";
import type { ContactStatusValue } from "./dto/communication.dto";

/** Allowed contact-submission status changes (staff workflow). Same-status updates (note only) are always allowed. */
export const CONTACT_TRANSITIONS: Record<ContactStatusValue, readonly ContactStatusValue[]> = {
  NEW: ["IN_PROGRESS", "RESOLVED", "SPAM"],
  IN_PROGRESS: ["RESOLVED", "SPAM", "NEW"],
  RESOLVED: ["IN_PROGRESS"],
  SPAM: ["NEW"],
};

export function canTransitionContact(from: ContactStatusValue, to: ContactStatusValue): boolean {
  return from === to || CONTACT_TRANSITIONS[from].includes(to);
}

/** Opaque URL-safe token (256 bits) and its SHA-256 hex hash; only the hash is stored. */
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Double-opt-in confirmation links are valid for 48 hours. */
export const CONFIRM_TOKEN_TTL_MS = 48 * 60 * 60 * 1000;

/** Rate limit for public contact/newsletter forms: 5 requests per 10 minutes per IP (API_CONTRACTS.md). */
export const FORM_RATE_LIMIT = { limit: 5, windowMs: 10 * 60 * 1000 } as const;

/** "rahim@example.test" -> "ra***@example.test" for public confirmation responses. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}
