import { Injectable } from "@nestjs/common";
import { AppError, type AuthenticatedUser } from "@/common/contracts";
import { PrismaService } from "@/prisma/prisma.service";
import { AuthService, isUniqueViolation } from "../auth/auth.service";
import { SessionService } from "../auth/session.service";
import type { UpdateProfileDto } from "./dto/users.dto";

export interface ProfileView {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  createdAt: Date;
}

const emailTaken = () =>
  new AppError(409, "EMAIL_TAKEN", "এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট খোলা হয়েছে।", {
    fieldErrors: { email: "এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট খোলা হয়েছে" },
  });

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  async get(userId: string): Promise<ProfileView> {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, fullName: true, email: true, phone: true, emailVerifiedAt: true, createdAt: true },
    });
    return { id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, emailVerified: !!u.emailVerifiedAt, createdAt: u.createdAt };
  }

  /**
   * Changing the email needs the CURRENT password (a stolen session cookie must not be enough to take the account over,
   * audit M3), clears verification, sends a new verification email to the new address and signs out all OTHER sessions.
   */
  async update(user: AuthenticatedUser, dto: UpdateProfileDto): Promise<ProfileView> {
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true } });
    const emailChanged = dto.email !== undefined && dto.email !== current.email;
    if (emailChanged) {
      // Rate-limited like change-password: the cookie holder must not be able to brute-force the password here.
      await this.auth.sensitiveLimiter.consume(`email-change|${user.id}`);
      await this.auth.assertCurrentPassword(user.id, dto.currentPassword);
      const other = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
      if (other) throw emailTaken();
    }
    try {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
          ...(emailChanged ? { email: dto.email, emailVerifiedAt: null } : {}),
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw emailTaken();
      throw err;
    }
    const profile = await this.get(user.id);
    if (emailChanged) {
      await this.sessions.revokeAll(user.id, user.sessionId);
      await this.auth.sendVerification(user.id, profile.email, profile.fullName);
    }
    return profile;
  }
}
