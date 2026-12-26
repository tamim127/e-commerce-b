import { Inject, Logger, type OnModuleDestroy } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayInit,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { RedisService } from "../../common/redis/redis.service";
import { appConfig, type AppConfig } from "../../config/app.config";
import { SessionService } from "../auth/session.service";
import { SESSION_COOKIE } from "../auth/auth.config";
import { normaliseOrigin } from "../auth/origin.util";
import { hasAllPermissions } from "../auth/permissions.util";
import { BD_PHONE, normalizePhone } from "../auth/phone.util";
import { ordersConfig, type OrdersConfig } from "../orders/orders.config";
import { OrdersService } from "../orders/orders.service";
import { TrackOrderLimiter } from "../orders/track-limiter";
import { CourierEvents } from "./courier-events";

/** Socket.IO endpoint, under the API prefix so the storefront's same-origin /api/v1 proxy carries it. */
export const REALTIME_PATH = "/api/v1/realtime";
const STAFF_ROOM = "staff:orders";
const orderRoom = (n: string) => `order:${n}`;
/** Order rooms one socket may follow (a customer follows one, maybe a few). */
const MAX_ORDER_ROOMS = 5;

interface SocketData {
  userId?: string;
  staff?: boolean;
  ip: string;
  /** Session lookup started on connect; messages wait for it (a client may emit right after "connect"). */
  ready?: Promise<void>;
}

function cookieValue(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** Same rule as Express' TRUST_PROXY=1: the right-most X-Forwarded-For entry (appended by the trusted hop). */
function socketIp(s: Socket): string {
  const xff = s.handshake.headers["x-forwarded-for"];
  const raw = Array.isArray(xff) ? xff.join(",") : xff;
  const last = raw
    ?.split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .pop();
  return last || s.handshake.address || "unknown";
}

/**
 * Live order and parcel updates.
 * - Staff (session cookie with orders:read) join the staff room on connect and get `shipment:update` for every order.
 * - Customers send `track:subscribe` { orderNumber, phone } (same proof and rate limit as public tracking), or only
 *   { orderNumber } when signed in as the order's owner, and then get `track:update` (public tracking view: masked
 *   name, statuses, parcel progress; never address, phone or prices).
 * - Handshakes from a foreign Origin are refused (cross-site WebSocket hijacking).
 */
// addTrailingSlash: false, because the storefront proxy (Next) 308-redirects "/api/v1/realtime/" to "/api/v1/realtime".
@WebSocketGateway({
  addTrailingSlash: false,
  path: REALTIME_PATH,
  serveClient: false,
  cors: false,
  pingInterval: 25_000,
  pingTimeout: 20_000,
  maxHttpBufferSize: 4_096,
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly allowedOrigins: string[];
  private readonly limiter: TrackOrderLimiter;
  private unsubscribe: (() => void) | null = null;

  @WebSocketServer() server!: Server;

  constructor(
    private readonly sessions: SessionService,
    private readonly orders: OrdersService,
    private readonly events: CourierEvents,
    redis: RedisService,
    @Inject(appConfig.KEY) app: AppConfig,
    @Inject(ordersConfig.KEY) ordersCfg: OrdersConfig,
  ) {
    this.allowedOrigins = app.webOrigins.map((o) => normaliseOrigin(o)).filter((o): o is string => !!o);
    this.limiter = new TrackOrderLimiter(
      () => redis.usable(),
      ordersCfg.trackOrderLimit,
      10 * 60_000,
      app.throttle.enabled,
      Date.now,
      app.throttle.keyPrefix,
      { onSuccess: () => redis.reportSuccess(), onFailure: () => redis.reportFailure() },
    );
  }

  afterInit(server: Server): void {
    server.engine.opts.allowRequest = (req, cb) => {
      const origin = req.headers.origin;
      if (!origin) return cb(null, true); // non-browser clients; cookies are still required for staff data
      const o = normaliseOrigin(origin);
      cb(null, !!o && this.allowedOrigins.includes(o));
    };
    this.unsubscribe = this.events.onChanged((e) => void this.push(e.orderNumber));
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }

  handleConnection(client: Socket): Promise<void> {
    const data: SocketData = { ip: socketIp(client) };
    client.data = data;
    data.ready = this.identify(client, data);
    return data.ready;
  }

  private async identify(client: Socket, data: SocketData): Promise<void> {
    const token = cookieValue(client.handshake.headers.cookie, SESSION_COOKIE);
    if (!token) return;
    try {
      const user = await this.sessions.resolve(token);
      if (!user) return;
      data.userId = user.id;
      if (hasAllPermissions(user.permissions, ["orders:read"])) {
        data.staff = true;
        await client.join(STAFF_ROOM);
      }
    } catch (e) {
      this.logger.warn({ err: e instanceof Error ? e.message : String(e) }, "socket session lookup failed");
    }
  }

  @SubscribeMessage("track:subscribe")
  async subscribe(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const data = client.data as SocketData;
    await data.ready;
    const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const orderNumber = typeof b.orderNumber === "string" ? b.orderNumber.trim().toUpperCase().slice(0, 32) : "";
    const phone = typeof b.phone === "string" ? normalizePhone(b.phone) : undefined;
    if (!orderNumber || (phone !== undefined && !BD_PHONE.test(phone)) || (phone === undefined && !data.userId)) {
      return { ok: false, error: "INVALID" };
    }
    const joined = [...client.rooms].filter((r) => r.startsWith("order:"));
    if (joined.length >= MAX_ORDER_ROOMS && !joined.includes(orderRoom(orderNumber))) return { ok: false, error: "TOO_MANY" };
    const retryAfter = await this.limiter.hit(`track:${data.ip}`);
    if (retryAfter > 0) return { ok: false, error: "RATE_LIMITED", retryAfter };
    const view = await this.orders.trackingForSubscriber(orderNumber, { phone, userId: data.userId });
    if (!view) return { ok: false, error: "NOT_FOUND" };
    await client.join(orderRoom(view.orderNumber));
    return { ok: true, view };
  }

  @SubscribeMessage("track:unsubscribe")
  async unsubscribeOrder(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const n = body && typeof body === "object" ? (body as Record<string, unknown>).orderNumber : undefined;
    if (typeof n === "string") await client.leave(orderRoom(n.trim().toUpperCase()));
    return { ok: true };
  }

  /** Pushes a fresh view to everyone following the order, and a nudge to staff (they refetch with their own API). */
  private async push(orderNumber: string): Promise<void> {
    try {
      this.server.to(STAFF_ROOM).emit("shipment:update", { orderNumber });
      const room = orderRoom(orderNumber);
      const sockets = await this.server.in(room).fetchSockets();
      if (!sockets.length) return;
      // Internal read (the room was joined with a valid proof); `userId` is not checked here on purpose.
      const view = await this.orders.trackingForInternal(orderNumber);
      if (view) this.server.to(room).emit("track:update", view);
    } catch (e) {
      this.logger.warn({ orderNumber, err: e instanceof Error ? e.message : String(e) }, "realtime push failed");
    }
  }
}
