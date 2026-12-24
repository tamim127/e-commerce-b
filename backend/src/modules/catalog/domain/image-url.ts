import { registerDecorator, type ValidationOptions } from "class-validator";

/** Uploaded media (/media/...) or an absolute https URL (host policy below). */
export const IMAGE_URL_SHAPE = /^(\/media\/[A-Za-z0-9._/-]{1,300}|https:\/\/[^\s"'<>]{1,1000})$/;

/** Parses MEDIA_ALLOWED_IMAGE_HOSTS: comma separated host names; `*.example.com` allows every subdomain (not the apex). */
export function parseAllowedImageHosts(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

function hostAllowed(host: string, allowed: readonly string[]): boolean {
  return allowed.some((a) => (a.startsWith("*.") ? host.endsWith(a.slice(1)) && host.length > a.length - 1 : host === a));
}

/**
 * Image URL policy for admin-entered images (categories, brands, products, campaigns):
 *  - `/media/...` (uploaded through the media library) is always fine;
 *  - an https URL must have a host in MEDIA_ALLOWED_IMAGE_HOSTS. With the list EMPTY: any https host is accepted outside
 *    production (development convenience), NO remote host is accepted in production (only /media/ paths).
 * An admin account (or a stolen admin session) can therefore not make the storefront load images, trackers or tracking
 * pixels from an arbitrary third-party host.
 */
export function isAllowedImageUrl(value: unknown, allowedHosts: readonly string[], production: boolean): boolean {
  if (typeof value !== "string" || !IMAGE_URL_SHAPE.test(value)) return false;
  if (value.startsWith("/media/")) return !value.includes("..");
  let host: string;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    host = url.hostname.toLowerCase();
  } catch {
    return false;
  }
  if (allowedHosts.length === 0) return !production;
  return hostAllowed(host, allowedHosts);
}

/** class-validator decorator: `@IsAdminImageUrl({ message })`. Reads the policy from the environment at validation time. */
export function IsAdminImageUrl(options?: ValidationOptions) {
  return (object: object, propertyName: string): void => {
    registerDecorator({
      name: "isAdminImageUrl",
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) =>
          isAllowedImageUrl(value, parseAllowedImageHosts(process.env.MEDIA_ALLOWED_IMAGE_HOSTS), process.env.NODE_ENV === "production"),
      },
    });
  };
}
