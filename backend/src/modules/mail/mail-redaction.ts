import type { Prisma } from "../../generated/prisma/client";
import type { PrismaService } from "../../prisma/prisma.service";
import type { MailTemplateName } from "./templates";

/** Templates whose body carries a one-time link (reset, verify, newsletter confirm). */
export const TOKEN_MAIL_TEMPLATES: readonly MailTemplateName[] = ["verify-email", "password-reset", "newsletter-confirm"];

export const REDACTED_BODY = "[removed: contained a one-time link]";

/** Replacement values written over a stored token mail (the link fields of `data` are dropped). */
export function redactedMailFields(data: unknown): { bodyText: string; bodyHtml: null; data: Prisma.InputJsonObject } {
  const kept: Record<string, Prisma.InputJsonValue> = {};
  if (data && typeof data === "object") {
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (!/url|token|link/i.test(k) && v !== null && v !== undefined) kept[k] = v as Prisma.InputJsonValue;
    }
  }
  return { bodyText: REDACTED_BODY, bodyHtml: null, data: { ...kept, redacted: true } };
}

/**
 * Retention for token mails kept in the outbox (MAIL_TRANSPORT=outbox, where the stored link is the only delivery):
 * after `olderThan` the body and link fields are overwritten. Rows stay (status, recipient, template) until the normal
 * outbox purge. Returns the number of rows scrubbed.
 */
export async function scrubTokenMails(prisma: PrismaService, olderThan: Date): Promise<number> {
  const rows = await prisma.emailOutbox.findMany({
    where: { template: { in: [...TOKEN_MAIL_TEMPLATES] }, createdAt: { lt: olderThan }, NOT: { bodyText: REDACTED_BODY } },
    select: { id: true, data: true },
    take: 500,
  });
  for (const r of rows) {
    await prisma.emailOutbox.update({ where: { id: r.id }, data: redactedMailFields(r.data) });
  }
  return rows.length;
}
