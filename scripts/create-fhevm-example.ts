#!/usr/bin/env -S tsx

/**
 * create-fhevm-example - CLI tool to generate standalone FHEVM example repositories
 *
 * Usage: tsx scripts/create-fhevm-example.ts <example-name> [output-dir]
 *
 * Example: tsx scripts/create-fhevm-example.ts fhe-counter ./my-fhe-counter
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
  contractDir: {
    sourcePath: string;
    relativePath: string;
  };
  taskDir?: {
    sourcePath: string;
    relativePath: string;
  };
  deployDir?: {
    sourcePath: string;
    relativePath: string;
  };
  testDir: {
    sourcePath: string;
    relativePath: string;
  };
  readme: {
    sourcePath: string;
  };
}

const DEFAULT_OUTPUT_DIR = (exampleName: string) => path.join(process.cwd(), "output", `fhevm-example-${exampleName}`);
const TEMPLATE_DIR_NAME = "fhevm-hardhat-template";

const SKIP_DIR_NAMES = new Set(["node_modules", "artifacts", "cache", "coverage", "types", "dist"]);

function assertPathExists(filePath: string, label: string): void {
  if (!fs.existsSync(filePath)) {
    error(`${label} not found: ${filePath}`);
  }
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

function copyDirRecursive(sourceDir: string, destinationDir: string): void {
  ensureDir(destinationDir);
  const items = fs.readdirSync(sourceDir);
  for (const item of items) {
    const sourcePath = path.join(sourceDir, item);
    const destPath = path.join(destinationDir, item);
    const stat = fs.statSync(sourcePath);

    if (stat.isDirectory()) {
      copyDirRecursive(sourcePath, destPath);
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

function copySolidityDirRecursive(sourceDir: string, destinationDir: string): void {
  ensureDir(destinationDir);
  for (const item of fs.readdirSync(sourceDir)) {
    const sourcePath = path.join(sourceDir, item);
    const destPath = path.join(destinationDir, item);
    const stat = fs.statSync(sourcePath);

    if (stat.isDirectory()) {
      copySolidityDirRecursive(sourcePath, destPath);
      continue;
    }

    if (!item.endsWith(".sol")) continue;
    fs.copyFileSync(sourcePath, destPath);
  }
}

function copySolidityDirFlatten(sourceDir: string, destinationDir: string): string[] {
  ensureDir(destinationDir);
  const copied: string[] = [];

  for (const item of fs.readdirSync(sourceDir)) {
    const sourcePath = path.join(sourceDir, item);
    const stat = fs.statSync(sourcePath);

    if (stat.isDirectory()) {
      copied.push(...copySolidityDirFlatten(sourcePath, destinationDir));
      continue;
    }

    if (!item.endsWith(".sol")) continue;
    const destPath = path.join(destinationDir, item);
    fs.copyFileSync(sourcePath, destPath);
    copied.push(item);
  }

  return copied;
}

function removeAllFilesWithExtensionRecursive(dirPath: string, extension: string): void {
  if (!fs.existsSync(dirPath)) return;
  for (const item of fs.readdirSync(dirPath)) {
    const abs = path.join(dirPath, item);
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      removeAllFilesWithExtensionRecursive(abs, extension);
      continue;
    }
    if (item.endsWith(extension)) {
      fs.unlinkSync(abs);
    }
  }
}

function copyTestsFromDir(sourceDir: string, destinationDir: string): string[] {
  ensureDir(destinationDir);
  const copied: string[] = [];
  for (const item of fs.readdirSync(sourceDir)) {
    const sourcePath = path.join(sourceDir, item);
    const stat = fs.statSync(sourcePath);
    if (stat.isDirectory()) continue;
    if (!item.endsWith(".ts")) continue;
    fs.copyFileSync(sourcePath, path.join(destinationDir, item));
    copied.push(item);
  }
  return copied;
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

  const contractDirSourcePath = path.join(rootDir, config.contractDir);
  const testDirSourcePath = path.join(rootDir, config.testDir);
  assertPathExists(contractDirSourcePath, "Contract directory");
  assertPathExists(testDirSourcePath, "Test directory");

  const resolvedTaskDir = config.taskDir
    ? (() => {
        const taskDirSourcePath = path.join(rootDir, config.taskDir!);
        assertPathExists(taskDirSourcePath, "Tasks template directory");
        return { sourcePath: taskDirSourcePath, relativePath: config.taskDir! };
      })()
    : undefined;

  const resolvedDeployDir = config.deployDir
    ? (() => {
        const deployDirSourcePath = path.join(rootDir, config.deployDir!);
        assertPathExists(deployDirSourcePath, "Deploy template directory");
        return { sourcePath: deployDirSourcePath, relativePath: config.deployDir! };
      })()
    : undefined;

  let readmeSourcePath = config.readme
    ? path.join(rootDir, config.readme)
    : path.join(contractDirSourcePath, "README.md");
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
    contractDir: { sourcePath: contractDirSourcePath, relativePath: config.contractDir },
    taskDir: resolvedTaskDir,
    deployDir: resolvedDeployDir,
    testDir: { sourcePath: testDirSourcePath, relativePath: config.testDir },
    readme: { sourcePath: readmeSourcePath },
  };
}

function updatePackageJson(outputDir: string, exampleName: string, description: string): void {
  const packageJsonPath = path.join(outputDir, "package.json");
  const packageJson = readJson<Record<string, unknown>>(packageJsonPath);

  packageJson.name = `fhevm-example-${exampleName}`;
  packageJson.description = description;
  packageJson.homepage = `https://github.com/zama-ai/fhevm-examples/${exampleName}`;

  writeJson(packageJsonPath, packageJson);
}

function updateHardhatConfigTaskImportForExample(outputDir: string, useIndex: boolean): void {
  const configPath = path.join(outputDir, "hardhat.config.ts");
  if (!fs.existsSync(configPath)) return;

  let content = fs.readFileSync(configPath, "utf-8");
  // Template line is: import "./tasks/FHECounter";
  if (useIndex) {
    content = content.replace(/import\s+"\.\/tasks\/FHECounter";\s*\n/g, `import "./tasks/index";\n`);
  }

  fs.writeFileSync(configPath, content);
}

function removeAllFilesWithExtension(dirPath: string, extension: string): void {
  if (!fs.existsSync(dirPath)) return;
  for (const file of fs.readdirSync(dirPath)) {
    if (file.endsWith(extension)) {
      fs.unlinkSync(path.join(dirPath, file));
    }
  }
}

function removeIfExists(filePath: string): void {
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

function writeReadme(outputDir: string, example: ResolvedExample): void {
  const readme = fs.readFileSync(example.readme.sourcePath, "utf-8");
  fs.writeFileSync(path.join(outputDir, "README.md"), readme.endsWith("\n") ? readme : readme + "\n");
}

function installContracts(outputDir: string, example: ResolvedExample): void {
  const contractsDir = path.join(outputDir, "contracts");
  ensureDir(contractsDir);

  // Remove template contract to keep the repo focused on selected directories.
  removeIfExists(path.join(contractsDir, "FHECounter.sol"));

  // Flatten: copy all .sol under the configured directory into <output>/contracts (no subdirectories)
  copySolidityDirFlatten(example.contractDir.sourcePath, contractsDir);
}

function installTests(outputDir: string, example: ResolvedExample): void {
  const testsRootDir = path.join(outputDir, "test");
  ensureDir(testsRootDir);
  removeAllFilesWithExtensionRecursive(testsRootDir, ".ts");

  // Keep template layout: copy tests into <output>/test.
  const copied = copyTestsFromDir(example.testDir.sourcePath, testsRootDir);
  if (copied.length === 0) {
    warn(`No test files found in configured testDir: ${example.testDir.relativePath}`);
  }
}

function installExampleTasksTemplate(outputDir: string, taskTemplateDir: ResolvedExample["taskDir"]): void {
  const tasksDir = path.join(outputDir, "tasks");
  ensureDir(tasksDir);

  if (!taskTemplateDir) return;

  // Avoid accidentally running or importing the template FHECounter task.
  removeIfExists(path.join(tasksDir, "FHECounter.ts"));

  const copiedTaskBases: string[] = [];

  // Flatten: copy task files into <output>/tasks (no subdirectories).
  // Skip template index.ts because its relative imports assume nested directories.
  const items = fs.readdirSync(taskTemplateDir.sourcePath);
  for (const item of items) {
    const sourcePath = path.join(taskTemplateDir.sourcePath, item);
    const stat = fs.statSync(sourcePath);
    if (stat.isDirectory()) continue;
    if (!item.endsWith(".ts")) continue;
    if (item === "index.ts") continue;

    const destPath = path.join(tasksDir, item);
    fs.copyFileSync(sourcePath, destPath);
    copiedTaskBases.push(item.replace(/\.ts$/, ""));
  }

  // Generate a flat tasks/index.ts that imports the copied task files.
  const indexContent = copiedTaskBases.map((b) => `import "./${b}";`).join("\n") + "\n";
  fs.writeFileSync(path.join(tasksDir, "index.ts"), indexContent);

  success(`Installed tasks template: ${taskTemplateDir.relativePath} (flattened)`);
}

function removeAllFilesWithExtensionRecursiveSafe(dirPath: string, extension: string): void {
  if (!fs.existsSync(dirPath)) return;
  for (const item of fs.readdirSync(dirPath)) {
    const abs = path.join(dirPath, item);
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      removeAllFilesWithExtensionRecursiveSafe(abs, extension);
      continue;
    }
    if (item.endsWith(extension)) fs.unlinkSync(abs);
  }
}

function installExampleDeployTemplate(outputDir: string, deployTemplateDir: ResolvedExample["deployDir"]): void {
  const deployDir = path.join(outputDir, "deploy");
  ensureDir(deployDir);

  if (!deployTemplateDir) return;

  // Remove template deploy scripts to prevent accidental deployments of template contracts.
  // We remove all .ts scripts under deploy/ and then install deploy/<exampleName>/...
  removeAllFilesWithExtensionRecursiveSafe(deployDir, ".ts");

  // Flatten: copy deploy scripts into <output>/deploy (no subdirectories)
  const items = fs.readdirSync(deployTemplateDir.sourcePath);
  for (const item of items) {
    const sourcePath = path.join(deployTemplateDir.sourcePath, item);
    const stat = fs.statSync(sourcePath);
    if (stat.isDirectory()) continue;
    if (!item.endsWith(".ts")) continue;
    fs.copyFileSync(sourcePath, path.join(deployDir, item));
  }

  success(`Installed deploy template: ${deployTemplateDir.relativePath} (flattened)`);
}

function createExample(exampleName: string, outputDir: string): void {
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
  assertPathExists(templateDir, "Template directory");
  copyDirFiltered(templateDir, outputDir);
  success("Template copied");

  // Step 2: Copy contract
  log("\n📄 Step 2: Copying contract...", Color.Cyan);
  installContracts(outputDir, resolved);
  success(`Contracts copied from: ${resolved.contractDir.relativePath}`);

  // Step 3: Copy test
  log("\n🧪 Step 3: Copying test...", Color.Cyan);
  installTests(outputDir, resolved);
  success(`Tests copied from: ${resolved.testDir.relativePath}`);

  // Step 4: Update configuration files
  log("\n⚙️  Step 4: Updating configuration...", Color.Cyan);

  if (resolved.deployDir) {
    installExampleDeployTemplate(outputDir, resolved.deployDir);
  } else {
    info("No deployDir configured; keeping template deploy as-is");
  }

  updatePackageJson(outputDir, exampleName, resolved.description);
  success("Configuration updated");

  // Step 5: Generate README
  log("\n📝 Step 5: Generating README...", Color.Cyan);
  writeReadme(outputDir, resolved);
  success("README.md generated");

  // Step 6: Update tasks directory
  log("\n🔧 Step 6: Updating tasks...", Color.Cyan);

  if (resolved.taskDir) {
    installExampleTasksTemplate(outputDir, resolved.taskDir);
  } else {
    info("No taskDir configured; keeping template tasks as-is");
  }
  success("Tasks directory preserved");

  // Ensure hardhat.config.ts points to the right task entry.
  updateHardhatConfigTaskImportForExample(outputDir, Boolean(resolved.taskDir));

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
    log("\nUsage: tsx scripts/create-fhevm-example.ts <example-name> [output-dir]\n");
    log("Available examples:", Color.Yellow);
    Object.entries(EXAMPLES_MAP).forEach(([name, info]) => {
      log(`  ${name}`, Color.Green);
      log(`    ${info.description}`, Color.Reset);
    });
    log("\nExample:", Color.Yellow);
    log("  tsx scripts/create-fhevm-example.ts fhe-counter ./my-fhe-counter\n");
    process.exit(0);
  }

  const exampleName = args[0];
  const outputDir = args[1] || DEFAULT_OUTPUT_DIR(exampleName);

  createExample(exampleName, outputDir);
}

main();
