import { Global, Module } from "@nestjs/common";
import { AuditService } from "./audit.service";

/** Global: inject AuditService anywhere without importing this module. The admin read API is A06's controller. */
@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
