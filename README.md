# FHEVM by Example

A comprehensive tooling system for generating **standalone, Hardhat-based FHEVM example repositories**. Each generated
example demonstrates one clear concept of privacy-preserving smart contracts using Fully Homomorphic Encryption (FHE).

**[Read the Full Documentation](https://ricardos-organization-4.gitbook.io/fhevm-by-example)**

> **What is FHEVM?** FHEVM (Fully Homomorphic Encryption Virtual Machine) is a protocol by [Zama](https://zama.ai) that
> enables confidential smart contracts on Ethereum — store encrypted data on-chain, perform computations on encrypted
> data without decrypting it, and control who can decrypt results.

## Features

- **Single-command generation** — Generate a complete, runnable example repo with one command
- **20+ working examples** — From basic counters to confidential auctions and voting
- **Category-based generation** — Bundle related examples into one project
- **Auto-dependency detection** — Automatically adds OpenZeppelin Confidential Contracts when needed
- **Clean Hardhat setup** — Each generated repo includes compile, test, lint, and deploy scripts
- **[GitBook documentation](https://ricardos-organization-4.gitbook.io/fhevm-by-example)- **Comprehensive docs**
  - Docs sources live in `docs/` and are maintained manually (see `docs/README.md` for structure and writing rules)

## Requirements

- Node.js `>=20`
- npm
- Git

## Quick Start

### Generate a Single Example

```bash
# Clone this repository
git clone https://github.com/thericardoli/fhevm-by-example
cd fhevm-by-example

# Install generator dependencies
npm install

# Generate a standalone example repo
npm run create-example fhe-counter

# Navigate to the generated repo and run it
cd ./output/my-fhe-counter
npm install
npm run compile
npm test
```

### Generate a Category Project (Multiple Examples)

```bash
npm install

# Generate a project with multiple related examples
npm run create-category basic ./output/my-basic-examples

cd ./output/my-basic-examples
npm install
npm run compile
npm test
```

## Available Examples

### FHE Basics

| Example       | Description                                                 |
| ------------- | ----------------------------------------------------------- |
| `fhe-counter` | FHE "Hello World": encrypted counter with input proofs      |
| `fhe-add`     | FHE arithmetic: encrypted addition and permission patterns  |
| `fhe-select`  | FHE conditional logic: select/max patterns using FHE.select |

### Encryption

| Example                   | Description                                            |
| ------------------------- | ------------------------------------------------------ |
| `encrypt-single-value`    | Encrypt a single value with fromExternal proof binding |
| `encrypt-multiple-values` | Encrypt multiple values with bundled handles           |

### User Decryption

| Example                 | Description                                          |
| ----------------------- | ---------------------------------------------------- |
| `user-decrypt-single`   | User decryption (single): allowThis + allow patterns |
| `user-decrypt-multiple` | User decryption (multiple): batch patterns           |

### Public Decryption

| Example                   | Description                                   |
| ------------------------- | --------------------------------------------- |
| `public-decrypt-single`   | Public decrypt with on-chain verification     |
| `public-decrypt-multiple` | Multi-handle public decrypt with ABI encoding |

### Access Control & Input Proofs

| Example          | Description                                                 |
| ---------------- | ----------------------------------------------------------- |
| `access-control` | Ciphertext handles as capabilities + trusted operator calls |
| `input-proofs`   | Input proof binding to (contract, sender) pairs             |

### Anti-Patterns

| Example         | Description                                              |
| --------------- | -------------------------------------------------------- |
| `anti-patterns` | Common mistakes: views with ciphertexts, ACL errors, etc |

### OpenZeppelin Confidential Contracts

| Example                   | Description                                     |
| ------------------------- | ----------------------------------------------- |
| `erc7984-basic`           | Basic ERC7984 confidential fungible token       |
| `erc7984-wrapper`         | ERC20 to ERC7984 wrapper with public decryption |
| `swap-erc7984-to-erc20`   | Swap confidential ERC7984 to public ERC20       |
| `swap-erc7984-to-erc7984` | Atomic 1:1 swap between two ERC7984 tokens      |
| `confidential-vesting`    | Linear vesting of confidential tokens           |

### Advanced Applications

| Example                      | Description                                     |
| ---------------------------- | ----------------------------------------------- |
| `blind-auction`              | Sealed encrypted bids with public winner reveal |
| `confidential-dutch-auction` | Time-based price curve with encrypted fills     |
| `confidential-voting`        | Encrypted voting with verifiable public tally   |

## Available Categories

Categories bundle related examples into a single project:

| Category       | Name                                | Included Examples                                                                       |
| -------------- | ----------------------------------- | --------------------------------------------------------------------------------------- |
| `basic`        | Basic FHEVM Examples                | `fhe-counter`, `fhe-add`, `fhe-select`                                                  |
| `encrypt`      | Encryption & Decryption             | `encrypt-single-value`, `encrypt-multiple-values`, `user-decrypt-*`, `public-decrypt-*` |
| `access`       | Access Control                      | `access-control`                                                                        |
| `openzeppelin` | OpenZeppelin Confidential Contracts | `erc7984-*`, `swap-*`, `confidential-vesting`                                           |
| `advanced`     | Advanced Examples                   | `blind-auction`, `confidential-dutch-auction`, `confidential-voting`                    |

```bash
# List all available categories
npm run help:category

# Generate a category project
npm run create-category advanced
```

## Project Structure

```
.
├── scripts/                    # TypeScript CLI tools for generation
│   ├── create-fhevm-example.ts # Generate single example repos
│   ├── create-fhevm-category.ts# Generate category (multi-example) repos
│   └── fhevm-examples-map.ts   # Source of truth for all examples
├── src/                        # Example source templates
│   └── <example-name>/
│       ├── contracts/          # Solidity contracts
│       ├── test/               # Hardhat tests
│       ├── tasks/              # Hardhat tasks (optional)
│       ├── deploy/             # Deploy scripts (optional)
│       └── README.md           # Example documentation
├── fhevm-hardhat-template/     # Base Hardhat template
├── docs/                       # GitBook documentation
├── output/                     # Generated repos (build artifacts)
└── package.json
```

## Developer Guide

### Adding a New Example

1. **Create the example directory structure:**

   ```bash
   mkdir -p src/my-new-example/{contracts,test}
   ```

2. **Add Solidity contracts** to `src/my-new-example/contracts/`

3. **Add tests** to `src/my-new-example/test/`

4. **Create a README** at `src/my-new-example/README.md`

5. **Register the example** in `scripts/fhevm-examples-map.ts`:

   ```typescript
   "my-new-example": {
     exampleDir: "src/my-new-example",
     description: "Brief description of what this example demonstrates",
   },
   ```

6. **Generate and validate:**

   ```bash
   npm run create-example my-new-example
   cd ./output/my-new-example
   npm install
   npm run compile
   npm test
   npm run lint
   ```

### Iterating on an Example

The recommended workflow:

1. Generate a standalone repo into `output/`
2. Run `npm install && npm run compile` to generate TypeChain types
3. Develop and test inside the generated repo
4. **Copy changes back** to `src/<example>/` when done

```bash
# After finishing development in the generated repo:
cp -r output/my-example/test/* src/my-example/test/
cp -r output/my-example/contracts/* src/my-example/contracts/
```

### Updating Dependencies

To update the base template dependencies (affects all generated repos):

1. Update `fhevm-hardhat-template/package.json`
2. Test by generating an example and running its tests
3. Update `OZ_CONFIDENTIAL_CONTRACTS_VERSION` in the scripts if needed

### Adding an Example to a Category

Edit `scripts/create-fhevm-category.ts` and add the example slug to the appropriate category:

```typescript
const CATEGORIES: Record<string, CategoryConfig> = {
  basic: {
    name: "Basic FHEVM Examples",
    description: "Core concepts: encrypted state and operations.",
    examples: ["fhe-counter", "fhe-add", "fhe-select", "my-new-example"], // Add here
  },
  // ...
};
```

## CLI Reference

```bash
# Show help and list all available examples
npm run help:create

# Show help and list all available categories
npm run help:category

# Generate a single example
npm run create-example <example-name> [output-dir]

# Generate a category project
npm run create-category <category-name> [output-dir]

# Lint source templates
npm run lint

# Format code
npm run prettier:write
```

## What Gets Generated

When you run `create-example` or `create-category`, the generator:

1. Copies the `fhevm-hardhat-template/` as the base
2. Overlays example files (`contracts/`, `test/`, `tasks/`, `deploy/`)
3. Updates `package.json` with the example name and description
4. Auto-generates `tasks/index.ts` to import all task files
5. Copies the example's `README.md` to the repo root
6. Adds `@openzeppelin/confidential-contracts` dependency if contracts import it

## Resources

- **[FHEVM by Example Documentation](https://ricardos-organization-4.gitbook.io/fhevm-by-example)** — Full documentation
  for this project
- [Zama FHEVM Documentation](https://docs.zama.ai/protocol)
- [FHEVM Hardhat Template](https://github.com/zama-ai/fhevm-hardhat-template)
- [OpenZeppelin Confidential Contracts](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts)
- [Zama Discord](https://discord.gg/zama)

## License

This project is licensed under `BSD-3-Clause-Clear`. See
[fhevm-hardhat-template/LICENSE](fhevm-hardhat-template/LICENSE) for details.
