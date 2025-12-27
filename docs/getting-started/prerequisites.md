# Prerequisites

Before you begin developing with FHEVM, ensure you have the following tools installed.

## Required Software

### Node.js (v20 or higher)

FHEVM tooling requires Node.js version 20 or higher.

```bash
# Check your Node.js version
node --version
# Should output v20.x.x or higher
```

{% tabs %} {% tab title="macOS" %}

```bash
# Using Homebrew
brew install node@20

# Or using nvm (recommended)
nvm install 20
nvm use 20
```

{% endtab %}

{% tab title="Ubuntu/Debian" %}

```bash
# Using NodeSource
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Or using nvm (recommended)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 20
nvm use 20
```

{% endtab %}

{% tab title="Windows" %} Download and install from [nodejs.org](https://nodejs.org/) or use:

```powershell
# Using winget
winget install OpenJS.NodeJS.LTS

# Or using nvm-windows
nvm install 20
nvm use 20
```

{% endtab %} {% endtabs %}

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
v20.x.x
✓ Node.js installed
10.x.x
✓ npm installed
git version 2.x.x
✓ Git installed
```

---

**Next:** [Installation](installation.md)
