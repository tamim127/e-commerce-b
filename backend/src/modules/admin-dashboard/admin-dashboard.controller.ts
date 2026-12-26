import { Controller, Get, Query } from "@nestjs/common";
import { ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { AppError, RequirePermissions } from "@/common/contracts";
import { AuditLogQueryDto, AuditLogsService } from "./audit-logs.service";
import { ALLOWED_TREND_DAYS } from "./dashboard.metrics";
import { DashboardService } from "./dashboard.service";

@ApiTags("admin: dashboard")
@Controller("admin")
export class AdminDashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  @Get("dashboard/overview")
  @RequirePermissions("dashboard:read")
  @ApiOperation({ summary: "KPI figures from live data (revenue definition in the response and in api-admin.md)" })
  overview() {
    return this.dashboard.overview();
  }

  @Get("dashboard/sales-trend")
  @RequirePermissions("dashboard:read")
  @ApiQuery({ name: "days", required: false, enum: [...ALLOWED_TREND_DAYS] })
  @ApiOperation({ summary: "Daily order count and net revenue for the last N Asia/Dhaka days (zeros filled)" })
  salesTrend(@Query("days") daysRaw?: string) {
    const days = daysRaw === undefined || daysRaw === "" ? 30 : Number(daysRaw);
    if (!(ALLOWED_TREND_DAYS as readonly number[]).includes(days)) {
      const message = "দিনের সংখ্যা ৭, ১৪, ৩০ বা ৯০ হতে হবে।";
      throw new AppError(400, "VALIDATION_FAILED", message, { fieldErrors: { days: message } });
    }
    return this.dashboard.salesTrend(days);
  }

  @Get("dashboard/insights")
  @RequirePermissions("dashboard:read")
  @ApiQuery({ name: "days", required: false, enum: [...ALLOWED_TREND_DAYS] })
  @ApiOperation({
    summary: "Period KPIs with change against the previous period, order status mix, payment methods and revenue by category",
  })
  insights(@Query("days") daysRaw?: string) {
    const days = daysRaw === undefined || daysRaw === "" ? 30 : Number(daysRaw);
    if (!(ALLOWED_TREND_DAYS as readonly number[]).includes(days)) {
      const message = "দিনের সংখ্যা ৭, ১৪, ৩০ বা ৯০ হতে হবে।";
      throw new AppError(400, "VALIDATION_FAILED", message, { fieldErrors: { days: message } });
    }
    return this.dashboard.insights(days);
  }

  @Get("dashboard/top-products")
  @RequirePermissions("dashboard:read")
  @ApiQuery({ name: "days", required: false, enum: [...ALLOWED_TREND_DAYS] })
  @ApiQuery({ name: "limit", required: false, description: "1..20, default 5" })
  @ApiOperation({ summary: "Best-selling products of the last N Asia/Dhaka days by units sold" })
  topProducts(@Query("days") daysRaw?: string, @Query("limit") limitRaw?: string) {
    const days = daysRaw === undefined || daysRaw === "" ? 30 : Number(daysRaw);
    if (!(ALLOWED_TREND_DAYS as readonly number[]).includes(days)) {
      const message = "দিনের সংখ্যা ৭, ১৪, ৩০ বা ৯০ হতে হবে।";
      throw new AppError(400, "VALIDATION_FAILED", message, { fieldErrors: { days: message } });
    }
    const limit = limitRaw ? Number(limitRaw) : 5;
    return this.dashboard.topProducts(days, Number.isInteger(limit) ? limit : 5);
  }

  @Get("dashboard/low-stock")
  @RequirePermissions("dashboard:read")
  @ApiQuery({ name: "limit", required: false })
  @ApiOperation({ summary: "Products / active variants at or below their product's lowStockThreshold" })
  lowStock(@Query("limit") limitRaw?: string) {
    const limit = limitRaw ? Number(limitRaw) : 50;
    return this.dashboard.lowStock(Number.isInteger(limit) ? limit : 50);
  }

  @Get("audit-logs")
  @RequirePermissions("audit:read")
  @ApiOperation({ summary: "Audit history (filters: actorId, action or 'prefix.', entityType, entityId, from, to)" })
  listAuditLogs(@Query() q: AuditLogQueryDto) {
    return this.auditLogs.list(q);
  }

  @Get("audit-logs/facets")
  @RequirePermissions("audit:read")
  auditFacets() {
    return this.auditLogs.facets();
  }
}
