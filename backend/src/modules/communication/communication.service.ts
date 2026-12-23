import { Inject, Injectable, Logger } from "@nestjs/common";
import { AppError, type Page } from "@/common/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { appConfig, type AppConfig } from "@/config/app.config";
import { PrismaService } from "@/prisma/prisma.service";
import { AuditService } from "@/modules/audit/audit.service";
import { MailService } from "@/modules/mail/mail.service";
import { notFound, paging, toCsv, toPage } from "../admin-dashboard/admin-common";
import type { AuditContext } from "../admin-dashboard/audit-context";
import { CONFIRM_TOKEN_TTL_MS, canTransitionContact, hashToken, maskEmail, newToken } from "./communication.rules";
import type { ContactDto, ContactListQueryDto, NewsletterDto, SubscriberListQueryDto, UpdateContactDto } from "./dto/communication.dto";

export interface ClientInfo {
  ip?: string | null;
  userAgent?: string | null;
}

const TOKEN_INVALID = () => new AppError(400, "TOKEN_INVALID", "লিংকটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে।");

@Injectable()
export class CommunicationService {
  private readonly logger = new Logger(CommunicationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    @Inject(appConfig.KEY) private readonly app: AppConfig,
  ) {}

  // ---------------- Public: contact ----------------

  /** Stores a contact message. Honeypot submissions are acknowledged identically but not stored. */
  async submitContact(dto: ContactDto, client: ClientInfo): Promise<{ status: "received" }> {
    if (dto.website && dto.website.trim() !== "") {
      this.logger.warn({ reason: "honeypot" }, "contact submission dropped");
      return { status: "received" };
    }
    await this.prisma.contactSubmission.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone ? dto.phone : null,
        subject: dto.subject,
        message: dto.message,
        ip: client.ip?.slice(0, 64) ?? null,
        userAgent: client.userAgent?.slice(0, 512) ?? null,
      },
    });
    return { status: "received" };
  }

  // ---------------- Public: newsletter (double opt-in) ----------------

  /**
   * Always answers the same way (202) so the endpoint cannot be used to discover who is subscribed.
   * Already-confirmed addresses get no new mail. Everyone else gets a fresh confirmation link (48 h).
   */
  async subscribe(dto: NewsletterDto, client: ClientInfo): Promise<{ status: "pending_confirmation" }> {
    const ack = { status: "pending_confirmation" as const };
    if (dto.website && dto.website.trim() !== "") {
      this.logger.warn({ reason: "honeypot" }, "newsletter signup dropped");
      return ack;
    }
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.newsletterSubscriber.findUnique({ where: { email } });
    if (existing?.status === "CONFIRMED") return ack;

    const confirm = newToken();
    const data = {
      status: "PENDING" as const,
      confirmTokenHash: confirm.hash,
      confirmTokenExpiresAt: new Date(Date.now() + CONFIRM_TOKEN_TTL_MS),
      consentAt: new Date(),
      consentIp: client.ip?.slice(0, 64) ?? null,
      consentSource: dto.source?.slice(0, 80) ?? null,
      unsubscribedAt: null,
    };
    await this.prisma.newsletterSubscriber.upsert({ where: { email }, create: { email, ...data }, update: data });
    const confirmUrl = `${this.app.appUrl}/newsletter/confirm?token=${encodeURIComponent(confirm.token)}`;
    await this.mail.send({ to: email, template: "newsletter-confirm", data: { confirmUrl } });
    return ack;
  }

  /** Confirms a subscription and issues an unsubscribe token (shown on the confirmation page). */
  async confirm(token: string): Promise<{ status: "CONFIRMED"; email: string; unsubscribeToken: string }> {
    if (!token || token.length < 20 || token.length > 200) throw TOKEN_INVALID();
    const sub = await this.prisma.newsletterSubscriber.findUnique({ where: { confirmTokenHash: hashToken(token) } });
    if (!sub || !sub.confirmTokenExpiresAt || sub.confirmTokenExpiresAt <= new Date()) throw TOKEN_INVALID();
    const unsubscribe = newToken();
    await this.prisma.newsletterSubscriber.update({
      where: { id: sub.id },
      data: {
        status: "CONFIRMED",
        confirmedAt: new Date(),
        confirmTokenHash: null,
        confirmTokenExpiresAt: null,
        unsubscribeTokenHash: unsubscribe.hash,
        unsubscribedAt: null,
      },
    });
    return { status: "CONFIRMED", email: maskEmail(sub.email), unsubscribeToken: unsubscribe.token };
  }

  async unsubscribe(token: string): Promise<{ status: "UNSUBSCRIBED" }> {
    const sub = await this.prisma.newsletterSubscriber.findUnique({ where: { unsubscribeTokenHash: hashToken(token) } });
    if (!sub) throw TOKEN_INVALID();
    if (sub.status !== "UNSUBSCRIBED") {
      await this.prisma.newsletterSubscriber.update({
        where: { id: sub.id },
        data: { status: "UNSUBSCRIBED", unsubscribedAt: new Date() },
      });
    }
    return { status: "UNSUBSCRIBED" };
  }

  // ---------------- Admin: contact submissions ----------------

  async listContacts(q: ContactListQueryDto): Promise<Page<unknown>> {
    const { page, pageSize, skip, take } = paging(q);
    const where: Prisma.ContactSubmissionWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}),
      ...(q.q
        ? {
            OR: [
              { name: { contains: q.q, mode: "insensitive" } },
              { email: { contains: q.q, mode: "insensitive" } },
              { subject: { contains: q.q, mode: "insensitive" } },
              { phone: { contains: q.q } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.contactSubmission.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        select: { id: true, name: true, email: true, phone: true, subject: true, status: true, createdAt: true, resolvedAt: true },
      }),
      this.prisma.contactSubmission.count({ where }),
    ]);
    return toPage(items, total, page, pageSize);
  }

  async getContact(id: string) {
    const row = await this.prisma.contactSubmission.findUnique({
      where: { id },
      include: { handledBy: { select: { id: true, fullName: true, email: true } } },
    });
    if (!row) throw notFound("বার্তাটি");
    return row;
  }

  async updateContact(id: string, dto: UpdateContactDto, ctx: AuditContext) {
    const existing = await this.getContact(id);
    if (dto.status && !canTransitionContact(existing.status, dto.status)) {
      const message = "এই অবস্থায় পরিবর্তন করা যাবে না।";
      throw new AppError(409, "CONFLICT", message, { fieldErrors: { status: message } });
    }
    const statusChanged = dto.status !== undefined && dto.status !== existing.status;
    const updated = await this.prisma.contactSubmission.update({
      where: { id },
      data: {
        status: dto.status,
        internalNote: dto.internalNote,
        handledById: ctx.actorId,
        ...(statusChanged ? { resolvedAt: dto.status === "RESOLVED" ? new Date() : null } : {}),
      },
      include: { handledBy: { select: { id: true, fullName: true, email: true } } },
    });
    await this.audit.record({
      ...ctx,
      action: "contact.update",
      entityType: "ContactSubmission",
      entityId: id,
      metadata: { ...(statusChanged ? { from: existing.status, to: dto.status } : {}), noteChanged: dto.internalNote !== undefined },
    });
    return updated;
  }

  // ---------------- Admin: newsletter subscribers ----------------

  async listSubscribers(q: SubscriberListQueryDto): Promise<Page<unknown>> {
    const { page, pageSize, skip, take } = paging(q);
    const where: Prisma.NewsletterSubscriberWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { email: { contains: q.q.toLowerCase() } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.newsletterSubscriber.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        select: {
          id: true,
          email: true,
          status: true,
          consentAt: true,
          consentSource: true,
          confirmedAt: true,
          unsubscribedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.newsletterSubscriber.count({ where }),
    ]);
    return toPage(items, total, page, pageSize);
  }

  /** CSV of CONFIRMED subscribers only (consent proven by double opt-in). The export itself is audited. */
  async exportConfirmedCsv(ctx: AuditContext): Promise<{ filename: string; csv: string; count: number }> {
    const rows = await this.prisma.newsletterSubscriber.findMany({
      where: { status: "CONFIRMED" },
      orderBy: { confirmedAt: "asc" },
      select: { email: true, confirmedAt: true, consentAt: true, consentSource: true },
    });
    const csv = toCsv(
      ["email", "confirmed_at", "consent_at", "source"],
      rows.map((r) => [r.email, r.confirmedAt, r.consentAt, r.consentSource ?? ""]),
    );
    await this.audit.record({
      ...ctx,
      action: "newsletter.export",
      entityType: "NewsletterSubscriber",
      entityId: null,
      metadata: { count: rows.length },
    });
    const date = new Date().toISOString().slice(0, 10);
    return { filename: `newsletter-subscribers-${date}.csv`, csv, count: rows.length };
  }

  async adminUnsubscribe(id: string, ctx: AuditContext) {
    const sub = await this.prisma.newsletterSubscriber.findUnique({ where: { id } });
    if (!sub) throw notFound("সাবস্ক্রাইবার");
    const select = { id: true, email: true, status: true, confirmedAt: true, unsubscribedAt: true } as const;
    if (sub.status === "UNSUBSCRIBED") return this.prisma.newsletterSubscriber.findUniqueOrThrow({ where: { id }, select });
    const updated = await this.prisma.newsletterSubscriber.update({
      where: { id },
      data: { status: "UNSUBSCRIBED", unsubscribedAt: new Date(), confirmTokenHash: null, confirmTokenExpiresAt: null },
      select,
    });
    await this.audit.record({
      ...ctx,
      action: "newsletter.unsubscribe",
      entityType: "NewsletterSubscriber",
      entityId: id,
      metadata: { from: sub.status },
    });
    return updated;
  }
}
