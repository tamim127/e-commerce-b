import { Inject, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "@/prisma/prisma.service";
import { MAIL_TRANSPORT, type MailTransport } from "./mail.transport";
import { redactedMailFields, TOKEN_MAIL_TEMPLATES } from "./mail-redaction";
import { renderMail, type MailTemplateName, type MailTemplates } from "./templates";

export interface SendMailInput<K extends MailTemplateName = MailTemplateName> {
  to: string;
  template: K;
  data: MailTemplates[K];
}

export interface SendMailResult {
  id: string;
  status: "CAPTURED" | "SENT" | "FAILED";
}

/**
 * The only way modules send email. Every message is first written to EmailOutbox (status PENDING),
 * then handed to the configured transport:
 * - `outbox` (default; dev/test): nothing leaves the system, status becomes CAPTURED.
 * - `smtp`: disabled stub (see mail.transport.ts); the row is marked FAILED with the error.
 * send() never throws because of delivery: callers (register, password reset, orders) must not fail
 * a business operation because an email could not be delivered. Rendering/DB errors do throw.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
  ) {}

  get transportName(): string {
    return this.transport.name;
  }

  async send<K extends MailTemplateName>(input: SendMailInput<K>): Promise<SendMailResult> {
    const to = input.to.trim().toLowerCase();
    const rendered = renderMail(input.template, input.data);
    const row = await this.prisma.emailOutbox.create({
      data: {
        to,
        template: input.template,
        subject: rendered.subject,
        bodyText: rendered.text,
        bodyHtml: rendered.html,
        data: input.data as unknown as object,
        status: "PENDING",
        transport: this.transport.name,
      },
      select: { id: true },
    });
    try {
      const sent = await this.transport.deliver({ to, template: input.template, ...rendered });
      const status = sent ? "SENT" : "CAPTURED";
      await this.prisma.emailOutbox.update({
        where: { id: row.id },
        data: {
          status,
          attempts: { increment: 1 },
          sentAt: sent ? new Date() : null,
          // A really delivered token mail needs no stored link any more. (Outbox/CAPTURED mails keep it for the
          // retention window: the stored link is then the only way to deliver it, see mail-redaction.ts.)
          ...(sent && (TOKEN_MAIL_TEMPLATES as readonly string[]).includes(input.template) ? redactedMailFields(input.data) : {}),
        },
      });
      return { id: row.id, status };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        { outboxId: row.id, template: input.template, transport: this.transport.name, error: message },
        "email delivery failed",
      );
      await this.prisma.emailOutbox.update({
        where: { id: row.id },
        data: { status: "FAILED", attempts: { increment: 1 }, lastError: message.slice(0, 1000) },
      });
      return { id: row.id, status: "FAILED" };
    }
  }
}
