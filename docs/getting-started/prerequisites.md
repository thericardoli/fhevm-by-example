# Prerequisites

Before you begin developing with FHEVM, ensure you have the following tools installed.

## Required Software

### Node.js (LTS v20, v22, or v24)

Hardhat (and this repo's tooling) requires a supported Node.js **LTS** release. Use one of:

- Node.js **v20** (LTS)
- Node.js **v22** (LTS)
- Node.js **v24** (LTS)

```bash
# Check your Node.js version
node --version
# Should output v20.x.x, v22.x.x, or v24.x.x
```

### npm (comes with Node.js)

```bash
# Check npm version
npm --version
```

### Git

```bash
# Check git version
git --version
```

## Recommended Tools

### Code Editor

We recommend [Visual Studio Code](https://code.visualstudio.com/) with the following extensions:

- **Solidity** (Juan Blanco) - Solidity language support
- **Hardhat Solidity** - Hardhat integration
- **ESLint** - JavaScript/TypeScript linting

### Hardware Wallet (for testnet/mainnet)

For deploying to Sepolia or mainnet, you'll need:

- A wallet with testnet ETH (Sepolia)
- Your wallet's mnemonic phrase (keep it secure!)

## Sepolia Testnet ETH

If you want to run the examples on **Sepolia** (instead of Localhost), you'll need some Sepolia ETH.

Common faucets:

- https://sepoliafaucet.com/
- https://www.alchemy.com/faucets/ethereum-sepolia
- https://www.infura.io/faucet/sepolia

## API Keys (for Testnet Deployment)

To deploy to Sepolia testnet, you'll need:

### Infura API Key

1. Create an account at [infura.io](https://infura.io)
2. Create a new project
3. Copy your Project ID (this is your API key)

### Etherscan API Key (Optional)

For contract verification:

1. Create an account at [etherscan.io](https://etherscan.io)
2. Go to API Keys section
3. Create a new API key

## Verify Your Setup

Run this script to verify all prerequisites:

```bash
# Check Node.js
node --version && echo "✓ Node.js installed"

# Check npm
npm --version && echo "✓ npm installed"

# Check git
git --version && echo "✓ Git installed"
```

Expected output:

```
v20.x.x (or v22.x.x / v24.x.x)
✓ Node.js installed
10.x.x
✓ npm installed
git version 2.x.x
✓ Git installed
```

---

**Next:** [Learn by Example](../learn/README.md)
