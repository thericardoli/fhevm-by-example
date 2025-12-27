# FHEVM Example Generator Scripts

This directory contains TypeScript CLI tools for generating standalone FHEVM example repositories.

## Scripts

| Script                         | Description                                       |
| ------------------------------ | ------------------------------------------------- |
| `create-fhevm-example.ts`      | Generate a single standalone example repository   |
| `create-fhevm-category.ts`     | Generate a project with multiple related examples |
| `create-fhevm-all-examples.ts` | Generate all examples at once                     |
| `fhevm-examples-map.ts`        | Single source of truth for all example configs    |

## Usage

### Generate a Single Example

```bash
npm run create-example <example-name> [output-dir]

# Examples
npm run create-example fhe-counter
npm run create-example fhe-counter ./output/my-counter
```

### Generate a Category Project

```bash
npm run create-category <category-name> [output-dir]

# Examples
npm run create-category basic
npm run create-category openzeppelin ./output/oz-examples
```

### Generate All Examples

```bash
npm run create-all [output-dir]

# Examples
npm run create-all              # Default: ./output
npm run create-all ./my-output
```

### List Available Examples/Categories

```bash
npm run help:create    # List all examples
npm run help:category  # List all categories
```

## Available Examples (20 total)

### FHE Basics

- `fhe-counter` — Encrypted counter with input proofs
- `fhe-add` — Encrypted addition and permission patterns
- `fhe-select` — Conditional logic using FHE.select

### Encryption

- `encrypt-single-value` — Single value encryption with proof binding
- `encrypt-multiple-values` — Multiple values with bundled handles

### User Decryption

- `user-decrypt-single` — User decryption with allowThis + allow
- `user-decrypt-multiple` — Batch user decryption patterns

### Public Decryption

- `public-decrypt-single` — Public decrypt with on-chain verification
- `public-decrypt-multiple` — Multi-handle public decrypt

### Access Control

- `access-control` — Ciphertext handles as capabilities
- `input-proofs` — Input proof binding to (contract, sender)

### Anti-Patterns

- `anti-patterns` — Common mistakes and how to avoid them

### OpenZeppelin Confidential Contracts

- `erc7984-basic` — Basic ERC7984 confidential token
- `erc7984-wrapper` — ERC20 to ERC7984 wrapper
- `swap-erc7984-to-erc20` — Swap ERC7984 to ERC20
- `swap-erc7984-to-erc7984` — Atomic ERC7984 swap
- `confidential-vesting` — Confidential token vesting

### Advanced Applications

- `blind-auction` — Confidential blind auction
- `confidential-dutch-auction` — Confidential Dutch auction
- `confidential-voting` — Encrypted voting with public tally

## Available Categories

| Category       | Examples                                                       |
| -------------- | -------------------------------------------------------------- |
| `basic`        | fhe-counter, fhe-add, fhe-select                               |
| `encrypt`      | encrypt-\*, user-decrypt-\*, public-decrypt-\*                 |
| `access`       | access-control                                                 |
| `openzeppelin` | erc7984-\*, swap-\*, confidential-vesting                      |
| `advanced`     | blind-auction, confidential-dutch-auction, confidential-voting |

## Configuration

### fhevm-examples-map.ts

Single source of truth for all examples:

```typescript
export interface ExampleConfig {
  exampleDir: string; // Source directory under src/
  description: string; // Short description
  readme?: string; // Optional custom README path
}

export const EXAMPLES_MAP: Record<string, ExampleConfig> = {
  "fhe-counter": {
    exampleDir: "src/fhe-counter",
    description: "FHE Hello World: encrypted counter with input proofs",
  },
  // ...
};
```

### Adding a New Example

1. Create the example directory:

   ```bash
   mkdir -p src/my-example/{contracts,test}
   ```

2. Add contracts to `src/my-example/contracts/`

3. Add tests to `src/my-example/test/`

4. Create `src/my-example/README.md`

5. Register in `fhevm-examples-map.ts`:

   ```typescript
   "my-example": {
     exampleDir: "src/my-example",
     description: "What this example demonstrates",
   },
   ```

6. Generate and test:

   ```bash
   npm run create-example my-example
   cd output/fhevm-example-my-example
   npm install && npm run compile && npm test
   ```

### Adding to a Category

Edit `create-fhevm-category.ts`:

```typescript
const CATEGORIES: Record<string, CategoryConfig> = {
  basic: {
    name: "Basic FHEVM Examples",
    description: "Core concepts",
    examples: ["fhe-counter", "fhe-add", "fhe-select", "my-example"],
  },
};
```

## What Gets Generated

When generating an example:

1. Copies `fhevm-hardhat-template/` as the base
2. Overlays `src/<example>/` contents (contracts/, test/, tasks/, deploy/)
3. Updates `package.json` with example name and description
4. Auto-generates `tasks/index.ts`
5. Copies example's `README.md` to repo root
6. Adds `@openzeppelin/confidential-contracts` if needed

## Testing Generated Output

```bash
cd output/fhevm-example-<name>
npm install
npm run compile
npm test
npm run lint
```
