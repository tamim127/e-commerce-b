import { HttpStatus, ValidationPipe, type ValidationError } from "@nestjs/common";
import { AppError } from "./contracts";
import { DEFAULT_MESSAGES, ErrorCode } from "./error-codes";

/** Bengali fallbacks for class-validator's built-in English messages. DTOs may pass their own `message`. */
const CONSTRAINT_MESSAGES: Record<string, string> = {
  whitelistValidation: "এই ঘরটি গ্রহণযোগ্য নয়।",
  isNotEmpty: "এই ঘরটি পূরণ করা আবশ্যক।",
  isDefined: "এই ঘরটি পূরণ করা আবশ্যক।",
  isEmail: "সঠিক ইমেইল ঠিকানা লিখুন।",
  isString: "লেখা (টেক্সট) দিতে হবে।",
  isInt: "পূর্ণসংখ্যা দিতে হবে।",
  isNumber: "সংখ্যা দিতে হবে।",
  isBoolean: "হ্যাঁ/না মান দিতে হবে।",
  isUUID: "সঠিক আইডি দিতে হবে।",
  isEnum: "প্রদত্ত মানটি গ্রহণযোগ্য নয়।",
  isIn: "প্রদত্ত মানটি গ্রহণযোগ্য নয়।",
  min: "মানটি খুব ছোট।",
  max: "মানটি খুব বড়।",
  minLength: "লেখাটি খুব ছোট।",
  maxLength: "লেখাটি খুব বড়।",
  matches: "ফরম্যাট সঠিক নয়।",
  isDateString: "সঠিক তারিখ দিতে হবে।",
  isISO8601: "সঠিক তারিখ দিতে হবে।",
  isArray: "তালিকা দিতে হবে।",
  arrayMinSize: "অন্তত একটি মান দিতে হবে।",
  arrayMaxSize: "অনেক বেশি মান দেওয়া হয়েছে।",
  isUrl: "সঠিক লিংক দিতে হবে।",
  isPositive: "ধনাত্মক সংখ্যা দিতে হবে।",
  nestedValidation: "তথ্য সঠিক নয়।",
};

/** True when the text contains Bengali characters (i.e. the DTO author wrote a user-facing message). */
const BENGALI = /[\u0980-\u09FF]/;

function pickMessage(constraints: Record<string, string>): string {
  const entries = Object.entries(constraints);
  const custom = entries.find(([, msg]) => BENGALI.test(msg));
  if (custom) return custom[1];
  for (const [key] of entries) if (CONSTRAINT_MESSAGES[key]) return CONSTRAINT_MESSAGES[key];
  return "মানটি সঠিক নয়।";
}

/** Flattens nested ValidationErrors into `{ "address.phone": "message" }` (array items: `items.0.quantity`). */
export function flattenValidationErrors(errors: ValidationError[], parent = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const error of errors) {
    const path = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints && Object.keys(error.constraints).length) out[path] = pickMessage(error.constraints);
    if (error.children?.length) Object.assign(out, flattenValidationErrors(error.children, path));
  }
  return out;
}

export function validationExceptionFactory(errors: ValidationError[]): AppError {
  return new AppError(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_FAILED, DEFAULT_MESSAGES.VALIDATION_FAILED, {
    fieldErrors: flattenValidationErrors(errors),
  });
}

/**
 * Global pipe. Note: implicit conversion is OFF (it turns "false" into true). Query DTOs convert explicitly
 * with `@Type(() => Number)` or the helpers in `common/transforms.ts`.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: false,
    validationError: { target: false, value: false },
    exceptionFactory: validationExceptionFactory,
  });
}
