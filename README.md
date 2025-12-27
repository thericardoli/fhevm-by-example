# FHEVM Examples Generator

A comprehensive system for creating standalone FHEVM (Fully Homomorphic Encryption Virtual Machine) example repositories
with GitBook documentation.

## Project Overview

This project provides tools and examples for building privacy-preserving smart contracts using FHEVM by Zama. It
includes:

- **Base Template**: A complete Hardhat setup for FHEVM development
- **Example Contracts**: Categorized collection of FHEVM examples
- **Automation Tools**: Scripts to generate standalone repositories
- **Documentation**: GitBook-formatted guides under `docs/` (maintained manually)

## Quick Start

### Generate a Standalone Example

```bash
# Using npm scripts (recommended)
npm run create-example fhe-counter ./test-output/my-fhe-counter

# Or directly
tsx scripts/create-fhevm-example.ts fhe-counter ../test-output/my-fhe-counter

# Navigate and run
cd my-fhe-counter
npm install
npm run compile
npm run test
```

### Generate a Category Project (Multiple Examples)

```bash
# Using npm scripts (recommended)
npm run create-category basic ./test-output/my-basic-examples

# Or directly
tsx scripts/create-fhevm-category.ts basic ./test-output/my-basic-examples

# Available categories: basic, access, openzeppelin, advanced
npm run help:category  # See all categories
```

### Documentation

GitBook docs live under `docs/` and are maintained manually. See `docs-maintainers/00-index.md` for conventions and
templates.

## Project Structure

```
fhevm-examples-generator/
├── scripts/                     # TypeScript CLI tools (repo generator)
├── src/<example>/               # Example templates (copied into generated repos)
│   ├── contracts/               # Solidity sources
│   ├── test/                    # Hardhat tests
│   ├── deploy/                  # Deploy scripts
│   ├── tasks/                   # Hardhat tasks
│   └── README.md                # Example README (copied to generated repo root)
├── fhevm-hardhat-template/      # Base Hardhat template used by generators
├── output/                      # Generated example repos (build artifacts)
├── docs/                        # GitBook docs (manual + generated)
├── docs-maintainers/            # How to write/maintain GitBook docs
└── README.md
```

## Available Examples

### Basic Examples

- **fhe-counter** - Simple encrypted counter demonstrating FHE basics
- **encrypt-single-value** - FHE encryption mechanism and common pitfalls
- **encrypt-multiple-values** - Handling multiple encrypted values
- **user-decrypt-single-value** - User decryption with permission requirements
- **user-decrypt-multiple-values** - Decrypting multiple values
- **fhe-add** - FHE addition operations
- **fhe-if-then-else** - Conditional operations on encrypted values

### Advanced Examples

- **blind-auction** - Sealed-bid auction with confidential bids
- **confidential-dutch-auction** - Dutch auction with encrypted prices

### OpenZeppelin Integration

- **erc7984-basic** - Confidential token standard implementation
- **erc7984-wrapper** - ERC7984 ↔ ERC20 wrapper
- **swap-erc7984-to-erc20** - Swap confidential to public token
- **swap-erc7984-to-erc7984** - Swap confidential to confidential token

## Core Concepts

### FHEVM Encryption Model

FHEVM uses encryption binding where values are bound to `[contract, user]` pairs:

1. **Encryption Binding**: Values encrypted locally, bound to specific contract/user
2. **Input Proofs**: Coprocessor-signed proof bundles attest correct binding
3. **Permission System**: Both contract and user need FHE permissions

### Critical Patterns

**✅ DO: Grant Both Permissions**

```solidity
FHE.allowThis(encryptedValue);        // Contract permission
FHE.allow(encryptedValue, msg.sender); // User permission
```

**❌ DON'T: Forget allowThis**

```solidity
FHE.allow(encryptedValue, msg.sender); // Missing allowThis - will fail!
```

**✅ DO: Match Encryption Signer**

```typescript
const enc = await fhevm.createEncryptedInput(contractAddr, alice.address).add32(123).encrypt();
await contract.connect(alice).operate(enc.handles[0], enc.inputProof);
```

**❌ DON'T: Mismatch Signer**

