# Decrypt

Demonstrates the two decryption mechanisms in FHEVM: **user decryption** (private, requires permission) and **public
decryption** (permissionless, anyone can verify).

## Why This Matters

Decryption is how encrypted data becomes usable. FHEVM offers two patterns:

- **User Decryption**: Only authorized users can decrypt their own data (e.g., viewing your private balance)
- **Public Decryption**: Results are revealed to everyone with cryptographic proof (e.g., game outcomes, auction
  winners)

Choosing the right pattern is critical for your application's privacy model.

## Contracts

| Contract                          | Description                                                               |
| --------------------------------- | ------------------------------------------------------------------------- |
| `UserDecryptSingleValue.sol`      | User decryption for a single `euint32` with permission demo               |
| `UserDecryptMultipleValues.sol`   | User decryption for multiple types (`ebool`, `euint32`, `euint64`)        |
| `PublicDecryptSingleValue.sol`    | Public decryption via `FHE.makePubliclyDecryptable` (Heads or Tails game) |
| `PublicDecryptMultipleValues.sol` | Public decryption for multiple values (Highest Die Roll game)             |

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

# User decryption example
npx hardhat --network anvil task:initialize --value 41
npx hardhat --network anvil task:decrypt
```

**Sepolia Testnet:**

```bash
# Set your credentials first
npx hardhat vars set MNEMONIC
npx hardhat vars set SEPOLIA_RPC_URL

# Deploy and interact
npx hardhat --network sepolia deploy
npx hardhat --network sepolia task:initialize --value 41
npx hardhat --network sepolia task:decrypt
```

## Available Tasks

| Task                    | Description                                                |
| ----------------------- | ---------------------------------------------------------- |
| `task:address`          | Display deployed UserDecryptSingleValue address            |
| `task:addresses`        | Display all deployed decrypt example addresses             |
| `task:initialize`       | Initialize with correct permissions (--value required)     |
| `task:initialize-wrong` | Initialize with missing `allowThis` (demonstrates failure) |
| `task:encrypted`        | Display the encrypted handle without decrypting            |
| `task:decrypt`          | User-decrypt and display the value                         |

## Documentation

For detailed explanations, code walkthroughs, and concept deep-dives, see:

📖 **[Full Documentation](<!-- TODO: Add docs link -->)**
