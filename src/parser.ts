import fs from "node:fs";
import path from "node:path";

export interface EnvVariable {
  key: string;
  value?: string;
  comment?: string;
}

export interface EnvFile {
  path: string;
  variables: EnvVariable[];
}

export class EnvParser {
  static parse(filePath: string): EnvFile {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const content = fs.readFileSync(filePath, "utf-8");
    const lines = content.split("\n");
    const variables: EnvVariable[] = [];
    let currentComment: string | undefined;

    for (const line of lines) {
      const trimmed = line.trim();

      // Skip empty lines
      if (!trimmed) {
        currentComment = undefined;
        continue;
      }

      // Handle comments
      if (trimmed.startsWith("#")) {
        currentComment = trimmed.substring(1).trim();
        continue;
      }

      // Parse key=value
      const match = trimmed.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (match) {
        const key = match[1];
        let value = match[2];

        // Remove quotes if present
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }

        variables.push({
          key,
          value: value || undefined,
          comment: currentComment,
        });

        currentComment = undefined;
      }
    }

    return {
      path: filePath,
      variables,
    };
  }

  static stringify(envFile: EnvFile): string {
    let content = "";

    for (const variable of envFile.variables) {
      if (variable.comment) {
        content += `# ${variable.comment}\n`;
      }

      const value = variable.value || "";
      const needsQuotes = value.includes(" ") || value.includes("#") || value.includes("$");
      const formattedValue = needsQuotes ? `"${value}"` : value;

      content += `${variable.key}=${formattedValue}\n`;
    }

    return content;
  }

  static write(envFile: EnvFile): void {
    const content = this.stringify(envFile);
    fs.writeFileSync(envFile.path, content, "utf-8");
  }
}
