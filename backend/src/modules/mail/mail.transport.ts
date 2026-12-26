import { Logger } from "@nestjs/common";
import type { RenderedMail } from "./templates";

export interface OutgoingMail extends RenderedMail {
  to: string;
  template: string;
}

/** A transport delivers a rendered email. The outbox row is always written first by MailService. */
export interface MailTransport {
  readonly name: "outbox" | "smtp";
  /** Returns true when the message left the system; false when it was only stored. */
  deliver(mail: OutgoingMail): Promise<boolean>;
}

/** Default in development and tests: the message is only stored in the EmailOutbox table. Never sends. */
export class OutboxTransport implements MailTransport {
  readonly name = "outbox" as const;
  async deliver(): Promise<boolean> {
    return false;
  }
}

export interface SmtpConfig {
  host?: string;
  port?: number;
  user?: string;
  pass?: string;
  from?: string;
}

/**
 * DISABLED stub. No SMTP library (e.g. nodemailer) is installed and no mail provider account or
 * sender domain exists yet (blocker recorded in engineering/contracts/api-auth.md). It refuses to
 * start without configuration and refuses to send even when configured, so nothing pretends an
 * email was delivered. To enable: request `nodemailer` in engineering/DEPENDENCIES.md, implement
 * `deliver` with it, set MAIL_TRANSPORT=smtp and SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/MAIL_FROM.
 */
export class SmtpTransport implements MailTransport {
  readonly name = "smtp" as const;
  constructor(private readonly config: SmtpConfig) {
    const missing = (["host", "port", "from"] as const).filter((k) => !config[k]);
    if (missing.length) throw new Error(`MAIL_TRANSPORT=smtp but SMTP config is missing: ${missing.join(", ")}`);
  }
  async deliver(): Promise<boolean> {
    throw new Error(`SMTP transport (${this.config.host}) is not implemented: no SMTP client dependency is installed`);
  }
}

export function createTransport(env: NodeJS.ProcessEnv = process.env): MailTransport {
  const kind = env.MAIL_TRANSPORT ?? "outbox";
  if (kind === "outbox") return new OutboxTransport();
  // Production without SMTP_HOST (no mail provider yet): fall back to the outbox so the API still boots and no customer
  // email leaves the system; rows stay CAPTURED as in dev/test. Other environments keep failing fast on a bad smtp setup.
  if (kind === "smtp" && env.NODE_ENV === "production" && !env.SMTP_HOST?.trim()) {
    new Logger("Mail").warn("MAIL_TRANSPORT=smtp but SMTP_HOST is not set in production: using the outbox (no email is sent)");
    return new OutboxTransport();
  }
  if (kind === "smtp") {
    return new SmtpTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ? Number(env.SMTP_PORT) : undefined,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      from: env.MAIL_FROM,
    });
  }
  throw new Error(`Unknown MAIL_TRANSPORT "${kind}" (expected outbox or smtp)`);
}

export const MAIL_TRANSPORT = Symbol("MAIL_TRANSPORT");
