import { Transform } from "class-transformer";

/** Query/form string -> boolean ("true"/"1" -> true, "false"/"0" -> false). Other values stay as is so @IsBoolean() rejects them. */
export const ToBoolean = () =>
  Transform(({ value }: { value: unknown }) => {
    if (value === "true" || value === "1" || value === true) return true;
    if (value === "false" || value === "0" || value === false) return false;
    return value;
  });

/** Query string -> number when it is numeric; other values stay as is so @IsInt()/@IsNumber() rejects them. */
export const ToNumber = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) return Number(value);
    return value;
  });

/** Trims strings (and turns empty strings into undefined, so @IsOptional() applies). */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== "string") return value;
    const t = value.trim();
    return t === "" ? undefined : t;
  });

/** Comma separated query string or repeated query param -> string[]. */
export const ToStringArray = () =>
  Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null || value === "") return undefined;
    const arr = Array.isArray(value) ? value : String(value).split(",");
    return arr.map((v) => String(v).trim()).filter(Boolean);
  });
