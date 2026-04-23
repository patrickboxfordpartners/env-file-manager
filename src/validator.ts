import { EnvFile, EnvVariable } from "./parser.js";

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  type: "missing" | "empty" | "format" | "unused";
  key: string;
  message: string;
  file?: string;
}

export class EnvValidator {
  private requiredKeys: Set<string>;
  private allowEmpty: boolean;

  constructor(requiredKeys: string[] = [], allowEmpty: boolean = false) {
    this.requiredKeys = new Set(requiredKeys);
    this.allowEmpty = allowEmpty;
  }

  validate(envFile: EnvFile): ValidationResult {
    const errors: ValidationError[] = [];
    const foundKeys = new Set<string>();

    // Check each variable
    for (const variable of envFile.variables) {
      foundKeys.add(variable.key);

      // Check for empty values
      if (!this.allowEmpty && (!variable.value || variable.value.trim() === "")) {
        errors.push({
          type: "empty",
          key: variable.key,
          message: `Variable "${variable.key}" has no value`,
          file: envFile.path,
        });
      }

      // Check format (basic validation)
      if (!/^[A-Z_][A-Z0-9_]*$/.test(variable.key)) {
        errors.push({
          type: "format",
          key: variable.key,
          message: `Variable "${variable.key}" does not follow naming convention (uppercase with underscores)`,
          file: envFile.path,
        });
      }
    }

    // Check for missing required keys
    for (const requiredKey of this.requiredKeys) {
      if (!foundKeys.has(requiredKey)) {
        errors.push({
          type: "missing",
          key: requiredKey,
          message: `Required variable "${requiredKey}" is missing`,
          file: envFile.path,
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  compareFiles(source: EnvFile, target: EnvFile): ValidationResult {
    const errors: ValidationError[] = [];
    const sourceKeys = new Set(source.variables.map((v) => v.key));
    const targetKeys = new Set(target.variables.map((v) => v.key));

    // Check for missing keys in target
    for (const key of sourceKeys) {
      if (!targetKeys.has(key)) {
        errors.push({
          type: "missing",
          key,
          message: `Variable "${key}" exists in ${source.path} but missing in ${target.path}`,
          file: target.path,
        });
      }
    }

    // Check for unused keys in target
    for (const key of targetKeys) {
      if (!sourceKeys.has(key)) {
        errors.push({
          type: "unused",
          key,
          message: `Variable "${key}" exists in ${target.path} but not in ${source.path}`,
          file: target.path,
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}
