/**
 * Phone OTP (SMS) - INTERFACE ONLY. BLOCKER: no SMS gateway account (e.g. SSL Wireless, Infobip,
 * Twilio) or sender ID exists, so there is no implementation and no endpoint. Nothing in the API
 * pretends to send or verify an OTP. See engineering/contracts/api-auth.md "Phone OTP".
 *
 * Intended design once a provider is chosen:
 * - `POST /auth/otp/request {phone}`: 6-digit code, stored as SHA-256 hash with expiresAt (5 min),
 *   attempts counter (max 5), rate limit 3/10 min per phone and per IP.
 * - `POST /auth/otp/verify {phone, code}`: constant-time compare, single use, marks phoneVerifiedAt.
 * - Requires a schema request to A02 (PhoneOtp model, User.phoneVerifiedAt).
 */
export interface SmsOtpProvider {
  readonly name: string;
  /** Sends `code` to a normalised 01XXXXXXXXX number. Must throw on provider failure. */
  sendOtp(phone: string, code: string): Promise<void>;
}

export const SMS_OTP_PROVIDER = Symbol("SMS_OTP_PROVIDER");
