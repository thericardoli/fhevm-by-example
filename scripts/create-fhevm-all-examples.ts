/**
 * create-fhevm-all-examples - Generate standalone repos for all examples.
 *
 * Usage: ts-node scripts/create-fhevm-all-examples.ts [output-dir]
 *
 * Default output directory: ./output
 */

import * as fs from "fs";
import * as path from "path";

import { createExample } from "./create-fhevm-example";
import { EXAMPLES_MAP } from "./fhevm-examples-map";

enum Color {
  Reset = "\x1b[0m",
  Green = "\x1b[32m",
  Blue = "\x1b[34m",
  Yellow = "\x1b[33m",
  Red = "\x1b[31m",
  Cyan = "\x1b[36m",
}

function log(message: string, color: Color = Color.Reset): void {
  console.log(`${color}${message}${Color.Reset}`);
}

function success(message: string): void {
  log(`✅ ${message}`, Color.Green);
}

function info(message: string): void {
  log(`ℹ️  ${message}`, Color.Blue);
}

function warn(message: string): void {
  log(`⚠️  ${message}`, Color.Yellow);
}

const DEFAULT_OUTPUT_ROOT = path.join(process.cwd(), "output");

function main(): void {
  const args = process.argv.slice(2);

  // Show help
  if (args.includes("--help") || args.includes("-h")) {
    log("FHEVM All-Examples Generator", Color.Cyan);
    log("\nUsage: npm run create-all [output-dir]\n");
    log("Default output directory: ./output\n");
    log("Available examples:", Color.Yellow);
    for (const [name, cfg] of Object.entries(EXAMPLES_MAP)) {
      log(`  ${name}`, Color.Green);
      log(`    ${cfg.description}`, Color.Reset);
    }
    process.exit(0);
  }

  const outputRoot = path.resolve(process.cwd(), args[0] || DEFAULT_OUTPUT_ROOT);
  const examples = Object.keys(EXAMPLES_MAP).sort();

  log("\n" + "=".repeat(60), Color.Cyan);
  log("FHEVM All-Examples Generator", Color.Cyan);
  log("=".repeat(60), Color.Cyan);
  info(`Output directory: ${outputRoot}`);
  info(`Total examples: ${examples.length}`);

  // Clean output directory if it exists
  if (fs.existsSync(outputRoot)) {
    warn(`Cleaning existing output directory: ${outputRoot}`);
    fs.rmSync(outputRoot, { recursive: true, force: true });
  }
  fs.mkdirSync(outputRoot, { recursive: true });

  // Generate all examples
  for (let idx = 0; idx < examples.length; idx++) {
    const slug = examples[idx];
    const outputDir = path.join(outputRoot, `fhevm-example-${slug}`);

    log("\n" + "-".repeat(60), Color.Cyan);
    info(`[${idx + 1}/${examples.length}] Generating: ${slug}`);

    createExample(slug, outputDir);
  }

  // Final summary
  log("\n" + "=".repeat(60), Color.Green);
  success(`All ${examples.length} examples generated successfully!`);
  log("=".repeat(60), Color.Green);
  log(`\n📁 Output: ${outputRoot}`, Color.Yellow);
}

main();
