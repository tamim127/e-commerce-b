import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Post, Query, Req, Res } from "@nestjs/common";
import { ApiCookieAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import type { Request, Response } from "express";
import { AppError, CrossSiteCallback, CurrentUser, Public, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { appConfig, type AppConfig } from "../../config/app.config";
import { PrismaService } from "../../prisma/prisma.service";
import { paisaToTaka, toPaisa } from "../checkout/domain/totals";
import { AdminPaymentListQueryDto } from "../orders/dto/orders.dto";
import { safeEqualString } from "./domain/webhook-signature";
import { PaymentProofsService } from "./payment-proofs.service";
import { PaymentsService } from "./payments.service";
import { PAYMENT_PROVIDER_CODES, type PaymentProviderCode } from "./providers/payment-provider";

export class ReconcileDto {
  /** Staff reviewed a provider-flagged risky transaction (SSLCommerz risk_level=1) and accept it. */
  @IsOptional()
  @IsBoolean()
  acceptRisk?: boolean;
}

export class RejectProofDto {
  /** Shown to the customer, e.g. "TrxID পাওয়া যায়নি". */
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class SandboxCompleteDto {
  @IsString()
  @MaxLength(200)
  token!: string;

  @IsIn(["success", "fail"])
  outcome!: "success" | "fail";
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/**
 * CSP for the dev-only sandbox HTML page (FS-005): as strict as helmet's default or stricter (no scripts, no images,
 * inline <style> only, form posts to self only, no framing). `upgrade-insecure-requests` is added only when the
 * request came over https. Every other API response keeps helmet's headers unchanged.
 */
export function sandboxPageCsp(secure: boolean): string {
  const d = ["default-src 'none'", "style-src 'unsafe-inline'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'"];
  if (secure) d.push("upgrade-insecure-requests");
  return d.join("; ");
}

/** Raw request body for signature checks (needs `rawBody: true` at bootstrap; see DECISION_LOG Requests). */
export function rawBodyOf(req: Request): string {
  const raw = (req as Request & { rawBody?: Buffer }).rawBody;
  if (raw && raw.length) return raw.toString("utf8");
  return typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
}

@ApiTags("payments")
@Controller("payments")
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly prisma: PrismaService,
    @Inject(appConfig.KEY) private readonly app: AppConfig,
  ) {}

  @Get("methods")
  @Public()
  @ApiOperation({ summary: "Payment methods with real availability (disabled gateways say why)" })
  methods() {
    return this.payments.listMethods();
  }

  @Post("webhooks/:provider")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Provider webhook: signature-verified, stored idempotently by provider event id" })
  webhook(@Param("provider") provider: string, @Req() req: Request) {
    const code = provider.toUpperCase() as PaymentProviderCode;
    if (!(PAYMENT_PROVIDER_CODES as readonly string[]).includes(code))
      throw new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "পাওয়া যায়নি।");
    return this.payments.handleWebhook(code, { headers: req.headers, rawBody: rawBodyOf(req) });
  }

  // ───────────── SSLCommerz browser return ─────────────

  /**
   * SSLCommerz posts the shopper back here (cross-site form POST from the gateway). @CrossSiteCallback (TL-approved,
   * this route only) skips the Origin check and the session cookie. Only tran_id and val_id are read; the payment is
   * confirmed with SSLCommerz server-side, then the shopper is sent to the storefront status page (status from our DB).
   */
  @Post("sslcommerz/return/:outcome")
  @Public()
  @CrossSiteCallback()
  @ApiExcludeEndpoint()
  async sslcommerzReturn(@Param("outcome") outcome: string, @Req() req: Request, @Res() res: Response) {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const tranId = typeof body.tran_id === "string" ? body.tran_id.trim() : "";
    const valId = typeof body.val_id === "string" ? body.val_id.trim() : undefined;
    const orderNumber =
      ["success", "fail", "cancel"].includes(outcome) && tranId ? await this.payments.confirmSslcommerzReturn(tranId, valId) : null;
    res.setHeader("Cache-Control", "no-store");
    res.redirect(
      303,
      orderNumber ? `${this.app.appUrl}/checkout/success?order=${encodeURIComponent(orderNumber)}` : `${this.app.appUrl}/track-order`,
    );
  }

  // ───────────── sandbox (dev/test only) ─────────────

  private async sandboxPayment(paymentId: string, token: string | undefined) {
    const sandbox = this.payments.sandbox();
    if (!sandbox.availability().enabled) throw new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "পাওয়া যায়নি।");
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { order: { select: { orderNumber: true } } },
    });
    if (!payment || payment.provider !== "SANDBOX" || !token || !safeEqualString(token, sandbox.pageToken(paymentId))) {
      throw new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "পাওয়া যায়নি।");
    }
    return payment;
  }

  /** Backend-hosted simulated gateway page. Path: /api/v1/payments/sandbox/:paymentId?token=... */
  @Get("sandbox/:paymentId")
  @Public()
  @ApiExcludeEndpoint()
  async sandboxPage(
    @Param("paymentId", ParseUUIDPipe) paymentId: string,
    @Query("token") token: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const payment = await this.sandboxPayment(paymentId, token);
    const amount = paisaToTaka(toPaisa(payment.amount)).toFixed(2);
    const open = payment.status === "PENDING";
    const action = `/api/v1/payments/sandbox/${payment.id}/complete`;
    const t = escapeHtml(token as string);
    const html = `<!DOCTYPE html>
<html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Sandbox পেমেন্ট (টেস্ট)</title>
<style>body{font-family:system-ui,sans-serif;background:#f3f4f6;margin:0;padding:24px}main{max-width:420px;margin:0 auto;background:#fff;border-radius:8px;padding:24px}
.warn{background:#fef3c7;border:1px solid #f59e0b;padding:8px 12px;border-radius:6px}button{font-size:16px;padding:10px 18px;border-radius:6px;border:0;cursor:pointer;margin:6px 6px 0 0}
.ok{background:#0f766e;color:#fff}.fail{background:#b91c1c;color:#fff}</style></head>
<body><main>
<h1>Sandbox পেমেন্ট</h1>
<p class="warn" role="note">এটি শুধু ডেভেলপমেন্ট/টেস্টের জন্য সিমুলেশন। কোনো প্রকৃত লেনদেন হয় না।</p>
<p>অর্ডার: <strong>${escapeHtml(payment.order.orderNumber)}</strong></p>
<p>পরিমাণ: <strong>৳${escapeHtml(amount)}</strong></p>
<p>বর্তমান অবস্থা: <strong>${escapeHtml(payment.status)}</strong></p>
${
  open
    ? `<form method="post" action="${escapeHtml(action)}"><input type="hidden" name="token" value="${t}"><input type="hidden" name="outcome" value="success"><button class="ok" type="submit">পেমেন্ট সফল (success)</button></form>
<form method="post" action="${escapeHtml(action)}"><input type="hidden" name="token" value="${t}"><input type="hidden" name="outcome" value="fail"><button class="fail" type="submit">পেমেন্ট ব্যর্থ (fail)</button></form>`
    : `<p>এই পেমেন্টটি আর অপেক্ষমাণ নেই।</p>`
}
</main></body></html>`;
    res.setHeader("Cache-Control", "no-store");
    // "no-referrer" makes browsers send `Origin: null` on the form POST, which the CSRF origin check rejects.
    // strict-origin sends the origin (never the token-bearing URL) on same-origin requests.
    res.setHeader("Referrer-Policy", "strict-origin");
    // FS-005: this page's own CSP (replaces helmet's for this response only). `upgrade-insecure-requests` only over
    // https: on plain-http dev/CI hosts WebKit upgraded the form POST to https and the payment journey failed.
    res.setHeader("Content-Security-Policy", sandboxPageCsp(req.secure || req.protocol === "https"));
    res.type("html").send(html);
  }

  /**
   * Pay/Fail button target. Builds the event the simulated gateway would send, signs it with
   * PAYMENT_SANDBOX_SECRET and passes it through the SAME webhook verification as a real provider.
   * Then redirects to the storefront success page, which reads the status from the API.
   */
  @Post("sandbox/:paymentId/complete")
  @Public()
  @ApiExcludeEndpoint()
  async sandboxComplete(@Param("paymentId", ParseUUIDPipe) paymentId: string, @Body() dto: SandboxCompleteDto, @Res() res: Response) {
    const payment = await this.sandboxPayment(paymentId, dto.token);
    if (payment.status === "PENDING") {
      const signed = this.payments
        .sandbox()
        .buildSignedEvent(payment.id, dto.outcome === "success" ? "PAID" : "FAILED", toPaisa(payment.amount));
      await this.payments.handleWebhook("SANDBOX", { headers: signed.headers, rawBody: signed.rawBody });
    }
    res.redirect(303, `${this.app.appUrl}/checkout/success?order=${encodeURIComponent(payment.order.orderNumber)}`);
  }
}

