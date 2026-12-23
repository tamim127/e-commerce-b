import { Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthEventsService } from "./auth-events.service";
import { appConfig, type AppConfig } from "@/config/app.config";
import { AUTH_CONFIG, buildAuthConfig } from "./auth.config";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { SessionService } from "./session.service";

/**
 * Global: registers the default-deny AuthGuard as APP_GUARD and exports AuthEventsService,
 * SessionService and AuthService (UsersModule uses them for profile email changes and suspension).
 * Depends on the global PrismaModule and MailModule.
 */
@Global()
@Module({
  controllers: [AuthController],
  providers: [
    { provide: AUTH_CONFIG, inject: [appConfig.KEY], useFactory: (core: AppConfig) => buildAuthConfig(core, process.env) },
    SessionService,
    AuthEventsService,
    AuthService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [AUTH_CONFIG, SessionService, AuthEventsService, AuthService],
})
export class AuthModule {}
