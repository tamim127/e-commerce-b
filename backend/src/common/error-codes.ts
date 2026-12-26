/**
 * Error code catalogue shared by the global exception filter and the docs
 * (engineering/contracts/api-foundation.md). Module-specific codes (EMAIL_TAKEN, OUT_OF_STOCK, ...) are thrown
 * by their modules with AppError; this file holds the codes the foundation itself produces and their default
 * user-safe Bengali messages.
 */
export const ErrorCode = {
  VALIDATION_FAILED: "VALIDATION_FAILED",
  BAD_REQUEST: "BAD_REQUEST",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  METHOD_NOT_ALLOWED: "METHOD_NOT_ALLOWED",
  CONFLICT: "CONFLICT",
  IDEMPOTENCY_CONFLICT: "IDEMPOTENCY_CONFLICT",
  IDEMPOTENCY_IN_PROGRESS: "IDEMPOTENCY_IN_PROGRESS",
  IDEMPOTENCY_KEY_REQUIRED: "IDEMPOTENCY_KEY_REQUIRED",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  UNSUPPORTED_MEDIA_TYPE: "UNSUPPORTED_MEDIA_TYPE",
  UNPROCESSABLE: "UNPROCESSABLE",
  RATE_LIMITED: "RATE_LIMITED",
  NOT_READY: "NOT_READY",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
  INTERNAL: "INTERNAL",
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_FAILED: "প্রদত্ত তথ্য সঠিক নয়। অনুগ্রহ করে চিহ্নিত ঘরগুলো ঠিক করুন।",
  BAD_REQUEST: "অনুরোধটি সঠিক নয়।",
  UNAUTHENTICATED: "অনুগ্রহ করে লগইন করুন।",
  FORBIDDEN: "এই কাজের অনুমতি আপনার নেই।",
  NOT_FOUND: "যা খুঁজছেন তা পাওয়া যায়নি।",
  METHOD_NOT_ALLOWED: "এই পদ্ধতিটি সমর্থিত নয়।",
  CONFLICT: "তথ্যটি ইতিমধ্যে বিদ্যমান বা অন্য পরিবর্তনের সাথে সাংঘর্ষিক।",
  IDEMPOTENCY_CONFLICT: "একই অনুরোধ-কী ভিন্ন তথ্যের সাথে আগে ব্যবহার করা হয়েছে।",
  IDEMPOTENCY_IN_PROGRESS: "আপনার আগের অনুরোধটি এখনও প্রক্রিয়াধীন। একটু পরে আবার চেষ্টা করুন।",
  IDEMPOTENCY_KEY_REQUIRED: "অনুরোধ-কী (Idempotency-Key) প্রয়োজন।",
  PAYLOAD_TOO_LARGE: "পাঠানো তথ্যের আকার অনেক বড়।",
  UNSUPPORTED_MEDIA_TYPE: "এই ধরনের তথ্য গ্রহণযোগ্য নয়।",
  UNPROCESSABLE: "অনুরোধটি প্রক্রিয়া করা যায়নি।",
  RATE_LIMITED: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  NOT_READY: "সার্ভিস এখনও প্রস্তুত নয়।",
  SERVICE_UNAVAILABLE: "সার্ভিস সাময়িকভাবে বন্ধ আছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  INTERNAL: "অপ্রত্যাশিত একটি সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
};

/** Default code for an HTTP status when the thrower did not give one (plain Nest HttpExceptions). */
export function codeForStatus(status: number): ErrorCode {
  switch (status) {
    case 400:
      return ErrorCode.BAD_REQUEST;
    case 401:
      return ErrorCode.UNAUTHENTICATED;
    case 403:
      return ErrorCode.FORBIDDEN;
    case 404:
      return ErrorCode.NOT_FOUND;
    case 405:
      return ErrorCode.METHOD_NOT_ALLOWED;
    case 409:
      return ErrorCode.CONFLICT;
    case 413:
      return ErrorCode.PAYLOAD_TOO_LARGE;
    case 415:
      return ErrorCode.UNSUPPORTED_MEDIA_TYPE;
    case 422:
      return ErrorCode.UNPROCESSABLE;
    case 429:
      return ErrorCode.RATE_LIMITED;
    case 503:
      return ErrorCode.SERVICE_UNAVAILABLE;
    default:
      return status >= 500 ? ErrorCode.INTERNAL : ErrorCode.BAD_REQUEST;
  }
}
