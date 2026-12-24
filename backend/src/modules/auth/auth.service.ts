import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Request, Response } from "express";
import { AppError, type AuthenticatedUser } from "@/common/contracts";
import { PrismaService } from "@/prisma/prisma.service";
import { MailService } from "../mail/mail.service";
import { AuthEventsService } from "./auth-events.service";
import { AUTH_CONFIG, type AuthConfig } from "./auth.config";
import { ipRateKey } from "../../common/client-ip";
import { clearSessionCookie, clientIp, readSessionCookie } from "./cookie.util";
import { generateToken, hashToken } from "./crypto.util";
import type { ChangePasswordDto, LoginDto, PasswordResetConfirmDto, RegisterDto } from "./dto/auth.dto";
import { burnPasswordVerification, hashPassword, verifyPassword } from "./password.util";
import { AUTH_RATE_LIMIT_STORE, AuthRateLimiter, type RateLimitStore } from "./rate-limiter";
import { flattenRoles, SessionService, userRoleInclude, type SessionView } from "./session.service";

/** Response of register/login/me. Never contains password hashes or tokens. */
export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  roles: string[];
  permissions: string[];
}

export const CUSTOMER_ROLE = "customer";

const ERR = {
  invalidCredentials: () => new AppError(401, "INVALID_CREDENTIALS", "ইমেইল বা পাসওয়ার্ড সঠিক নয়।"),
  suspended: () => new AppError(403, "ACCOUNT_SUSPENDED", "আপনার অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে। সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।"),
  emailTaken: () =>
    new AppError(409, "EMAIL_TAKEN", "এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট খোলা হয়েছে।", {
      fieldErrors: { email: "এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট খোলা হয়েছে" },
    }),
  tokenInvalid: () => new AppError(400, "TOKEN_INVALID", "লিংকটি সঠিক নয় বা এর মেয়াদ শেষ হয়ে গেছে। নতুন লিংকের জন্য আবার অনুরোধ করুন।"),
  wrongCurrentPassword: () =>
    new AppError(400, "VALIDATION_FAILED", "প্রদত্ত তথ্য সঠিক নয়। অনুগ্রহ করে চিহ্নিত ঘরগুলো ঠিক করুন।", {
      fieldErrors: { currentPassword: "বর্তমান পাসওয়ার্ড সঠিক নয়" },
    }),
};

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Error && err.name === "PrismaClientKnownRequestError" && (err as { code?: string }).code === "P2002";
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  readonly loginLimiter: AuthRateLimiter;
  readonly registerLimiter: AuthRateLimiter;
  readonly resetLimiter: AuthRateLimiter;
  readonly sensitiveLimiter: AuthRateLimiter;
  /** FAILED logins per account (email), any IP: locks the account's logins for the window once the limit is reached (H4). */
  readonly accountLockLimiter: AuthRateLimiter;
  /** FAILED logins per IP (/64 for IPv6) across all emails: credential stuffing / password spraying. */
  readonly ipFailureLimiter: AuthRateLimiter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly mail: MailService,
    private readonly events: AuthEventsService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(AUTH_RATE_LIMIT_STORE) readonly rateLimitStore: RateLimitStore,
  ) {
    const make = (name: string) =>
      new AuthRateLimiter(name, rateLimitStore, config.loginLimit, config.loginWindowMs, config.rateLimitEnabled);
    this.loginLimiter = make("login");
    this.registerLimiter = make("register");
    this.resetLimiter = make("reset");
    this.sensitiveLimiter = make("sensitive");
    this.accountLockLimiter = new AuthRateLimiter(
      "login-account-fail",
      rateLimitStore,
      config.lockoutFailures,
      config.lockoutWindowMs,
      config.rateLimitEnabled,
    );
    this.ipFailureLimiter = new AuthRateLimiter(
      "login-ip-fail",
      rateLimitStore,
      config.ipFailureLimit,
      config.ipFailureWindowMs,
      config.rateLimitEnabled,
    );
  }

  async register(dto: RegisterDto, req: Request, res: Response): Promise<SessionUser> {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
    if (existing) throw ERR.emailTaken();
    const passwordHash = await hashPassword(dto.password);
    const customerRole = await this.prisma.role.findUnique({ where: { name: CUSTOMER_ROLE }, select: { id: true } });
    if (!customerRole) this.logger.warn("role 'customer' is missing (run prisma seed); user created without roles");
    let userId: string;
    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          fullName: dto.fullName,
          phone: dto.phone,
          passwordHash,
          ...(customerRole ? { roles: { create: [{ roleId: customerRole.id }] } } : {}),
        },
        select: { id: true },
      });
      userId = user.id;
    } catch (err) {
      if (isUniqueViolation(err)) throw ERR.emailTaken();
      throw err;
    }
    await this.revokeCookieSession(req);
    await this.sessions.create(userId, req, res);
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    await this.sendVerification(userId, dto.email, dto.fullName);
    await this.events.emitLogin({ userId, req, res });
    return this.sessionUser(userId);
  }

  /**
   * Blocks BEFORE any password work (so a locked account or a spraying IP costs no argon2 time):
   * the account is locked after `lockoutFailures` failed logins in the window, the IP after `ipFailureLimit` failures
   * across any emails. Both answer 429 RATE_LIMITED with Retry-After.
   */
  private async assertLoginAllowed(email: string, ip: string, res: Response): Promise<void> {
    for (const [limiter, key] of [
      [this.accountLockLimiter, email],
      [this.ipFailureLimiter, ip],
    ] as const) {
      const retryAfter = await limiter.blocked(key);
      if (retryAfter > 0) {
        res.setHeader("Retry-After", String(retryAfter));
        throw new AppError(429, "RATE_LIMITED", "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", { details: { retryAfter } });
      }
    }
  }

  async login(dto: LoginDto, req: Request, res: Response): Promise<SessionUser> {
    const ip = ipRateKey(clientIp(req));
    await this.assertLoginAllowed(dto.email, ip, res);
    try {
      const session = await this.loginUnthrottled(dto, req, res);
      await this.accountLockLimiter.reset(dto.email);
      return session;
    } catch (err) {
      if (err instanceof AppError && err.code === "INVALID_CREDENTIALS") {
        await Promise.all([this.accountLockLimiter.hit(dto.email), this.ipFailureLimiter.hit(ip)]);
      }
      throw err;
    }
  }

  private async loginUnthrottled(dto: LoginDto, req: Request, res: Response): Promise<SessionUser> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true, passwordHash: true, status: true, deletedAt: true },
    });
    if (!user || user.deletedAt) {
      await burnPasswordVerification(dto.password);
      throw ERR.invalidCredentials();
    }
    if (!(await verifyPassword(user.passwordHash, dto.password))) throw ERR.invalidCredentials();
    // Status is revealed only after a correct password, so it does not leak account existence.
    if (user.status !== "ACTIVE") throw ERR.suspended();

    // Session fixation: any session presented with this request is replaced by a fresh one.
    await this.revokeCookieSession(req);
    await this.sessions.create(user.id, req, res);
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.events.emitLogin({ userId: user.id, req, res });
    return this.sessionUser(user.id);
  }

  async logout(req: Request, res: Response): Promise<void> {
    await this.revokeCookieSession(req);
    clearSessionCookie(res, this.config);
  }

  async sessionUser(userId: string): Promise<SessionUser> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: userRoleInclude });
    const { roles, permissions } = flattenRoles(user.roles);
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      emailVerified: !!user.emailVerifiedAt,
      roles,
      permissions,
    };
  }

  // ───────── Email verification ─────────

  /** Invalidates previous unused tokens, issues a new 24 h token and sends the email. */
  async sendVerification(userId: string, email: string, fullName: string): Promise<void> {
    const now = new Date();
    await this.prisma.emailVerificationToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
    const token = generateToken();
    await this.prisma.emailVerificationToken.create({
      data: { userId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + this.config.verifyTokenTtlMs) },
    });
    await this.mail.send({
      to: email,
      template: "verify-email",
      data: {
        fullName,
        verifyUrl: `${this.config.webBaseUrl}/verify-email?token=${token}`,
        expiresInHours: Math.round(this.config.verifyTokenTtlMs / 3_600_000),
      },
    });
  }

  async verifyEmail(token: string): Promise<{ emailVerified: true }> {
    const now = new Date();
    const row = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { email: true } } },
    });
    if (!row || row.usedAt || row.expiresAt <= now) throw ERR.tokenInvalid();
    // Conditional update makes the token single-use under concurrency.
    const { count } = await this.prisma.emailVerificationToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
    if (count !== 1) throw ERR.tokenInvalid();
    await this.prisma.user.updateMany({ where: { id: row.userId, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });
    return { emailVerified: true };
  }

  async resendVerification(user: AuthenticatedUser): Promise<void> {
    const row = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { email: true, fullName: true, emailVerifiedAt: true },
    });
    if (row.emailVerifiedAt) return;
    await this.sendVerification(user.id, row.email, row.fullName);
  }

  // ───────── Password reset ─────────

  /** Always resolves (the controller answers 202) so the response does not reveal whether the email exists. */
  async requestPasswordReset(email: string, req: Request): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, fullName: true, status: true, deletedAt: true },
    });
    if (!user || user.deletedAt || user.status !== "ACTIVE") return;
    const now = new Date();
    await this.prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: now } });
    const token = generateToken();
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + this.config.resetTokenTtlMs),
        requestedIp: clientIp(req)?.slice(0, 64),
      },
    });
    await this.mail.send({
      to: email,
      template: "password-reset",
      data: {
        fullName: user.fullName,
        resetUrl: `${this.config.webBaseUrl}/reset-password?token=${token}`,
        expiresInMinutes: Math.round(this.config.resetTokenTtlMs / 60_000),
      },
    });
  }

  async confirmPasswordReset(dto: PasswordResetConfirmDto): Promise<void> {
    const now = new Date();
    const row = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(dto.token) } });
    if (!row || row.usedAt || row.expiresAt <= now) throw ERR.tokenInvalid();
    const passwordHash = await hashPassword(dto.password);
    const user = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.passwordResetToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
      if (count !== 1) throw ERR.tokenInvalid();
      await tx.passwordResetToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: now } });
      const u = await tx.user.findUniqueOrThrow({ where: { id: row.userId }, select: { emailVerifiedAt: true } });
      const updated = await tx.user.update({
        where: { id: row.userId },
        // Following the emailed link proves ownership of the address.
        data: { passwordHash, ...(u.emailVerifiedAt ? {} : { emailVerifiedAt: now }) },
        select: { email: true, fullName: true },
      });
      await tx.session.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: now } });
      return updated;
    });
    await this.mail.send({ to: user.email, template: "password-changed", data: { fullName: user.fullName } });
  }

  /**
   * Re-authentication for sensitive account changes (email): checks the CURRENT password of a signed-in user.
   * Wrong or missing password -> 400 VALIDATION_FAILED on `currentPassword`. Callers must rate-limit (sensitiveLimiter).
   */
  async assertCurrentPassword(userId: string, password: string | undefined): Promise<void> {
    if (!password) throw ERR.wrongCurrentPassword();
    const row = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
    if (!(await verifyPassword(row.passwordHash, password))) throw ERR.wrongCurrentPassword();
  }

  async changePassword(user: AuthenticatedUser, dto: ChangePasswordDto, req: Request, res: Response): Promise<void> {
    const row = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { passwordHash: true, email: true, fullName: true },
    });
    if (!(await verifyPassword(row.passwordHash, dto.currentPassword))) throw ERR.wrongCurrentPassword();
    const passwordHash = await hashPassword(dto.newPassword);
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    // Every session dies (a stolen cookie included); the caller gets a fresh one so they stay signed in.
    await this.sessions.revokeAll(user.id);
    await this.sessions.create(user.id, req, res);
    await this.mail.send({ to: row.email, template: "password-changed", data: { fullName: row.fullName } });
  }

  // ───────── Sessions ─────────

  listSessions(user: AuthenticatedUser): Promise<SessionView[]> {
    return this.sessions.list(user.id, user.sessionId);
  }

  async revokeSession(user: AuthenticatedUser, sessionId: string, res: Response): Promise<void> {
    const ok = await this.sessions.revoke(user.id, sessionId);
    if (!ok) throw new AppError(404, "NOT_FOUND", "সেশনটি পাওয়া যায়নি।");
    if (sessionId === user.sessionId) clearSessionCookie(res, this.config);
  }

  private async revokeCookieSession(req: Request): Promise<void> {
    const token = readSessionCookie(req);
    if (!token) return;
    await this.prisma.session.updateMany({ where: { tokenHash: hashToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
