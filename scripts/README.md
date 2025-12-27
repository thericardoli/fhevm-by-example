# FHEVM Example Generator Scripts

This directory contains automation scripts for generating standalone FHEVM example repositories and documentation.

## Scripts Overview

### 1. `create-fhevm-example.ts` - Single Example Generator

Generates a complete, standalone FHEVM example repository from the base template.

**Usage:**

```bash
tsx scripts/create-fhevm-example.ts <example-name> [output-dir]
```

**Features:**

- Clones the `fhevm-hardhat-template/` base template
- Copies specified contract from `contracts/`
- Copies corresponding test from `test/`
- Updates deployment scripts with correct contract name
- Generates example-specific README.md
- Updates package.json with example metadata
- Creates a ready-to-use, standalone repository

**Available Examples:**

Run:

```bash
tsx scripts/create-fhevm-example.ts --help
```

The output is generated from `scripts/fhevm-examples-map.ts` (single source of truth).

**Example:**

```bash
# Generate fhe-counter example
tsx scripts/create-fhevm-example.ts fhe-counter ./output/fhe-counter-example

# Navigate to generated example
cd output/fhe-counter-example

# Install and test
npm install
npm run compile
npm run test
```

### 2. `create-fhevm-category.ts` - Category Project Generator

Generates a project containing all examples from a specific category.

**Usage:**

```bash
tsx scripts/create-fhevm-category.ts <category> [output-dir]
```

**Features:**

- Copies all contracts from a category
- Includes all corresponding tests
- Generates unified deployment script for all contracts
- Creates comprehensive README listing all examples
- Perfect for learning multiple related concepts at once

**Available Categories:**

Run:

```bash
tsx scripts/create-fhevm-category.ts --help
```

**Example:**

```bash
# Generate basic examples project
tsx scripts/create-fhevm-category.ts basic ./output/basic-examples

# Navigate and test
cd output/basic-examples
npm install
npm run compile
npm run test
```

### 3. Documentation (GitBook)

GitBook docs are maintained manually under `docs/`.

See `docs-maintainers/` for:

- structure and navigation rules (`docs/SUMMARY.md`)
- GitBook syntax guidance (`{% hint %}`, `{% tabs %}`, Mermaid, etc.)
- writing templates and publishing checklist

## Development Workflow

### Creating a New Example

1. **Write the example template** in `src/<example-slug>/`

   ```solidity
   // contracts/basic/MyExample.sol
   contract MyExample is SepoliaConfig {
     // Implementation with detailed comments
   }
   ```

2. **Write comprehensive tests** in `test/<category>/`

   ```typescript
   // test/basic/MyExample.ts
   describe("MyExample", function () {
     // Tests with explanatory comments
     // Include both success and failure cases
   });
   ```

3. **Add to script configurations**
   - Add your slug to `scripts/fhevm-examples-map.ts`
   - Optionally add it to a category in `scripts/create-fhevm-category.ts`

4. **Update documentation**
   - Add/update the corresponding GitBook page(s) under `docs/`
   - Add/update navigation in `docs/SUMMARY.md`

5. **Create standalone repo**
   ```bash
   tsx scripts/create-fhevm-example.ts my-example ./output/my-example
   ```

### Testing Generated Examples

Always test that generated examples work:

```bash
cd output/my-example
npm install
npm run compile
npm run test
npm run lint
```

## File Structure

```
scripts/
├── README.md                    # This file
├── create-fhevm-example.ts     # Repository generator (TypeScript)
├── create-fhevm-category.ts    # Category project generator (TypeScript)
```

**Note:** All scripts are written in TypeScript for better type safety and maintainability.

## Configuration

All scripts use TypeScript configuration objects that map example names to their source files:

**create-fhevm-example.ts:**

```typescript
interface ExampleConfig {
  contract: string;
  test: string;
  testFixture?: string;
  description: string;
}

const EXAMPLES_MAP: Record<string, ExampleConfig> = {
  "example-name": {
    contract: "path/to/contract.sol",
    test: "path/to/test.ts",
    testFixture: "path/to/fixture.ts", // Optional
    description: "Short description",
  },
  // ...
};
```

Documentation can be tutorial-quality while still being reproducible: keep narrative sections human-written, and keep
snippets/commands/pitfalls in generator-owned blocks.

## Contributing

When adding new examples:

1. Ensure contracts include detailed comments explaining FHE concepts
2. Tests should demonstrate both correct usage and common pitfalls
3. Use ✅/❌ markers to highlight good vs bad patterns
4. Update both script configurations
5. Test the generated standalone repository
6. Verify documentation renders correctly in GitBook

## Maintenance

When updating `@fhevm/solidity` or other dependencies:

1. Update the base template in `fhevm-hardhat-template/`
2. Regenerate all examples to ensure compatibility
3. Update documentation if APIs have changed
4. Test all generated examples compile and pass tests

Docs are updated by editing `docs/**` directly.

## Troubleshooting

**Contract name extraction fails:**

- Ensure contract declaration is on its own line
- Format: `contract ContractName is BaseContract {`

**Generated example doesn't compile:**

- Check that all dependencies are in base template
- Verify import paths are correct
- Ensure no template-specific files are referenced

**Docs not showing in GitBook sidebar:**

- Ensure the page is listed in `docs/SUMMARY.md`
- Ensure `.gitbook.yaml` points to `root: ./docs/`
