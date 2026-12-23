import { Injectable } from "@nestjs/common";
import { AppError } from "@/common/contracts";
import { PrismaService } from "@/prisma/prisma.service";
import type { AddressDto, UpdateAddressDto } from "./dto/users.dto";

export const MAX_ADDRESSES = 20;
export const DEFAULT_LABEL = "ঠিকানা";

export interface AddressView {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  division: string;
  district: string;
  upazila: string;
  addressLine: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const select = {
  id: true,
  label: true,
  fullName: true,
  phone: true,
  division: true,
  district: true,
  upazila: true,
  addressLine: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
} as const;

const notFound = () => new AppError(404, "NOT_FOUND", "ঠিকানাটি পাওয়া যায়নি।");

/**
 * Address book. Invariants: every query is scoped by userId (ownership; another user's id answers 404),
 * at most one default per user (also enforced by a partial unique index), the first address becomes the
 * default, deleting the default promotes the most recently updated remaining address.
 */
@Injectable()
export class AddressesService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string): Promise<AddressView[]> {
    return this.prisma.address.findMany({ where: { userId }, orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }], select });
  }

  async create(userId: string, dto: AddressDto): Promise<AddressView> {
    return this.prisma.$transaction(async (tx) => {
      const count = await tx.address.count({ where: { userId } });
      if (count >= MAX_ADDRESSES) throw new AppError(409, "ADDRESS_LIMIT", `সর্বোচ্চ ${MAX_ADDRESSES}টি ঠিকানা রাখা যায়।`);
      const makeDefault = count === 0 || dto.isDefault === true;
      if (makeDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
      return tx.address.create({
        data: {
          userId,
          label: dto.label ?? DEFAULT_LABEL,
          fullName: dto.fullName,
          phone: dto.phone,
          division: dto.division,
          district: dto.district,
          upazila: dto.upazila,
          addressLine: dto.addressLine,
          isDefault: makeDefault,
        },
        select,
      });
    });
  }

  async update(userId: string, id: string, dto: UpdateAddressDto): Promise<AddressView> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id, userId }, select: { id: true, isDefault: true } });
      if (!existing) throw notFound();
      if (dto.isDefault === false && existing.isDefault) {
        throw new AppError(400, "VALIDATION_FAILED", "প্রদত্ত তথ্য সঠিক নয়।", { fieldErrors: { isDefault: "অন্য একটি ঠিকানাকে ডিফল্ট করুন" } });
      }
      if (dto.isDefault === true && !existing.isDefault)
        await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
      const { isDefault, ...rest } = dto;
      return tx.address.update({ where: { id }, data: { ...rest, ...(isDefault ? { isDefault: true } : {}) }, select });
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id, userId }, select: { id: true, isDefault: true } });
      if (!existing) throw notFound();
      await tx.address.delete({ where: { id } });
      if (existing.isDefault) {
        const next = await tx.address.findFirst({ where: { userId }, orderBy: { updatedAt: "desc" }, select: { id: true } });
        if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    });
  }

  async setDefault(userId: string, id: string): Promise<AddressView> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id, userId }, select: { id: true } });
      if (!existing) throw notFound();
      await tx.address.updateMany({ where: { userId, isDefault: true, id: { not: id } }, data: { isDefault: false } });
      return tx.address.update({ where: { id }, data: { isDefault: true }, select });
    });
  }
}
