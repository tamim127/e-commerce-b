import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { AppError } from "./contracts";
import { PageQueryDto, parseSort, skipTake, toOrderBy, toPage } from "./pagination";

function validate(query: Record<string, unknown>) {
  const dto = plainToInstance(PageQueryDto, query);
  return { dto, errors: validateSync(dto) };
}

describe("pagination", () => {
  it("defaults page=1 pageSize=20", () => {
    const { dto, errors } = validate({});
    expect(errors).toHaveLength(0);
    expect(dto).toMatchObject({ page: 1, pageSize: 20 });
  });

  it("converts query strings", () => {
    const { dto, errors } = validate({ page: "3", pageSize: "50", sort: "-createdAt" });
    expect(errors).toHaveLength(0);
    expect(dto).toMatchObject({ page: 3, pageSize: 50, sort: "-createdAt" });
  });

  it.each([{ page: "0" }, { page: "x" }, { pageSize: "101" }, { pageSize: "0" }, { sort: "name;drop" }])("rejects %p", (q) => {
    expect(validate(q).errors.length).toBeGreaterThan(0);
  });

  it("skipTake / toPage", () => {
    expect(skipTake({ page: 3, pageSize: 20 })).toEqual({ skip: 40, take: 20 });
    expect(skipTake({ page: 1, pageSize: 1000 })).toEqual({ skip: 0, take: 100 });
    expect(toPage(["a"], 41, { page: 3, pageSize: 20 })).toEqual({ items: ["a"], total: 41, page: 3, pageSize: 20 });
  });

  describe("parseSort", () => {
    it("parses asc/desc from a list", () => {
      expect(parseSort("name", ["name", "createdAt"])).toEqual({ field: "name", direction: "asc" });
      expect(parseSort("-createdAt", ["name", "createdAt"])).toEqual({ field: "createdAt", direction: "desc" });
    });
    it("maps public names to fields", () => {
      expect(parseSort("-price", { price: "basePrice" })).toEqual({ field: "basePrice", direction: "desc" });
    });
    it("returns the fallback when empty", () => {
      expect(parseSort(undefined, ["name"], { field: "createdAt", direction: "desc" })).toEqual({ field: "createdAt", direction: "desc" });
      expect(parseSort("", ["name"])).toBeUndefined();
    });
    it("rejects non-whitelisted fields with VALIDATION_FAILED", () => {
      try {
        parseSort("passwordHash", ["name"]);
        throw new Error("expected throw");
      } catch (e) {
        expect(e).toBeInstanceOf(AppError);
        expect((e as AppError).code).toBe("VALIDATION_FAILED");
        expect((e as AppError).fieldErrors?.sort).toBeDefined();
      }
      expect(() => parseSort("__proto__", { name: "name" })).toThrow(AppError);
    });
  });

  it("toOrderBy supports relation paths", () => {
    expect(toOrderBy({ field: "createdAt", direction: "desc" })).toEqual({ createdAt: "desc" });
    expect(toOrderBy({ field: "category.name", direction: "asc" })).toEqual({ category: { name: "asc" } });
    expect(toOrderBy(undefined)).toBeUndefined();
  });
});
