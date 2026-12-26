import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from "@/common/contracts";
import { auditContext } from "../audit/audit.service";
import { AssignRolesDto } from "../users/dto/users.dto";
import { CreateRoleDto, UpdateRoleDto } from "./dto/roles.dto";
import { RolesService, type RoleView } from "./roles.service";

@ApiTags("admin: roles")
@Controller("admin")
@RequirePermissions("roles:manage")
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get("roles")
  list(): Promise<RoleView[]> {
    return this.roles.list();
  }

  @Post("roles")
  @HttpCode(201)
  create(@CurrentUser() actor: AuthenticatedUser, @Body() dto: CreateRoleDto, @Req() req: Request): Promise<RoleView> {
    return this.roles.create(actor, dto, auditContext(req));
  }

  @Patch("roles/:id")
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRoleDto,
    @Req() req: Request,
  ): Promise<RoleView> {
    return this.roles.update(actor, id, dto, auditContext(req));
  }

  @Delete("roles/:id")
  @HttpCode(204)
  async remove(@CurrentUser() actor: AuthenticatedUser, @Param("id", new ParseUUIDPipe()) id: string, @Req() req: Request): Promise<void> {
    await this.roles.remove(actor, id, auditContext(req));
  }

  @Get("permissions")
  permissions(): Promise<Array<{ key: string; description: string | null }>> {
    return this.roles.listPermissions();
  }

  @Put("users/:id/roles")
  assign(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: AssignRolesDto,
    @Req() req: Request,
  ): Promise<{ userId: string; roles: string[] }> {
    return this.roles.assign(actor, id, dto.roleIds, auditContext(req));
  }
}