```typescript
const enc = await fhevm.createEncryptedInput(contractAddr, alice.address).add32(123).encrypt();
await contract.connect(bob).operate(enc.handles[0], enc.inputProof); // Fails!
```

## Development Workflow

### Creating a New Example

1. **Write Contract** in `contracts/<category>/YourExample.sol`
   - Include detailed comments explaining FHE concepts
   - Show both correct usage and common pitfalls

2. **Write Tests** in `test/<category>/YourExample.ts`
   - Include success and failure cases
   - Use ✅/❌ markers for clarity
   - Add explanatory comments

3. **Update Script Configurations**
   - Add to `EXAMPLES_MAP` in `scripts/create-fhevm-example.ts`

4. **Update Documentation (GitBook)**
   - Add/update the corresponding page(s) under `docs/`
   - Update `docs/SUMMARY.md` if you add a new page

5. **Test Standalone Repository**
   ```bash
   npm run create-example your-example ./test-output
   cd test-output
   npm install && npm run compile && npm run test
   ```

### Testing in the Base Template

```bash
cd fhevm-hardhat-template/

# Copy your contract and test
cp ../contracts/basic/YourExample.sol contracts/
cp ../test/basic/YourExample.ts test/

# Test
npm run compile
npm run test
npm run lint
```

## Automation Tools

### create-fhevm-example.ts

Generates complete standalone repositories for **single examples**:

- Clones base template
- Copies contract and test files
- Updates configuration
- Generates README
- Creates deployment scripts

[See `scripts/README.md` for details](scripts/README.md)

### create-fhevm-category.ts

Generates projects with **multiple examples from a category**:

- Copies all contracts from a category (basic, auctions, etc.)
- Includes all corresponding tests
- Generates unified deployment script
- Creates comprehensive README
- Perfect for learning multiple related concepts

**Categories:**

- **basic** (9 contracts) - Encryption, decryption, FHE operations
- **auctions** (2 contracts) - Blind auction, Dutch auction
- **openzeppelin** (4 contracts) - ERC7984, token wrappers, swaps
- **games** (2 contracts) - FHEWordle

[See `scripts/README.md` for details](scripts/README.md)

## Key Dependencies

- `@fhevm/solidity` (v0.9.1) - Core FHEVM Solidity library
- `@fhevm/hardhat-plugin` (v0.3.0-1) - FHEVM testing integration
- `@zama-fhe/relayer-sdk` - Decryption relayer SDK
- `hardhat-deploy` - Deployment management
- `encrypted-types` - TypeScript encrypted type support

## Resources

- **FHEVM Docs**: https://docs.zama.ai/fhevm
- **Protocol Examples**: https://docs.zama.org/protocol/examples
- **Base Template**: https://github.com/zama-ai/fhevm-hardhat-template
- **Live dApps**: https://github.com/zama-ai/dapps
- **OpenZeppelin Confidential**: https://github.com/OpenZeppelin/openzeppelin-confidential-contracts

## Maintenance

### Updating Dependencies

When `@fhevm/solidity` releases a new version:

1. **Update Base Template**

   ```bash
   cd fhevm-hardhat-template/
   npm install @fhevm/solidity@latest
   npm run compile
   npm run test
   ```

2. **Test All Examples**
   - Regenerate a few key examples
   - Ensure they compile and pass tests
   - Update if breaking changes exist

3. **Update Documentation**
   - Update GitBook pages under `docs/` if APIs changed
   - Update `docs/SUMMARY.md` if TOC changed

### Bulk Operations

```bash
# Test multiple examples
for example in fhe-counter encrypt-single-value user-decrypt-single-value; do
  npm run create-example $example ./test-output/$example
  cd ./test-output/$example && npm install && npm test && cd ../..
done
```

## Contributing

Contributions are welcome! When adding examples:

1. Follow existing patterns and structure
2. Include comprehensive comments in code
3. Demonstrate both correct and incorrect usage
4. Update both automation scripts
5. Test generated standalone repository
6. Verify documentation renders correctly

## License

BSD-3-Clause-Clear License - See LICENSE file

---

**Built with ❤️ using [FHEVM](https://github.com/zama-ai/fhevm) by Zama**
