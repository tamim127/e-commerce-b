import { Inject, Injectable, Logger } from "@nestjs/common";
import { appConfig, type AppConfig } from "../../config/app.config";
import { PrismaService } from "../../prisma/prisma.service";
import { scrubTokenMails } from "../mail/mail-redaction";

export interface RetentionResult {
  sessions: number;
  verificationTokens: number;
  resetTokens: number;
  idempotencyKeys: number;
  guestCarts: number;
  emailOutbox: number;
  tokenMailsScrubbed: number;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Rows deleted per statement, and statements per table per run (bounds lock time and run time). */
const BATCH = 500;
const MAX_BATCHES = 40;

/**
 * Data retention (security audit M4): removes rows nobody needs, in small batches so no run holds long locks.
 * Every purge is idempotent and resumable (the next run continues). Windows come from RETENTION_* settings.
 * See engineering/contracts/ops-retention.md.
 */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(appConfig.KEY) private readonly cfg: AppConfig,
  ) {}

  async run(now = new Date()): Promise<RetentionResult> {
    const r = this.cfg.retention;
    const tokenCutoff = new Date(now.getTime() - r.expiredTokensDays * DAY);
    const result: RetentionResult = {
      sessions: await this.batched(
        (take) =>
          this.prisma.session.findMany({
            where: {
              OR: [{ expiresAt: { lt: tokenCutoff } }, { absoluteExpiresAt: { lt: tokenCutoff } }, { revokedAt: { lt: tokenCutoff } }],
            },
            select: { id: true },
            take,
          }),
        (ids) => this.prisma.session.deleteMany({ where: { id: { in: ids } } }),
      ),
      verificationTokens: await this.batched(
        (take) =>
          this.prisma.emailVerificationToken.findMany({
            where: { OR: [{ expiresAt: { lt: tokenCutoff } }, { usedAt: { lt: tokenCutoff } }] },
            select: { id: true },
            take,
          }),
        (ids) => this.prisma.emailVerificationToken.deleteMany({ where: { id: { in: ids } } }),
      ),
      resetTokens: await this.batched(
        (take) =>
          this.prisma.passwordResetToken.findMany({
            where: { OR: [{ expiresAt: { lt: tokenCutoff } }, { usedAt: { lt: tokenCutoff } }] },
            select: { id: true },
            take,
          }),
        (ids) => this.prisma.passwordResetToken.deleteMany({ where: { id: { in: ids } } }),
      ),
      idempotencyKeys: await this.batched(
        (take) =>
          this.prisma.idempotencyKey.findMany({
            where: { createdAt: { lt: new Date(now.getTime() - r.idempotencyHours * HOUR) } },
            select: { id: true },
            take,
          }),
        (ids) => this.prisma.idempotencyKey.deleteMany({ where: { id: { in: ids } } }),
      ),
      // Anonymous carts only (a signed-in customer's cart is never purged here). Items cascade.
      guestCarts: await this.batched(
        (take) =>
          this.prisma.cart.findMany({
            where: { userId: null, updatedAt: { lt: new Date(now.getTime() - r.guestCartsDays * DAY) } },
            select: { id: true },
            take,
          }),
        (ids) => this.prisma.cart.deleteMany({ where: { id: { in: ids }, userId: null } }),
      ),
      emailOutbox: await this.batched(
        (take) =>
          this.prisma.emailOutbox.findMany({
            where: { createdAt: { lt: new Date(now.getTime() - r.emailOutboxDays * DAY) } },
            select: { id: true },
            take,
          }),
        (ids) => this.prisma.emailOutbox.deleteMany({ where: { id: { in: ids } } }),
      ),
      tokenMailsScrubbed: await scrubTokenMails(this.prisma, new Date(now.getTime() - r.tokenMailHours * HOUR)),
    };
    this.logger.log(result, "retention run finished");
    return result;
  }

  private async batched(
    find: (take: number) => Promise<Array<{ id: string }>>,
    remove: (ids: string[]) => Promise<{ count: number }>,
  ): Promise<number> {
    let total = 0;
    for (let i = 0; i < MAX_BATCHES; i++) {
      const rows = await find(BATCH);
      if (rows.length === 0) break;
      total += (await remove(rows.map((x) => x.id))).count;
      if (rows.length < BATCH) break;
    }
    return total;
  }
}
