import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, RequirePermissions, type AuthenticatedUser, type Page } from "@/common/contracts";
import { auditContext } from "../audit/audit.service";
import { AdminUsersService, type CustomerDetail, type CustomerListItem, type StaffListItem } from "./admin-users.service";
import { CustomerListQueryDto, PageQueryDto, UpdateUserStatusDto } from "./dto/users.dto";

@ApiTags("admin: customers")
@Controller("admin")
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get("customers")
  @RequirePermissions("customers:read")
  list(@Query() q: CustomerListQueryDto): Promise<Page<CustomerListItem>> {
    return this.users.listCustomers(q);
  }

  @Get("customers/:id")
  @RequirePermissions("customers:read")
  get(@Param("id", new ParseUUIDPipe()) id: string): Promise<CustomerDetail> {
    return this.users.getCustomer(id);
  }

  @Patch("customers/:id/status")
  @RequirePermissions("customers:write")
  setStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserStatusDto,
    @Req() req: Request,
  ): Promise<{ id: string; status: string; revokedSessions: number }> {
    return this.users.setStatus(actor, id, dto, auditContext(req));
  }

  @Get("staff")
  @RequirePermissions("roles:manage")
  staff(@Query() q: PageQueryDto): Promise<Page<StaffListItem>> {
    return this.users.listStaff(q);
  }
}
