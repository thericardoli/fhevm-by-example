/**
 * create-fhevm-example - CLI tool to generate standalone FHEVM example repositories
 *
 * Usage: ts-node scripts/create-fhevm-example.ts <example-name> [output-dir]
 *
 * Example: ts-node scripts/create-fhevm-example.ts fhe-counter ./my-fhe-counter
 */

import * as fs from "fs";
import * as path from "path";

import { EXAMPLES_MAP } from "./fhevm-examples-map";

// Color codes for terminal output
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

interface ResolvedExample {
  name: string;
  description: string;
  exampleDir: {
    sourcePath: string;
    relativePath: string;
  };
  readme: {
    sourcePath: string;
  };
}

const DEFAULT_OUTPUT_DIR = (exampleName: string) => path.join(process.cwd(), "output", `fhevm-example-${exampleName}`);
const TEMPLATE_DIR_NAME = "fhevm-hardhat-template";
const OZ_CONFIDENTIAL_CONTRACTS_VERSION = "^0.3.0";

const SKIP_DIR_NAMES = new Set([".git", "node_modules", "artifacts", "cache", "coverage", "types", "dist"]);

function assertPathExists(filePath: string, label: string): void {
  if (!fs.existsSync(filePath)) {
    error(`${label} not found: ${filePath}`);
  }
}

function assertTemplateInitialized(rootDir: string, templateDir: string): void {
  assertPathExists(templateDir, "Template directory");

  const requiredFiles = ["package.json", "hardhat.config.ts"];
  const missing = requiredFiles.filter((f) => !fs.existsSync(path.join(templateDir, f)));
  if (missing.length === 0) return;

  const gitmodulesPath = path.join(rootDir, ".gitmodules");
  const looksLikeSubmodule =
    fs.existsSync(gitmodulesPath) && fs.readFileSync(gitmodulesPath, "utf-8").includes(`path = ${TEMPLATE_DIR_NAME}`);

  const missingList = missing.map((f) => `- ${path.join(TEMPLATE_DIR_NAME, f)}`).join("\n");
  const submoduleHint = looksLikeSubmodule
    ? `\n\nIt looks like "${TEMPLATE_DIR_NAME}" is a git submodule that hasn't been initialized.\nFix:\n  git submodule update --init --recursive`
    : "";

  error(
    `Template directory exists but is missing required files:\n${missingList}` +
      `\n\nFix: make sure the template repo content is present in "${TEMPLATE_DIR_NAME}".` +
      submoduleHint,
  );
}

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function copyDirFiltered(sourceDir: string, destinationDir: string): void {
  ensureDir(destinationDir);

  const items = fs.readdirSync(sourceDir);
  for (const item of items) {
    const sourcePath = path.join(sourceDir, item);
    const destPath = path.join(destinationDir, item);
    const stat = fs.statSync(sourcePath);

    if (stat.isDirectory()) {
      if (SKIP_DIR_NAMES.has(item)) continue;
      copyDirFiltered(sourcePath, destPath);
      continue;
    }

    fs.copyFileSync(sourcePath, destPath);
  }
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
}

function writeJson(filePath: string, value: unknown): void {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2) + "\n");
}

function removeDirIfExists(dirPath: string): void {
  if (!fs.existsSync(dirPath)) return;
  fs.rmSync(dirPath, { recursive: true, force: true });
}

