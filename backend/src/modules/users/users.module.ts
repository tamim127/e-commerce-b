import { Module } from "@nestjs/common";
import { AddressesService } from "./addresses.service";
import { AdminUsersController } from "./admin-users.controller";
import { AdminUsersService } from "./admin-users.service";
import { MeController } from "./me.controller";
import { ProfileService } from "./profile.service";

/** /me/profile, /me/addresses, /admin/customers, /admin/staff. Uses the global Auth, Audit, Mail and Prisma modules. */
@Module({
  controllers: [MeController, AdminUsersController],
  providers: [ProfileService, AddressesService, AdminUsersService],
  exports: [AddressesService],
})
export class UsersModule {}
