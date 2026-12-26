import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { Public, RequirePermissions } from "@/common/contracts";
import { Audit, type AuditContext } from "../admin-dashboard/audit-context";
import { FORM_RATE_LIMIT } from "./communication.rules";
import { CommunicationService, type ClientInfo } from "./communication.service";
import {
  ContactDto,
  ContactListQueryDto,
  NewsletterDto,
  SubscriberListQueryDto,
  TokenDto,
  UpdateContactDto,
} from "./dto/communication.dto";

function clientOf(req: Request): ClientInfo {
  const ua = req.headers["user-agent"];
  return { ip: req.ip ?? null, userAgent: typeof ua === "string" ? ua : null };
}

@ApiTags("communication")
@Controller()
export class PublicCommunicationController {
  constructor(private readonly comms: CommunicationService) {}

  @Post("contact")
  @Public()
  @HttpCode(202)
  @Throttle({ default: { limit: FORM_RATE_LIMIT.limit, ttl: FORM_RATE_LIMIT.windowMs } })
  @ApiOperation({ summary: "Contact form (rate limit 5/10 min/IP; `website` is a honeypot)" })
  contact(@Body() dto: ContactDto, @Req() req: Request) {
    return this.comms.submitContact(dto, clientOf(req));
  }

  @Post("newsletter")
  @Public()
  @HttpCode(202)
  @Throttle({ default: { limit: FORM_RATE_LIMIT.limit, ttl: FORM_RATE_LIMIT.windowMs } })
  @ApiOperation({ summary: "Newsletter signup: sends a double opt-in confirmation link (outbox in dev/test). Same 202 for every address." })
  newsletter(@Body() dto: NewsletterDto, @Req() req: Request) {
    return this.comms.subscribe(dto, clientOf(req));
  }

  @Get("newsletter/confirm")
  @Public()
  @ApiOperation({ summary: "Confirms a subscription from the emailed link; returns an unsubscribe token" })
  confirm(@Query("token") token: string) {
    return this.comms.confirm(typeof token === "string" ? token : "");
  }

  @Post("newsletter/unsubscribe")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Unsubscribes with the token from the confirmation page or a newsletter email" })
  unsubscribe(@Body() dto: TokenDto) {
    return this.comms.unsubscribe(dto.token);
  }
}

@ApiTags("admin: communication")
@Controller("admin")
export class AdminCommunicationController {
  constructor(private readonly comms: CommunicationService) {}

  @Get("contact-submissions")
  @RequirePermissions("communication:read")
  listContacts(@Query() q: ContactListQueryDto) {
    return this.comms.listContacts(q);
  }

  @Get("contact-submissions/:id")
  @RequirePermissions("communication:read")
  getContact(@Param("id", ParseUUIDPipe) id: string) {
    return this.comms.getContact(id);
  }

  @Patch("contact-submissions/:id")
  @RequirePermissions("communication:write")
  @ApiOperation({ summary: "Status workflow NEW -> IN_PROGRESS -> RESOLVED, any -> SPAM; internal note" })
  updateContact(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateContactDto, @Audit() ctx: AuditContext) {
    return this.comms.updateContact(id, dto, ctx);
  }

  @Get("newsletter-subscribers")
  @RequirePermissions("communication:read")
  listSubscribers(@Query() q: SubscriberListQueryDto) {
    return this.comms.listSubscribers(q);
  }

  @Get("newsletter-subscribers/export")
  @RequirePermissions("communication:read")
  @ApiOperation({ summary: "CSV of CONFIRMED subscribers (audited)" })
  async exportSubscribers(@Audit() ctx: AuditContext, @Res() res: Response) {
    const { filename, csv } = await this.comms.exportConfirmedCsv(ctx);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    // UTF-8 BOM so spreadsheet apps read Bengali correctly.
    res.send(`\uFEFF${csv}`);
  }

  @Post("newsletter-subscribers/:id/unsubscribe")
  @HttpCode(200)
  @RequirePermissions("communication:write")
  unsubscribe(@Param("id", ParseUUIDPipe) id: string, @Audit() ctx: AuditContext) {
    return this.comms.adminUnsubscribe(id, ctx);
  }
}