function resolveExample(rootDir: string, exampleName: string): ResolvedExample {
  const config = EXAMPLES_MAP[exampleName];
  if (!config) {
    error(
      `Unknown example: ${exampleName}\n\nAvailable examples:\n${Object.keys(EXAMPLES_MAP)
        .map((k) => `  - ${k}`)
        .join("\n")}`,
    );
  }

  const exampleDirSourcePath = path.join(rootDir, config.exampleDir);
  assertPathExists(exampleDirSourcePath, "Example directory");

  let readmeSourcePath = config.readme
    ? path.join(rootDir, config.readme)
    : path.join(exampleDirSourcePath, "README.md");
  if (!fs.existsSync(readmeSourcePath)) {
    const fallback = path.join(rootDir, "README.md");
    if (fs.existsSync(fallback)) {
      warn(
        `README not found for example "${exampleName}" at ${path.relative(rootDir, readmeSourcePath)}; falling back to ${path.relative(
          rootDir,
          fallback,
        )}`,
      );
      readmeSourcePath = fallback;
    } else {
      error(
        `README source not found for example "${exampleName}".\n` +
          `Expected: ${path.relative(rootDir, readmeSourcePath)}\n` +
          `Also tried fallback: ${path.relative(rootDir, fallback)}\n` +
          `Fix: create a README or set "readme" in EXAMPLES_MAP for this example.`,
      );
    }
  }

  return {
    name: exampleName,
    description: config.description,
    exampleDir: { sourcePath: exampleDirSourcePath, relativePath: config.exampleDir },
    readme: { sourcePath: readmeSourcePath },
  };
}

function updatePackageJson(outputDir: string, exampleName: string, description: string): void {
  const packageJsonPath = path.join(outputDir, "package.json");
  const packageJson = readJson<Record<string, unknown>>(packageJsonPath);

  packageJson.name = `fhevm-example-${exampleName}`;
  packageJson.description = description;
  packageJson.homepage = `https://github.com/zama-ai/fhevm-examples/${exampleName}`;

  // If the example imports OpenZeppelin Confidential Contracts, ensure the dependency is present in the generated repo.
  const allFiles = listFilesRecursive(outputDir);
  const usesOZConfidentialContracts = allFiles
    .filter((p) => p.endsWith(".sol"))
    .some((p) => fs.readFileSync(p, "utf-8").includes("@openzeppelin/confidential-contracts"));

  if (usesOZConfidentialContracts) {
    const devDependencies = (packageJson.devDependencies ?? {}) as Record<string, string>;
    if (!devDependencies["@openzeppelin/confidential-contracts"]) {
      devDependencies["@openzeppelin/confidential-contracts"] = OZ_CONFIDENTIAL_CONTRACTS_VERSION;
    }
    packageJson.devDependencies = devDependencies;
  }

  writeJson(packageJsonPath, packageJson);
}

function updateHardhatConfigTaskImportForExample(outputDir: string, useIndex: boolean): void {
  const configPath = path.join(outputDir, "hardhat.config.ts");
  if (!fs.existsSync(configPath)) return;

  let content = fs.readFileSync(configPath, "utf-8");
  if (useIndex) {
    // Drop any template task imports (e.g. "./tasks/accounts", "./tasks/FHECounter") and rely on tasks/index.ts.
    content = content.replace(/^import\s+"\.\/tasks\/[^"]+";\s*\n/gm, "");

    if (!content.includes('import "./tasks/index";')) {
      const lines = content.split("\n");
      let lastImportLine = -1;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].startsWith("import ")) lastImportLine = i;
      }
      lines.splice(lastImportLine + 1, 0, 'import "./tasks/index";');
      content = lines.join("\n");
    }
  }

  fs.writeFileSync(configPath, content);
}

function listFilesRecursive(dirPath: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dirPath)) return out;

  for (const item of fs.readdirSync(dirPath)) {
    const abs = path.join(dirPath, item);
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      if (SKIP_DIR_NAMES.has(item)) continue;
      out.push(...listFilesRecursive(abs));
      continue;
    }
    out.push(abs);
  }

  return out;
}

function ensureTasksIndex(outputDir: string): boolean {
  const tasksDir = path.join(outputDir, "tasks");
  if (!fs.existsSync(tasksDir) || !fs.statSync(tasksDir).isDirectory()) return false;

  const allFiles = listFilesRecursive(tasksDir);
  const taskFiles = allFiles
    .filter((p) => p.endsWith(".ts"))
    .map((p) => path.relative(tasksDir, p))
    .filter((rel) => rel !== "index.ts");

  const imports = taskFiles
    .map((rel) => {
      const noExt = rel.replace(/\.ts$/, "");
      const posixRel = noExt.split(path.sep).join("/");
      return `import "./${posixRel}";`;
    })
    .sort();

  const indexPath = path.join(tasksDir, "index.ts");
  const content = imports.length === 0 ? "\n" : imports.join("\n") + "\n";
  fs.writeFileSync(indexPath, content);
  return true;
}

