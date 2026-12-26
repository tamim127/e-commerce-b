import type { ValidationError } from "class-validator";
import { flattenValidationErrors, validationExceptionFactory } from "./validation";

describe("validation", () => {
  const errors: ValidationError[] = [
    { property: "email", constraints: { isEmail: "email must be an email" }, children: [] },
    { property: "name", constraints: { isNotEmpty: "নাম লিখুন" }, children: [] },
    { property: "extra", constraints: { whitelistValidation: "property extra should not exist" }, children: [] },
    {
      property: "items",
      children: [
        { property: "0", children: [{ property: "quantity", constraints: { min: "quantity must not be less than 1" }, children: [] }] },
      ],
    },
  ];

  it("flattens nested errors with dotted keys and Bengali messages", () => {
    const out = flattenValidationErrors(errors);
    expect(out).toEqual({
      email: "সঠিক ইমেইল ঠিকানা লিখুন।",
      name: "নাম লিখুন",
      extra: "এই ঘরটি গ্রহণযোগ্য নয়।",
      "items.0.quantity": "মানটি খুব ছোট।",
    });
  });

  it("builds a 400 VALIDATION_FAILED AppError", () => {
    const e = validationExceptionFactory(errors);
    expect(e.getStatus()).toBe(400);
    expect(e.code).toBe("VALIDATION_FAILED");
    expect(Object.keys(e.fieldErrors ?? {})).toHaveLength(4);
  });
});
