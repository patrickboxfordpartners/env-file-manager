import { EnvFile, EnvParser, EnvVariable } from "./parser.js";
import fs from "node:fs";

export interface SyncOptions {
  overwrite?: boolean;
  mergeComments?: boolean;
  preserveValues?: boolean;
}

export class EnvSync {
  static sync(source: EnvFile, targetPath: string, options: SyncOptions = {}): EnvFile {
    const { overwrite = false, mergeComments = true, preserveValues = true } = options;

    // Parse target if it exists
    let target: EnvFile | null = null;
    if (fs.existsSync(targetPath)) {
      target = EnvParser.parse(targetPath);
    }

    const targetVariables: EnvVariable[] = [];
    const targetMap = new Map<string, EnvVariable>();

    // Build map of target variables
    if (target) {
      for (const variable of target.variables) {
        targetMap.set(variable.key, variable);
      }
    }

    // Merge variables from source
    for (const sourceVar of source.variables) {
      const targetVar = targetMap.get(sourceVar.key);

      if (targetVar) {
        // Variable exists in target
        targetVariables.push({
          key: sourceVar.key,
          value: preserveValues ? targetVar.value : sourceVar.value,
          comment: mergeComments && targetVar.comment ? targetVar.comment : sourceVar.comment,
        });
        targetMap.delete(sourceVar.key);
      } else {
        // New variable from source
        targetVariables.push({
          key: sourceVar.key,
          value: overwrite ? sourceVar.value : undefined,
          comment: sourceVar.comment,
        });
      }
    }

    // Add remaining target variables if preserving
    if (preserveValues && !overwrite) {
      for (const [key, variable] of targetMap) {
        targetVariables.push(variable);
      }
    }

    return {
      path: targetPath,
      variables: targetVariables,
    };
  }

  static syncMultiple(source: EnvFile, targetPaths: string[], options: SyncOptions = {}): EnvFile[] {
    return targetPaths.map((targetPath) => this.sync(source, targetPath, options));
  }
}
