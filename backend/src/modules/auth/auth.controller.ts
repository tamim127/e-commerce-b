import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { AppError, CurrentUser, Public, type AuthenticatedUser } from "@/common/contracts";
import { AuthService, type SessionUser } from "./auth.service";
import { ipRateKey } from "../../common/client-ip";
import { clientIp } from "./cookie.util";
import { ChangePasswordDto, LoginDto, PasswordResetConfirmDto, PasswordResetRequestDto, RegisterDto, TokenDto } from "./dto/auth.dto";
import type { AuthRateLimiter } from "./rate-limiter";
import type { SessionView } from "./session.service";

/** Applies a limiter and sets `Retry-After` before rethrowing 429 RATE_LIMITED. */
export async function throttle(limiter: AuthRateLimiter, key: string, res: Response): Promise<void> {
  try {
    await limiter.consume(key);
  } catch (err) {
    if (err instanceof AppError) {
      const retry = (err.details as { retryAfter?: number } | undefined)?.retryAfter;
      if (retry) res.setHeader("Retry-After", String(retry));
    }
    throw err;
  }
}

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post("register")
  @HttpCode(201)
  async register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<SessionUser> {
    await throttle(this.auth.registerLimiter, `${ipRateKey(clientIp(req))}|${dto.email}`, res);
    return this.auth.register(dto, req, res);
  }

  @Public()
  @Post("login")
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<SessionUser> {
    await throttle(this.auth.loginLimiter, `${ipRateKey(clientIp(req))}|${dto.email}`, res);
    return this.auth.login(dto, req, res);
  }

  /** Public so an expired/invalid cookie can always be cleared. */
  @Public()
  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req, res);
  }

  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser): Promise<SessionUser> {
    return this.auth.sessionUser(user.id);
  }

  @Public()
  @Post("verify-email")
  @HttpCode(200)
  async verifyEmail(
    @Body() dto: TokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ emailVerified: true }> {
    await throttle(this.auth.sensitiveLimiter, `verify|${ipRateKey(clientIp(req))}`, res);
    return this.auth.verifyEmail(dto.token);
  }

  @Post("verify-email/resend")
  @HttpCode(202)
  async resendVerification(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) res: Response): Promise<{ accepted: true }> {
    await throttle(this.auth.sensitiveLimiter, `resend|${user.id}`, res);
    await this.auth.resendVerification(user);
    return { accepted: true };
  }

  @Public()
  @Post("password-reset")
  @HttpCode(202)
  async passwordReset(
    @Body() dto: PasswordResetRequestDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accepted: true }> {
    await throttle(this.auth.resetLimiter, `${ipRateKey(clientIp(req))}|${dto.email}`, res);
    await this.auth.requestPasswordReset(dto.email, req);
    return { accepted: true };
  }

  @Public()
  @Post("password-reset/confirm")
  @HttpCode(204)
  async passwordResetConfirm(
    @Body() dto: PasswordResetConfirmDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await throttle(this.auth.sensitiveLimiter, `reset-confirm|${ipRateKey(clientIp(req))}`, res);
    await this.auth.confirmPasswordReset(dto);
  }

  @Post("change-password")
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await throttle(this.auth.sensitiveLimiter, `change|${user.id}`, res);
    await this.auth.changePassword(user, dto, req, res);
  }

  @Get("sessions")
  sessions(@CurrentUser() user: AuthenticatedUser): Promise<SessionView[]> {
    return this.auth.listSessions(user);
  }

  @Delete("sessions/:id")
  @HttpCode(204)
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.revokeSession(user, id, res);
  }
}
