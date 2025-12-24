# Encrypt

Demonstrates how to encrypt values from user input and store them on-chain using `FHE.fromExternal` with input proofs.

## Why This Matters

Encryption is the entry point for all confidential data in FHEVM. Users must encrypt their sensitive values off-chain
and submit them with cryptographic proofs. This example shows the correct pattern for receiving and storing encrypted
inputs while setting up proper FHE permissions for future operations.

## Contracts

| Contract                    | Description                                                     |
| --------------------------- | --------------------------------------------------------------- |
| `EncryptSingleValue.sol`    | Store a single encrypted `euint32` from user input              |
| `EncryptMultipleValues.sol` | Store multiple encrypted types (`ebool`, `euint32`, `eaddress`) |

## Quick Start

### Compile & Test

```bash
npm install
npm run compile
npm test
```

### Deploy & Interact

**Local (Anvil):**

```bash
npx hardhat --network anvil deploy
npx hardhat --network anvil task:initialize --value 42
npx hardhat --network anvil task:decrypt
```

**Sepolia Testnet:**

```bash
# Set your credentials first
npx hardhat vars set MNEMONIC
npx hardhat vars set SEPOLIA_RPC_URL

# Deploy and interact
npx hardhat --network sepolia deploy
npx hardhat --network sepolia task:initialize --value 42
npx hardhat --network sepolia task:decrypt
```

## Available Tasks

| Task              | Description                                            |
| ----------------- | ------------------------------------------------------ |
| `task:address`    | Display deployed EncryptSingleValue address            |
| `task:initialize` | Encrypt a uint32 value and store it (--value required) |
| `task:decrypt`    | User-decrypt and display the stored value              |

## Documentation

For detailed explanations, code walkthroughs, and concept deep-dives, see:

📖 **[Full Documentation](<!-- TODO: Add docs link -->)**
