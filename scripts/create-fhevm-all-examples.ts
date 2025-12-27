/**
 * create-fhevm-all-examples - CLI tool to generate standalone repos for all examples in EXAMPLES_MAP.
 *
 * Usage:
 *   tsx scripts/create-fhevm-all-examples.ts [output-root] [--skip-existing] [--only <a,b,c>] [--exclude <a,b,c>]
 *
 * Examples:
 *   tsx scripts/create-fhevm-all-examples.ts
 *   tsx scripts/create-fhevm-all-examples.ts ./output --skip-existing
 *   tsx scripts/create-fhevm-all-examples.ts --only fhe-counter,blind-auction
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

function error(message: string): never {
  log(`❌ Error: ${message}`, Color.Red);
  process.exit(1);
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

type Options = {
  outputRoot: string;
  skipExisting: boolean;
  only: Set<string> | null;
  exclude: Set<string>;
};

function parseCsv(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function usage(): void {
  log("FHEVM All-Examples Generator", Color.Cyan);
  log(
    "\nUsage: tsx scripts/create-fhevm-all-examples.ts [output-root] [--skip-existing] [--only <a,b,c>] [--exclude <a,b,c>]\n",
  );
  log("Examples:", Color.Yellow);
  log("  tsx scripts/create-fhevm-all-examples.ts");
  log("  tsx scripts/create-fhevm-all-examples.ts ./output --skip-existing");
  log("  tsx scripts/create-fhevm-all-examples.ts --only fhe-counter,blind-auction");
  log("\nAvailable examples:", Color.Yellow);
  for (const [name, cfg] of Object.entries(EXAMPLES_MAP)) {
    log(`  ${name}`, Color.Green);
    log(`    ${cfg.description}`, Color.Reset);
  }
}

function parseArgs(argv: string[]): Options {
  let outputRoot = DEFAULT_OUTPUT_ROOT;
  let skipExisting = false;
  let only: Set<string> | null = null;
  const exclude = new Set<string>();

  let seenPositionalOutputRoot = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "--help" || arg === "-h") {
      usage();
      process.exit(0);
    }

    if (arg === "--skip-existing") {
      skipExisting = true;
      continue;
    }

    if (arg === "--only") {
      const value = argv[i + 1];
      if (!value) error("--only expects a comma-separated list");
      i++;
      only = new Set(parseCsv(value));
      continue;
    }

    if (arg === "--exclude") {
      const value = argv[i + 1];
      if (!value) error("--exclude expects a comma-separated list");
      i++;
      for (const slug of parseCsv(value)) exclude.add(slug);
      continue;
    }

    if (arg === "--out-root" || arg === "--output-root") {
      const value = argv[i + 1];
      if (!value) error(`${arg} expects a directory path`);
      i++;
      outputRoot = value;
      seenPositionalOutputRoot = true;
      continue;
    }

    if (arg.startsWith("--")) {
      error(`Unknown option: ${arg}`);
    }

    if (seenPositionalOutputRoot) {
      error(`Unexpected extra argument: ${arg}`);
    }
    outputRoot = arg;
    seenPositionalOutputRoot = true;
  }

  return { outputRoot, skipExisting, only, exclude };
}

function validateExampleSlugs(slugs: Iterable<string>, label: string): void {
  const unknown = Array.from(slugs)
    .filter((s) => !(s in EXAMPLES_MAP))
    .sort();
  if (unknown.length > 0) {
    error(`${label} contains unknown example(s): ${unknown.join(", ")}`);
  }
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));

  if (options.only) validateExampleSlugs(options.only, "--only");
  if (options.exclude.size > 0) validateExampleSlugs(options.exclude, "--exclude");

  const outputRoot = path.resolve(process.cwd(), options.outputRoot);

  const all = Object.keys(EXAMPLES_MAP).sort();
  let selected = all;

  if (options.only) {
    selected = selected.filter((s) => options.only?.has(s));
  }

  if (options.exclude.size > 0) {
    selected = selected.filter((s) => !options.exclude.has(s));
  }

  if (selected.length === 0) {
    warn("No examples selected.");
    process.exit(0);
  }

  info(`Selected examples: ${selected.length}/${all.length}`);
  info(`Output root: ${outputRoot}`);
  if (options.skipExisting) info("Mode: skip existing output directories");

  for (let idx = 0; idx < selected.length; idx++) {
    const slug = selected[idx];
    const outputDir = path.join(outputRoot, `fhevm-example-${slug}`);

    log("\n" + "-".repeat(60), Color.Cyan);
    info(`[${idx + 1}/${selected.length}] ${slug}`);

    if (fs.existsSync(outputDir)) {
      if (options.skipExisting) {
        warn(`Skipping (already exists): ${path.relative(process.cwd(), outputDir)}`);
        continue;
      }
      error(
        `Output directory already exists: ${path.relative(process.cwd(), outputDir)}\n` +
          `Use --skip-existing or delete the directory.`,
      );
    }

    createExample(slug, outputDir);
  }

  log("\n" + "=".repeat(60), Color.Green);
  success("All selected examples generated.");
  log("=".repeat(60), Color.Green);
}

main();
