import { Transform } from "class-transformer";

/** Env strings "true/false/1/0/yes/no" -> boolean. Anything else is left as is so @IsBoolean() reports it. */
export const EnvBoolean = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value === "boolean") return value;
    if (typeof value !== "string") return value;
    const v = value.trim().toLowerCase();
    if (["true", "1", "yes", "on"].includes(v)) return true;
    if (["false", "0", "no", "off"].includes(v)) return false;
    return value;
  });

/** Env string -> integer. Non-numeric strings are left as is so @IsInt() reports them. */
export const EnvInt = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value === "number") return value;
    if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return Number(value.trim());
    return value;
  });

/** Comma separated env string -> trimmed non-empty string[]. */
export const EnvList = () =>
  Transform(({ value }: { value: unknown }) => {
    if (Array.isArray(value)) return value;
    if (typeof value !== "string") return value;
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  });
