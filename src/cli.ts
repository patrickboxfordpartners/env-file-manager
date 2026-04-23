#!/usr/bin/env node
import { Command } from "commander";
import { EnvParser } from "./parser.js";
import { EnvValidator } from "./validator.js";
import { EnvSync } from "./sync.js";
import chalk from "chalk";
import { glob } from "glob";
import fs from "node:fs";

const program = new Command();

program
  .name("env-file-manager")
  .description("Sync and validate environment variables across projects")
  .version("1.0.0");

program
  .command("validate")
  .description("Validate an environment file")
  .argument("<file>", "Path to .env file")
  .option("-r, --required <keys...>", "Required environment variable keys")
  .option("--allow-empty", "Allow empty values", false)
  .action(async (file, options) => {
    try {
      const envFile = EnvParser.parse(file);
      const validator = new EnvValidator(options.required || [], options.allowEmpty);
      const result = validator.validate(envFile);

      console.log(chalk.bold(`\nValidating ${file}\n`));

      if (result.valid) {
        console.log(chalk.green("✓ Validation passed"));
        console.log(chalk.gray(`Found ${envFile.variables.length} variables`));
      } else {
        console.log(chalk.red("✗ Validation failed\n"));
        result.errors.forEach((error, index) => {
          console.log(chalk.red(`${index + 1}. [${error.type}] ${error.message}`));
        });
        process.exit(1);
      }
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command("compare")
  .description("Compare two environment files")
  .argument("<source>", "Source .env file")
  .argument("<target>", "Target .env file")
  .action(async (source, target) => {
    try {
      const sourceFile = EnvParser.parse(source);
      const targetFile = EnvParser.parse(target);
      const validator = new EnvValidator();
      const result = validator.compareFiles(sourceFile, targetFile);

      console.log(chalk.bold(`\nComparing:\n  ${source}\n  ${target}\n`));

      if (result.valid) {
        console.log(chalk.green("✓ Files are in sync"));
      } else {
        console.log(chalk.yellow("⚠ Differences found:\n"));

        const missing = result.errors.filter((e) => e.type === "missing");
        const unused = result.errors.filter((e) => e.type === "unused");

        if (missing.length > 0) {
          console.log(chalk.red("Missing in target:"));
          missing.forEach((error) => {
            console.log(chalk.red(`  - ${error.key}`));
          });
        }

        if (unused.length > 0) {
          console.log(chalk.yellow("\nExtra in target:"));
          unused.forEach((error) => {
            console.log(chalk.yellow(`  + ${error.key}`));
          });
        }

        process.exit(1);
      }
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command("sync")
  .description("Sync environment variables from source to target(s)")
  .argument("<source>", "Source .env file")
  .argument("<targets...>", "Target .env file(s) or glob patterns")
  .option("--overwrite", "Overwrite existing values", false)
  .option("--no-preserve-values", "Don't preserve existing values in target")
  .option("--no-merge-comments", "Don't merge comments from target")
  .option("--dry-run", "Show what would be changed without writing", false)
  .action(async (source, targets, options) => {
    try {
      const sourceFile = EnvParser.parse(source);

      // Expand glob patterns
      const targetPaths: string[] = [];
      for (const pattern of targets) {
        if (pattern.includes("*")) {
          const matches = await glob(pattern);
          targetPaths.push(...matches);
        } else {
          targetPaths.push(pattern);
        }
      }

      if (targetPaths.length === 0) {
        console.log(chalk.yellow("No target files found"));
        return;
      }

      console.log(chalk.bold(`\nSyncing from ${source} to ${targetPaths.length} file(s):\n`));

      for (const targetPath of targetPaths) {
        const syncedFile = EnvSync.sync(sourceFile, targetPath, {
          overwrite: options.overwrite,
          preserveValues: options.preserveValues,
          mergeComments: options.mergeComments,
        });

        console.log(chalk.cyan(`${targetPath}`));
        console.log(chalk.gray(`  Variables: ${syncedFile.variables.length}`));

        if (!options.dryRun) {
          EnvParser.write(syncedFile);
          console.log(chalk.green("  ✓ Written"));
        } else {
          console.log(chalk.gray("  (dry run - not written)"));
        }
      }

      if (options.dryRun) {
        console.log(chalk.yellow("\nDry run complete - no files were modified"));
      } else {
        console.log(chalk.green(`\n✓ Synced ${targetPaths.length} file(s)`));
      }
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command("list")
  .description("List all variables in an environment file")
  .argument("<file>", "Path to .env file")
  .option("--values", "Show values (hidden by default)", false)
  .action(async (file, options) => {
    try {
      const envFile = EnvParser.parse(file);

      console.log(chalk.bold(`\nVariables in ${file} (${envFile.variables.length}):\n`));

      envFile.variables.forEach((variable) => {
        const value = options.values ? variable.value || "(empty)" : "***";
        console.log(chalk.cyan(`${variable.key}`) + chalk.gray(`=${value}`));
        if (variable.comment) {
          console.log(chalk.gray(`  # ${variable.comment}`));
        }
      });
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command("generate")
  .description("Generate a new .env file from .env.example")
  .argument("<example>", "Path to .env.example file")
  .argument("<output>", "Path for output .env file")
  .option("--overwrite", "Overwrite existing file", false)
  .action(async (example, output, options) => {
    try {
      if (fs.existsSync(output) && !options.overwrite) {
        console.error(chalk.red(`Error: ${output} already exists. Use --overwrite to replace it.`));
        process.exit(1);
      }

      const exampleFile = EnvParser.parse(example);
      const newFile = {
        path: output,
        variables: exampleFile.variables.map((v) => ({
          key: v.key,
          value: "",
          comment: v.comment,
        })),
      };

      EnvParser.write(newFile);
      console.log(chalk.green(`✓ Generated ${output} with ${newFile.variables.length} variables`));
      console.log(chalk.gray("Remember to fill in the values!"));
    } catch (error) {
      console.error(chalk.red("Error:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program.parse();
