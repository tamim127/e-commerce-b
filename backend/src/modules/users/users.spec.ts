import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { customerOrderBy, pageArgs } from "./admin-users.service";
import { parseArgs } from "./cli/create-admin";
import { AddressDto } from "./dto/users.dto";

describe("create-admin CLI args", () => {
  const env = { ADMIN_PASSWORD: "Kroy-Bela#2026x" };
  it("parses flags and env", () => {
    expect(parseArgs(["--email", " Owner@Example.TEST ", "--name=Shop Owner"], env)).toEqual({
      email: "owner@example.test",
      fullName: "Shop Owner",
      password: "Kroy-Bela#2026x",
      resetPassword: false,
    });
    expect(parseArgs(["--reset-password"], { ...env, ADMIN_EMAIL: "a@example.test", ADMIN_NAME: "Admin" }).resetPassword).toBe(true);
  });
  it("refuses a password flag, weak passwords and bad input", () => {
    expect(() => parseArgs(["--email", "a@example.test", "--name", "A B", "--password", "x"], env)).toThrow(/ADMIN_PASSWORD/);
    expect(() => parseArgs(["--email", "a@example.test", "--name", "A B"], { ADMIN_PASSWORD: "password1" })).toThrow(/rejected/);
    expect(() => parseArgs(["--email", "nope", "--name", "A B"], env)).toThrow(/email/);
    expect(() => parseArgs(["--email", "a@example.test"], env)).toThrow(/name/);
    expect(() => parseArgs(["--email"], env)).toThrow(/needs a value/);
  });
});

describe("admin list helpers", () => {
  it("paginates with caps", () => {
    expect(pageArgs({})).toEqual({ page: 1, pageSize: 20, skip: 0, take: 20 });
    expect(pageArgs({ page: 3, pageSize: 500 })).toEqual({ page: 3, pageSize: 100, skip: 200, take: 100 });
  });
  it("maps sort strings", () => {
    expect(customerOrderBy(undefined)).toEqual({ createdAt: "desc" });
    expect(customerOrderBy("fullName")).toEqual({ fullName: "asc" });
    expect(customerOrderBy("-email")).toEqual({ email: "desc" });
  });
});

describe("AddressDto (mirrors src/lib/checkout.ts addressSchema)", () => {
  const valid = {
    fullName: "রহিম উদ্দিন",
    phone: "+8801812345678",
    division: "ঢাকা",
    district: "ঢাকা",
    upazila: "ধানমন্ডি",
    addressLine: "বাড়ি ১২, রোড ৫, ধানমন্ডি",
  };
  it("accepts and normalises", async () => {
    const dto = plainToInstance(AddressDto, valid);
    expect(await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).toHaveLength(0);
    expect(dto.phone).toBe("01812345678");
  });
  it("rejects short address lines and bad phones", async () => {
    const errs = await validate(plainToInstance(AddressDto, { ...valid, addressLine: "ছোট", phone: "123" }));
    expect(errs.map((e) => e.property).sort()).toEqual(["addressLine", "phone"]);
  });
});
