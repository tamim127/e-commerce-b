/**
 * Production admin bootstrap. Creates (or promotes) a user with the `admin` role.
 *
 *   ADMIN_PASSWORD='...' npx tsx src/modules/users/cli/create-admin.ts --email owner@example.test --name "Owner Name"
 *   (compiled: ADMIN_PASSWORD='...' node dist/modules/users/cli/create-admin.js --email ... --name ...)
 *
 * Inputs (flags win over env): --email / ADMIN_EMAIL, --name / ADMIN_NAME, password ONLY via the
 * ADMIN_PASSWORD env var (never a flag: flags end up in shell history and `ps`). Needs DATABASE_URL and
 * a seeded `admin` role (`npm run db:seed`).
 * - New user: created ACTIVE, email marked verified, roles admin (+ customer if that role exists).
 * - Existing user: `admin` role added; password changed only with --reset-password (all sessions revoked).
 * - Refuses weak passwords (12+ chars, upper, lower, digit, symbol, not common) and invalid emails.
 * Prints the user id; never prints the password or hash. No @/ path aliases here so the compiled file
 * runs with plain node.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../../generated/prisma/client";
import { hashPassword, strongPasswordError } from "../../auth/password.util";

export interface CreateAdminInput {
  email: string;
  fullName: string;
  password: string;
  resetPassword: boolean;
}

export function parseArgs(argv: string[], env: NodeJS.ProcessEnv): CreateAdminInput {
  const flag = (name: string) => {
    const i = argv.indexOf(`--${name}`);
    if (i >= 0) {
      const v = argv[i + 1];
      if (!v || v.startsWith("--")) throw new Error(`--${name} needs a value`);
      return v;
    }
    const pref = argv.find((a) => a.startsWith(`--${name}=`));
    return pref ? pref.slice(name.length + 3) : undefined;
  };
  if (argv.some((a) => a === "--password" || a.startsWith("--password="))) {
    throw new Error("Do not pass the password as a flag; set ADMIN_PASSWORD in the environment instead");
  }
  const email = (flag("email") ?? env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const fullName = (flag("name") ?? env.ADMIN_NAME ?? "").trim();
  const password = env.ADMIN_PASSWORD ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error("A valid --email (or ADMIN_EMAIL) is required");
  if (fullName.length < 2 || fullName.length > 80) throw new Error("--name (or ADMIN_NAME) must be 2-80 characters");
  const weak = strongPasswordError(password);
  if (weak) throw new Error(`ADMIN_PASSWORD rejected: ${weak}`);
  return { email, fullName, password, resetPassword: argv.includes("--reset-password") };
}

export async function createAdmin(prisma: PrismaClient, input: CreateAdminInput): Promise<{ userId: string; created: boolean }> {
  const adminRole = await prisma.role.findUnique({ where: { name: "admin" }, select: { id: true } });
  if (!adminRole) throw new Error("Role 'admin' not found. Run the reference seed first (npm run db:seed).");
  const customerRole = await prisma.role.findUnique({ where: { name: "customer" }, select: { id: true } });
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (!existing) {
    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        email: input.email,
        fullName: input.fullName,
        passwordHash,
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        roles: { create: [{ roleId: adminRole.id }, ...(customerRole ? [{ roleId: customerRole.id }] : [])] },
      },
      select: { id: true },
    });
    await prisma.auditLog.create({
      data: { actorId: null, action: "user.bootstrap_admin", entityType: "User", entityId: user.id, metadata: { created: true } },
    });
    return { userId: user.id, created: true };
  }
  await prisma.$transaction(async (tx) => {
    await tx.userRole.upsert({
      where: { userId_roleId: { userId: existing.id, roleId: adminRole.id } },
      create: { userId: existing.id, roleId: adminRole.id },
      update: {},
    });
    await tx.user.update({ where: { id: existing.id }, data: { status: "ACTIVE" } });
    if (input.resetPassword) {
      await tx.user.update({ where: { id: existing.id }, data: { passwordHash: await hashPassword(input.password) } });
      await tx.session.updateMany({ where: { userId: existing.id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await tx.auditLog.create({
      data: {
        actorId: null,
        action: "user.bootstrap_admin",
        entityType: "User",
        entityId: existing.id,
        metadata: { created: false, passwordReset: input.resetPassword },
      },
    });
  });
  return { userId: existing.id, created: false };
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const input = parseArgs(process.argv.slice(2), process.env);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    const { userId, created } = await createAdmin(prisma, input);
    process.stdout.write(
      `${created ? `Admin created: ${userId} (${input.email})` : `Existing user ${userId} (${input.email}) now has the admin role${input.resetPassword ? "; password reset and sessions revoked" : ""}`}\n`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
