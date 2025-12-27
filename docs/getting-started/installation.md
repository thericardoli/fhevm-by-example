# Installation

This guide covers two installation methods:

1. **Generate a standalone example** (recommended for learning)
2. **Use the base template** (for starting a new project)

## Option 1: Generate a Standalone Example

The easiest way to get started is to generate a complete example repository:

```bash
# Clone the examples generator
git clone https://github.com/YOUR_USERNAME/fhevm-examples-generator.git
cd fhevm-examples-generator

# Install generator dependencies
npm install

# Generate the FHE Counter example
npm run create-example fhe-counter ./my-fhe-counter

# Navigate to the generated project
cd my-fhe-counter

# Install project dependencies
npm install

# Compile contracts
npm run compile

# Run tests
npm test
```

{% hint style="success" %}
**What you get:**

A complete, working FHEVM project with:

- Example contract in `contracts/`
- Tests in `test/`
- Deployment scripts in `deploy/`
- Hardhat tasks in `tasks/`
- Pre-configured `hardhat.config.ts`
{% endhint %}

## Option 2: Use the Base Template

For starting a fresh project:

```bash
# Clone the official template
git clone https://github.com/zama-ai/fhevm-hardhat-template.git my-project
cd my-project

# Install dependencies
npm install

# Compile the example contract
npm run compile

# Run tests
npm test
```

## Project Structure

After installation, your project will have this structure:

```
my-project/
├── contracts/           # Solidity smart contracts
│   └── FHECounter.sol   # Example contract
├── deploy/              # Deployment scripts (hardhat-deploy)
│   └── deploy.ts
├── tasks/               # Hardhat tasks for CLI interaction
│   └── FHECounter.ts
├── test/                # Test files
│   └── FHECounter.ts
├── hardhat.config.ts    # Hardhat configuration
├── package.json
└── tsconfig.json
```

## Configure Environment Variables

Set up your credentials for deployment:

```bash
# Set your wallet mnemonic (required for deployment)
npx hardhat vars set MNEMONIC
# Enter your 12/24 word mnemonic when prompted

# Set Infura API key (required for Sepolia)
npx hardhat vars set INFURA_API_KEY
# Enter your Infura project ID when prompted
```

{% hint style="warning" %}
**Security Note**

Never commit your mnemonic or API keys to version control. The `hardhat vars` system stores these securely on your local
machine.
{% endhint %}

## Verify Installation

Run these commands to verify everything is working:

```bash
# Compile contracts
npm run compile

# Run tests (uses local FHEVM mock)
npm test

# Check available Hardhat tasks
npx hardhat --help
```

Expected test output:

```
  FHECounter
    ✓ encrypted count should be uninitialized after deployment
    ✓ increment the counter by 1
    ✓ decrement the counter by 1

  3 passing
```

## Available npm Scripts

| Script             | Description                         |
| ------------------ | ----------------------------------- |
| `npm run compile`  | Compile all Solidity contracts      |
| `npm test`         | Run all tests with local FHEVM mock |
| `npm run coverage` | Generate test coverage report       |
| `npm run lint`     | Run ESLint and Solhint              |
| `npm run clean`    | Remove build artifacts              |

## Troubleshooting

<details>
<summary>Error: Cannot find module '@fhevm/solidity'</summary>

Run `npm install` to ensure all dependencies are installed.

</details>

<details>
<summary>Error: Node.js version mismatch</summary>

Ensure you're using Node.js v20 or higher:

```bash
node --version
nvm use 20  # if using nvm
```

</details>

<details>
<summary>Compilation fails with Solidity version error</summary>

Check that your `hardhat.config.ts` specifies Solidity 0.8.24 or compatible version.

</details>

---

**Next:** [Your First Contract](your-first-contract.md)
