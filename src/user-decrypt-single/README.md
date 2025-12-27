# User Decrypt (Single Value)

> Decrypt an encrypted value off-chain for a specific authorized user, demonstrating the essential `allowThis` + `allow`
> permission pattern.

## What you'll learn

- How user decryption differs from public decryption (off-chain vs on-chain reveal)
- Why both `FHE.allowThis(handle)` and `FHE.allow(handle, user)` are required
- What happens when `allowThis` is missing (the contract loses access)
- How to perform user decryption via Hardhat tasks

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

# Initialize with correct permission pattern (allowThis + allow)
npx hardhat --network localhost task:initialize --value 41

# Read the ciphertext handle (not the plaintext!)
npx hardhat --network localhost task:encrypted

# User-decrypt and reveal the clear value
npx hardhat --network localhost task:decrypt

# Demonstrate the anti-pattern: initialize without allowThis
npx hardhat --network localhost task:initialize-wrong --value 41

# This decrypt will fail because allowThis was missing
npx hardhat --network localhost task:decrypt
```

### Sepolia

```bash
# Same tasks, different network
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:initialize --value 41
npx hardhat --network sepolia task:encrypted
npx hardhat --network sepolia task:decrypt
```

## Available tasks

| Task                    | Parameters         | Description                                             |
| ----------------------- | ------------------ | ------------------------------------------------------- |
| `task:address`          | -                  | Print deployed contract address                         |
| `task:initialize`       | `--value <uint32>` | Initialize with correct pattern (`allowThis` + `allow`) |
| `task:initialize-wrong` | `--value <uint32>` | Initialize with wrong pattern (missing `allowThis`)     |
| `task:encrypted`        | -                  | Print the ciphertext handle (not plaintext)             |
| `task:decrypt`          | -                  | User-decrypt and display the clear value                |

## Key concepts

- **User decryption is permissioned**: only users granted `FHE.allow(handle, user)` can decrypt off-chain
- **Contract needs persistent access**: `FHE.allowThis(handle)` grants the contract permission on the new handle
- **Ciphertext handles are not plaintext**: `encryptedUint32()` returns a bytes32 handle, not the clear value
- **New handles need new permissions**: every FHE operation produces a NEW handle requiring fresh permissions

## Common pitfalls

- **Missing `allowThis`**: The `initializeUint32Wrong` function demonstrates this error. Without `allowThis`, the
  contract loses permission on the new handle after the transaction ends, and future decryption attempts will fail.

- **Wrong expectation about privacy**: User decryption reveals the plaintext to that specific user off-chain. It is not
  "on-chain secrecy" - the user learns the value.

- **Confusing handle with value**: The `encryptedUint32()` getter returns a ciphertext handle (bytes32), not the clear
  value. Decryption happens off-chain.

## Files

- `contracts/UserDecryptSingleValue.sol` - Main contract with encrypted state and permission patterns
- `test/UserDecryptSingleValue.ts` - Hardhat test using local FHEVM mock
- `deploy/deploy.ts` - Deployment script (hardhat-deploy)
- `tasks/UserDecryptSingleValue.ts` - CLI tasks for contract interaction

## References

- [Full Documentation](https://docs.zama.ai/fhevm)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
