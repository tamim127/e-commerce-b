import { plainToInstance, type ClassConstructor } from "class-transformer";
import { validateSync, type ValidationError } from "class-validator";

/** Thrown at boot when environment variables are missing or invalid. Lists every problem at once. */
export class EnvValidationError extends Error {
  constructor(
    readonly scope: string,
    readonly problems: string[],
  ) {
    super(`Invalid environment configuration (${scope}):\n  - ${problems.join("\n  - ")}`);
    this.name = "EnvValidationError";
  }
}

function collect(errors: ValidationError[], out: string[]): void {
  for (const error of errors) {
    for (const message of Object.values(error.constraints ?? {})) out.push(`${error.property}: ${message}`);
    if (error.children?.length) collect(error.children, out);
  }
}

/**
 * Validates `env` (usually `process.env`) against a class-validator class and returns the typed,
 * transformed instance. Unknown keys are ignored (the environment always contains unrelated variables).
 * Empty strings are treated as "not set" so `.env` lines like `FOO=` fall back to defaults.
 */
export function validateEnv<T extends object>(cls: ClassConstructor<T>, env: Record<string, unknown>, scope = cls.name): T {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== "" && value !== undefined) cleaned[key] = value;
  }
  const instance = plainToInstance(cls, cleaned, { exposeDefaultValues: true });
  const errors = validateSync(instance, { skipMissingProperties: false, forbidUnknownValues: false });
  if (errors.length) {
    const problems: string[] = [];
    collect(errors, problems);
    throw new EnvValidationError(scope, problems);
  }
  return instance;
}
