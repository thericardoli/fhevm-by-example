# Access Control

Demonstrates FHEVM permission management using `FHE.allow`, `FHE.allowThis`, and `FHE.allowTransient` to control who can
operate on encrypted values.

## Why This Matters

In FHEVM, encrypted values (ciphertext handles) require explicit permission management. Without the right ACL setup,
contracts cannot compute on encrypted data and users cannot decrypt results. This example shows safe patterns for
single-contract and cross-contract FHE operations.

## Contracts

| Contract                    | Description                                        |
| --------------------------- | -------------------------------------------------- |
| `CapabilityVault.sol`       | Vault storing one encrypted secret per user        |
| `CapabilityOperator.sol`    | Trusted operator for cross-contract FHE operations |
| `BadCapabilityOperator.sol` | Demonstrates incorrect operator patterns           |

## Quick Start

### Compile & Test

```bash
npm install
npm run compile
npm test
```

### Deploy & Interact

**Local (localhost):**

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy and interact
npx hardhat --network localhost deploy --tags AccessControl
npx hardhat --network localhost access-control:set-secret --value 2025
npx hardhat --network localhost access-control:get-secret
npx hardhat --network localhost access-control:compute-plus-one
npx hardhat --network localhost access-control:get-last-result
```

**Sepolia Testnet:**

```bash
# Set your credentials first
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy and interact
npx hardhat --network sepolia deploy --tags AccessControl
npx hardhat --network sepolia access-control:set-secret --value 2025
npx hardhat --network sepolia access-control:get-secret
npx hardhat --network sepolia access-control:compute-plus-one
npx hardhat --network sepolia access-control:get-last-result
```

## Available Tasks

| Task                              | Description                                                                 |
| --------------------------------- | --------------------------------------------------------------------------- |
| `access-control:address`          | Prints deployed vault and operator addresses                                |
| `access-control:register-operator`| Whitelist or de-whitelist an operator (`--allowed true|false`)              |
| `access-control:set-secret`       | Encrypt a uint32 and store it (`--value` required)                          |
| `access-control:get-secret`       | User-decrypt and display your stored secret                                 |
| `access-control:compute-plus-one` | Compute secret + 1 via the trusted operator and decrypt result              |
| `access-control:get-last-result`  | User-decrypt and display your last computed result                          |

## Documentation

For detailed explanations, code walkthroughs, and concept deep-dives, see:

📖 **[Full Documentation](<!-- TODO: Add docs link -->)**
