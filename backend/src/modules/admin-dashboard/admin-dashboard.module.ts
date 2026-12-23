import { Module } from "@nestjs/common";
import { AdminDashboardController } from "./admin-dashboard.controller";
import { AuditLogsService } from "./audit-logs.service";
import { DashboardService } from "./dashboard.service";

@Module({
  controllers: [AdminDashboardController],
  providers: [DashboardService, AuditLogsService],
  exports: [DashboardService],
})
export class AdminDashboardModule {}
