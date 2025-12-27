# User Decrypt (Multiple Values)

> Decrypt multiple encrypted values of different types (bool, uint32, uint64) off-chain, demonstrating that permissions
> must be granted per-handle.

## What you'll learn

- How to grant permissions for multiple ciphertext handles
- How to decrypt multiple encrypted values with different types from one contract
- Why partial permission failures occur when one handle lacks permissions
- How to debug permission issues by inspecting handles first

## Prerequisites

- Node.js >= 20
- npm

## Quick start

```bash
npm install
npm run compile
npm test
```

## Deploy

### Local (localhost)

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy contracts
npm run deploy:localhost
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC        # Your wallet mnemonic
npx hardhat vars set INFURA_API_KEY  # Infura API key for RPC access

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia
npm run deploy:sepolia

# (Optional) Verify deployed contract on Etherscan
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

> This repository ships Hardhat tasks under `tasks/`. Use them to interact with deployed contracts.

### Localhost

```bash
# Check deployed address
npx hardhat --network localhost task:address

# Initialize all three encrypted values (bool, uint32, uint64)
npx hardhat --network localhost task:initialize --a true --b 123456 --c 78901234567

# Read ciphertext handles (not plaintexts!)
npx hardhat --network localhost task:encrypted

# User-decrypt and reveal all clear values
npx hardhat --network localhost task:decrypt
```

Expected output after initialization:

```
Clear bool  : true
Clear uint32: 123457      (input + 1)
Clear uint64: 78901234568 (input + 1)
```

### Sepolia

```bash
# Same tasks, different network
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:initialize --a true --b 123456 --c 78901234567
npx hardhat --network sepolia task:encrypted
npx hardhat --network sepolia task:decrypt
```

## Available tasks

| Task              | Parameters                                 | Description                               |
| ----------------- | ------------------------------------------ | ----------------------------------------- |
| `task:address`    | -                                          | Print deployed contract address           |
| `task:initialize` | `--a <bool>` `--b <uint32>` `--c <uint64>` | Initialize all three encrypted values     |
| `task:encrypted`  | -                                          | Print all ciphertext handles              |
| `task:decrypt`    | -                                          | User-decrypt and display all clear values |

## Key concepts

- **Per-handle permissions**: each ciphertext handle needs its own `allowThis` + `allow(user)` calls
- **Multiple encrypted types**: this example uses `ebool`, `euint32`, and `euint64` to show type diversity
- **Independent decryption**: each handle is decrypted separately; one failure doesn't affect others
- **Debugging workflow**: print handles first (`task:encrypted`), then decrypt each one

## Common pitfalls

- **Granting permissions for only some handles**: You must grant permissions for ALL handles you want to decrypt.
  Forgetting one handle means that specific value cannot be decrypted.

- **Assuming encrypted values are readable on-chain**: Getter functions return ciphertext handles (bytes32), not
  plaintext values. The actual decryption happens off-chain.

- **Confusing types**: `ebool`, `euint32`, and `euint64` are all distinct types. Make sure to use the correct decryption
  function for each type.

## Files

- `contracts/UserDecryptMultipleValues.sol` - Contract storing three encrypted values of different types
- `test/UserDecryptMultipleValues.ts` - Hardhat test using local FHEVM mock
- `deploy/deploy.ts` - Deployment script (hardhat-deploy)
- `tasks/UserDecryptMultipleValues.ts` - CLI tasks for contract interaction

## References

- [Full Documentation](https://docs.zama.ai/fhevm)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
