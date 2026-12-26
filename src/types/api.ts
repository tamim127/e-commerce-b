/**
 * Request/response shapes for the operations that need a backend (see qa-reports/API_CONTRACT_REQUIREMENTS.md).
 * These are the frontend's PROPOSED contracts until a backend confirms or changes them.
 */
import type { CheckoutValues } from "@/lib/checkout";
import type { ResolvedLine } from "@/lib/cart";
import type { Order } from "@/types";

/** Error body a backend should return; the UI maps `fieldErrors` onto form fields and shows `message` otherwise. */
export interface ApiErrorBody {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
  /** e.g. `{ lines: [...] }` for OUT_OF_STOCK. */
  details?: unknown;
  requestId?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors?: Record<string, string>;
  readonly details?: unknown;
  readonly requestId?: string;
  /** Seconds from a 429 Retry-After header, when present. */
  retryAfter?: number;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = "ApiError";
    this.status = status;
    this.code = body.code;
    this.fieldErrors = body.fieldErrors;
    this.details = body.details;
    this.requestId = body.requestId;
  }
}

/** `GET /auth/me`. Demo sign-ins only fill fullName and email. */
export interface SessionUser {
  id?: string;
  fullName: string;
  email: string;
  phone?: string;
  emailVerified?: boolean;
  roles?: string[];
  permissions?: string[];
  createdAt?: string;
}

export interface LoginRequest { email: string; password: string }
export interface RegisterRequest { fullName: string; email: string; phone: string; password: string }
export interface PasswordResetRequest { email: string }
export interface ContactRequest { name: string; email: string; phone: string; subject: string; message: string }
export interface NewsletterRequest { email: string }

/**
 * Order submission. A real backend receives product ids, variant ids and quantities and prices the order itself;
 * `lines` carries the resolved cart so demo mode can build the order locally.
 */
export interface CreateOrderRequest {
  customerId: string;
  values: CheckoutValues;
  couponCode: string | null;
  lines: ResolvedLine[];
  /** Owner setting (free-delivery threshold, taka). null = no offer; omitted = storefront default. */
  freeDeliveryThreshold?: number | null;
}
export type CreateOrderResponse = Order;

export interface TrackOrderRequest { orderNumber: string; phone: string }
/** `null` means no order matches that number and phone. */
export type TrackOrderResponse = Order | null;
