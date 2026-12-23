import { Injectable } from "@nestjs/common";
import { AppError, type AuthenticatedUser } from "@/common/contracts";
import { PrismaService } from "@/prisma/prisma.service";
import { AuthService, isUniqueViolation } from "../auth/auth.service";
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
  ) {}

  async get(userId: string): Promise<ProfileView> {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, fullName: true, email: true, phone: true, emailVerifiedAt: true, createdAt: true },
    });
    return { id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, emailVerified: !!u.emailVerifiedAt, createdAt: u.createdAt };
  }

  /** Changing the email clears verification and sends a new verification email to the new address. */
  async update(user: AuthenticatedUser, dto: UpdateProfileDto): Promise<ProfileView> {
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true } });
    const emailChanged = dto.email !== undefined && dto.email !== current.email;
    if (emailChanged) {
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
    if (emailChanged) await this.auth.sendVerification(user.id, profile.email, profile.fullName);
    return profile;
  }
}
