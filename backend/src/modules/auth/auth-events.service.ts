import { Injectable, Logger } from "@nestjs/common";
import type { Request, Response } from "express";

export interface LoginEvent {
  userId: string;
  req: Request;
  res: Response;
}
export type LoginListener = (event: LoginEvent) => Promise<void>;

/**
 * Registry other modules use to react to sign-in (register counts as sign-in), e.g. A04 merges the
 * guest cart: `authEvents.onLogin(async ({ userId, req, res }) => ...)` in an `onModuleInit`.
 * Listeners run sequentially and are awaited; a failing listener is logged (with its index) and does
 * not fail the login, because the session is already created.
 */
@Injectable()
export class AuthEventsService {
  private readonly logger = new Logger(AuthEventsService.name);
  private readonly listeners: LoginListener[] = [];

  onLogin(listener: LoginListener): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  async emitLogin(event: LoginEvent): Promise<{ failures: number }> {
    let failures = 0;
    for (const [index, listener] of this.listeners.entries()) {
      try {
        await listener(event);
      } catch (err) {
        failures += 1;
        this.logger.error(
          {
            listenerIndex: index,
            userId: event.userId,
            err: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : String(err),
          },
          "login listener failed",
        );
      }
    }
    return { failures };
  }
}