function overlayExampleIntoTemplate(outputDir: string, example: ResolvedExample): void {
  const items = fs.readdirSync(example.exampleDir.sourcePath, { withFileTypes: true });

  for (const item of items) {
    if (item.name === "README.md") continue;

    const sourcePath = path.join(example.exampleDir.sourcePath, item.name);
    const destPath = path.join(outputDir, item.name);

    if (item.isDirectory()) {
      removeDirIfExists(destPath);
      copyDirFiltered(sourcePath, destPath);
      continue;
    }

    if (item.isFile()) {
      fs.copyFileSync(sourcePath, destPath);
    }
  }
}

function writeReadme(outputDir: string, example: ResolvedExample): void {
  const readme = fs.readFileSync(example.readme.sourcePath, "utf-8");
  fs.writeFileSync(path.join(outputDir, "README.md"), readme.endsWith("\n") ? readme : readme + "\n");
}

export function createExample(exampleName: string, outputDir: string): void {
  const rootDir = path.resolve(__dirname, "..");
  const templateDir = path.join(rootDir, TEMPLATE_DIR_NAME);
  const resolved = resolveExample(rootDir, exampleName);

  info(`Creating FHEVM example: ${exampleName}`);
  info(`Output directory: ${outputDir}`);

  // Step 1: Copy template
  log("\n📋 Step 1: Copying template...", Color.Cyan);
  if (fs.existsSync(outputDir)) {
    error(`Output directory already exists: ${outputDir}`);
  }
  assertTemplateInitialized(rootDir, templateDir);
  copyDirFiltered(templateDir, outputDir);
  success("Template copied");

  // Step 2: Overlay example files
  log("\n📦 Step 2: Overlaying example into template...", Color.Cyan);
  overlayExampleIntoTemplate(outputDir, resolved);
  success(`Example overlaid from: ${resolved.exampleDir.relativePath}`);

  // Step 3: Update configuration files
  log("\n⚙️  Step 3: Updating configuration...", Color.Cyan);

  updatePackageJson(outputDir, exampleName, resolved.description);
  success("Configuration updated");

  // Step 4: Ensure tasks/index.ts exists (and update hardhat.config.ts to import it)
  log("\n🔧 Step 4: Ensuring tasks index...", Color.Cyan);
  const hasTasksIndex = ensureTasksIndex(outputDir);
  updateHardhatConfigTaskImportForExample(outputDir, hasTasksIndex);
  success("Tasks index ready");

  // Step 5: Generate README
  log("\n📝 Step 5: Generating README...", Color.Cyan);
  writeReadme(outputDir, resolved);
  success("README.md generated");

  success("Cleanup complete");

  // Final summary
  log("\n" + "=".repeat(60), Color.Green);
  success(`FHEVM example "${exampleName}" created successfully!`);
  log("=".repeat(60), Color.Green);

  log("\n📦 Next steps:", Color.Yellow);
  log(`  cd ${path.relative(process.cwd(), outputDir)}`);
  log("  npm install");
  log("  npm run compile");
  log("  npm run test");

  log("\n🎉 Happy coding with FHEVM!", Color.Cyan);
}

// Main execution
function main(): void {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    log("FHEVM Example Generator", Color.Cyan);
    log("\nUsage: npm run create-example <example-name> [output-dir]\n");
    log("Available examples:", Color.Yellow);
    Object.entries(EXAMPLES_MAP).forEach(([name, info]) => {
      log(`  ${name}`, Color.Green);
      log(`    ${info.description}`, Color.Reset);
    });
    log("\nExample:", Color.Yellow);
    log("  npm run create-example fhe-counter ./my-fhe-counter\n");
    process.exit(0);
  }

  const exampleName = args[0];
  const outputDir = args[1] || DEFAULT_OUTPUT_DIR(exampleName);

  createExample(exampleName, outputDir);
}

// Only run main() when this script is executed directly (not imported)
if (require.main === module) {
  main();
}