@ApiTags("admin-payments")
@ApiCookieAuth("kb_session")
@Controller("admin/payments")
export class AdminPaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly proofs: PaymentProofsService,
  ) {}

  @Post("proofs/:id/verify")
  @HttpCode(200)
  @RequirePermissions("payments:read", "orders:write")
  @ApiOperation({
    summary:
      "Staff confirmed the send-money payment in the wallet app: marks a full payment PAID (and confirms the order) or a delivery advance verified",
  })
  verifyProof(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.proofs.verify(id, user.id);
  }

  @Post("proofs/:id/reject")
  @HttpCode(200)
  @RequirePermissions("payments:read", "orders:write")
  @ApiOperation({ summary: "Staff could not find the send-money payment: the customer can send a new proof" })
  rejectProof(@Param("id", ParseUUIDPipe) id: string, @Body() dto: RejectProofDto, @CurrentUser() user: AuthenticatedUser) {
    return this.proofs.reject(id, user.id, dto.note);
  }

  @Get()
  @RequirePermissions("payments:read")
  list(@Query() q: AdminPaymentListQueryDto) {
    return this.payments.adminList(q);
  }

  @Get(":id/events")
  @RequirePermissions("payments:read")
  events(@Param("id", ParseUUIDPipe) id: string) {
    return this.payments.adminEvents(id);
  }

  @Post(":id/reconcile")
  @HttpCode(200)
  @RequirePermissions("payments:read", "orders:write")
  @ApiOperation({ summary: "Compare provider status with local status and record the result" })
  reconcile(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ReconcileDto, @CurrentUser() user: AuthenticatedUser) {
    return this.payments.reconcile(id, user.id, { acceptRisk: dto.acceptRisk === true });
  }
}
