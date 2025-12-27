/**
 * create-fhevm-category - CLI tool to generate FHEVM projects with multiple examples from a category.
 *
 * Design:
 * - EXAMPLES_MAP is the single source of truth for available examples.
 * - Categories are just named lists of example slugs.
 * - Category projects copy/merge only "safe-to-merge" directories (contracts/, test/, interface/).
 *   Tasks are intentionally excluded to avoid task-name collisions across examples.
 *
 * Usage: tsx scripts/create-fhevm-category.ts <category> [output-dir]
 *
 * Example: tsx scripts/create-fhevm-category.ts basic ./output/fhevm-basic-examples
 */

import * as fs from "fs";
import * as path from "path";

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

const TEMPLATE_DIR_NAME = "fhevm-hardhat-template";
const OZ_CONFIDENTIAL_CONTRACTS_VERSION = "^0.3.0";

const DEFAULT_OUTPUT_DIR = (category: string) => path.join(process.cwd(), "output", `fhevm-category-${category}`);

const SKIP_DIR_NAMES = new Set([".git", "node_modules", "artifacts", "cache", "coverage", "types", "dist"]);

type CategoryConfig = {
  name: string;
  description: string;
  examples: string[];
};

const CATEGORIES: Record<string, CategoryConfig> = {
  basic: {
    name: "Basic FHEVM Examples",
    description: "Core concepts: encrypted state and operations.",
    examples: ["fhe-counter", "fhe-add", "fhe-select"],
  },
  encrypt: {
    name: "Encryption & Decryption",
    description: "Patterns for encrypting inputs and decrypting results (user decrypt and public decrypt).",
    examples: [
      "encrypt-single-value",
      "encrypt-multiple-values",
      "user-decrypt-single",
      "user-decrypt-multiple",
      "public-decrypt-single",
      "public-decrypt-multiple",
    ],
  },
  access: {
    name: "Access Control",
    description: "Capability-style access control patterns for ciphertext handles.",
    examples: ["access-control"],
  },
  openzeppelin: {
    name: "OpenZeppelin Confidential Contracts",
    description: "ERC7984 and confidential token integrations.",
    examples: [
      "erc7984-basic",
      "erc7984-wrapper",
      "swap-erc7984-to-erc20",
      "swap-erc7984-to-erc7984",
      "confidential-vesting",
    ],
  },
  advanced: {
    name: "Advanced Examples",
    description: "Larger end-to-end applications showcasing multiple patterns.",
    examples: ["blind-auction", "confidential-dutch-auction", "confidential-voting"],
  },
};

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

  for (const item of fs.readdirSync(sourceDir)) {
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

function removeDirIfExists(dirPath: string): void {
  if (!fs.existsSync(dirPath)) return;
  fs.rmSync(dirPath, { recursive: true, force: true });
}

function copyDirMergeFiltered(sourceDir: string, destinationDir: string): void {
  ensureDir(destinationDir);

  for (const item of fs.readdirSync(sourceDir)) {
    const sourcePath = path.join(sourceDir, item);
    const destPath = path.join(destinationDir, item);
    const stat = fs.statSync(sourcePath);

    if (stat.isDirectory()) {
      if (SKIP_DIR_NAMES.has(item)) continue;
      copyDirMergeFiltered(sourcePath, destPath);
      continue;
    }

    if (fs.existsSync(destPath)) {
      error(`File conflict while merging category example content: ${path.relative(process.cwd(), destPath)}`);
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

function updatePackageJson(outputDir: string, category: string, description: string): void {
  const packageJsonPath = path.join(outputDir, "package.json");
  const packageJson = readJson<Record<string, unknown>>(packageJsonPath);

  packageJson.name = `fhevm-category-${category}`;
  packageJson.description = description;
  packageJson.homepage = `https://github.com/zama-ai/fhevm-examples/categories/${category}`;

  // If any included contracts import OpenZeppelin Confidential Contracts, ensure the dependency is present.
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

function updateHardhatConfigTaskImport(outputDir: string, useIndex: boolean): void {
  const configPath = path.join(outputDir, "hardhat.config.ts");
  if (!fs.existsSync(configPath)) return;

  let content = fs.readFileSync(configPath, "utf-8");
  if (!useIndex) return;

  // Drop any template task imports and rely on tasks/index.ts.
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

  fs.writeFileSync(configPath, content);
}

function renderCategoryReadme(category: string, config: CategoryConfig): string {
  const rows = config.examples.map((slug) => {
    const example = EXAMPLES_MAP[slug];
    const desc = example ? example.description : "<missing from EXAMPLES_MAP>";
    return `- \`${slug}\` — ${desc}`;
  });

  return `# FHEVM Category: ${config.name}

${config.description}

## Included examples

${rows.join("\n")}

## Quick start

\`\`\`bash
npm install
npm run compile
npm run test
\`\`\`

## Generate this project (from the generator repo)

\`\`\`bash
npm install
npm run create-category ${category}
\`\`\`
`;
}

function overlayExampleIntoCategory(outputDir: string, exampleDirSourcePath: string): void {
  const items = fs.readdirSync(exampleDirSourcePath, { withFileTypes: true });

  for (const item of items) {
    if (item.name === "README.md") continue;

    // Avoid task collisions across examples.
    if (item.name === "tasks") continue;

    // Deploy scripts in a multi-example repo should be category-owned.
    if (item.name === "deploy") continue;

    const sourcePath = path.join(exampleDirSourcePath, item.name);
    const destPath = path.join(outputDir, item.name);

    if (item.isDirectory()) {
      if (!["contracts", "test", "interface"].includes(item.name)) {
        warn(`Skipping directory for category merge: ${item.name} (only contracts/test/interface are merged)`);
        continue;
      }
      copyDirMergeFiltered(sourcePath, destPath);
      continue;
    }

    if (item.isFile()) {
      if (fs.existsSync(destPath)) {
        error(`File conflict while merging category example content: ${path.relative(process.cwd(), destPath)}`);
      }
      fs.copyFileSync(sourcePath, destPath);
    }
  }
}

function generateCategoryDeployScript(outputDir: string): void {
  // Generate a single deploy script that deploys all contracts found under contracts/.
  // We keep this simple: hardhat-deploy will deploy any contract whose artifact exists; contract names are inferred
  // by filenames and compilation output. For safety, we deploy by contract name extracted from Solidity sources.
  const contractsDir = path.join(outputDir, "contracts");
  if (!fs.existsSync(contractsDir)) return;

  const solFiles = listFilesRecursive(contractsDir).filter((p) => p.endsWith(".sol"));
  const contractNames = solFiles
    .map((p) => fs.readFileSync(p, "utf-8"))
    .flatMap((content) => Array.from(content.matchAll(/^\s*contract\s+(\w+)\s*(?:is\s+|\{)/gm)).map((m) => m[1]))
    .filter((name, idx, arr) => arr.indexOf(name) === idx)
    .sort();

  const deployDir = path.join(outputDir, "deploy");
  ensureDir(deployDir);

  const lines: string[] = [];
  lines.push('import type { DeployFunction } from "hardhat-deploy/types";');
  lines.push('import type { HardhatRuntimeEnvironment } from "hardhat/types";');
  lines.push("");
  lines.push("const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {");
  lines.push("  const { deployer } = await hre.getNamedAccounts();");
  lines.push("  const { deploy } = hre.deployments;");
  lines.push("");

  for (const name of contractNames) {
    lines.push(`  const deployed${name} = await deploy("${name}", { from: deployer, log: true });`);
    lines.push(`  console.log("${name} contract:", deployed${name}.address);`);
    lines.push("");
  }

  lines.push("};");
  lines.push("");
  lines.push("export default func;");
  lines.push('func.id = "deploy_all";');
  lines.push('func.tags = ["all"];');
  lines.push("");

  fs.writeFileSync(path.join(deployDir, "deploy.ts"), lines.join("\n"));
}

function createCategoryProject(category: string, outputDir: string): void {
  const rootDir = path.resolve(__dirname, "..");
  const templateDir = path.join(rootDir, TEMPLATE_DIR_NAME);

  const categoryConfig = CATEGORIES[category];
  if (!categoryConfig) {
    error(
      `Unknown category: ${category}\n\nAvailable categories:\n${Object.keys(CATEGORIES)
        .map((k) => `  - ${k}: ${CATEGORIES[k].name}`)
        .join("\n")}`,
    );
  }

  info(`Creating FHEVM category project: ${categoryConfig.name}`);
  info(`Output directory: ${outputDir}`);

  if (fs.existsSync(outputDir)) {
    error(`Output directory already exists: ${outputDir}`);
  }

  // Step 1: Copy template
  log("\n📋 Step 1: Copying template...", Color.Cyan);
  assertPathExists(templateDir, "Template directory");
  copyDirFiltered(templateDir, outputDir);
  success("Template copied");

  // Clear template example content before merging category examples.
  removeDirIfExists(path.join(outputDir, "contracts"));
  removeDirIfExists(path.join(outputDir, "test"));
  removeDirIfExists(path.join(outputDir, "deploy"));

  // Step 2: Merge examples
  log("\n📦 Step 2: Merging examples into template...", Color.Cyan);
  for (const slug of categoryConfig.examples) {
    const cfg = EXAMPLES_MAP[slug];
    if (!cfg) {
      error(`Category "${category}" references unknown example slug: ${slug}`);
    }
    const exampleDir = path.join(rootDir, cfg.exampleDir);
    assertPathExists(exampleDir, `Example directory for "${slug}"`);
    overlayExampleIntoCategory(outputDir, exampleDir);
    success(`Merged: ${slug}`);
  }

  // Step 3: Category-owned deploy script
  log("\n🚀 Step 3: Generating category deploy script...", Color.Cyan);
  generateCategoryDeployScript(outputDir);
  success("Deploy script ready");

  // Step 4: Update package.json
  log("\n⚙️  Step 4: Updating configuration...", Color.Cyan);
  updatePackageJson(outputDir, category, categoryConfig.description);
  success("Configuration updated");

  // Step 5: Tasks index (template tasks only)
  log("\n🔧 Step 5: Ensuring tasks index...", Color.Cyan);
  const hasTasksIndex = ensureTasksIndex(outputDir);
  updateHardhatConfigTaskImport(outputDir, hasTasksIndex);
  success("Tasks index ready");

  // Step 6: README
  log("\n📝 Step 6: Writing README...", Color.Cyan);
  fs.writeFileSync(path.join(outputDir, "README.md"), renderCategoryReadme(category, categoryConfig));
  success("README.md generated");

  log("\n" + "=".repeat(60), Color.Green);
  success(`FHEVM category "${category}" created successfully!`);
  log("=".repeat(60), Color.Green);
  log("\n📦 Next steps:", Color.Yellow);
  log(`  cd ${path.relative(process.cwd(), outputDir)}`);
  log("  npm install");
  log("  npm run compile");
  log("  npm run test");
}

function main(): void {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    log("FHEVM Category Generator", Color.Cyan);
    log("\nUsage: tsx scripts/create-fhevm-category.ts <category> [output-dir]\n");
    log("Available categories:", Color.Yellow);
    Object.entries(CATEGORIES).forEach(([id, cfg]) => {
      log(`  ${id}`, Color.Green);
      log(`    ${cfg.name} — ${cfg.description}`, Color.Reset);
    });
    log("\nExample:", Color.Yellow);
    log("  tsx scripts/create-fhevm-category.ts basic ./output/fhevm-basic-examples\n");
    process.exit(0);
  }

  const category = args[0];
  const outputDir = args[1] || DEFAULT_OUTPUT_DIR(category);
  createCategoryProject(category, outputDir);
}

main();
