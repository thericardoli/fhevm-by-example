# Encrypt Single Value

> Import a single encrypted `uint32` on-chain via `FHE.fromExternal` + input proof — the minimal encryption example.

## What you'll learn

- How `createEncryptedInput(contract, user)` produces `handles[]` + `inputProof`
- Why the proof binds ciphertext to `(contractAddress, senderAddress)` and prevents forwarding attacks
- Why the encryption signer must match `msg.sender` on-chain
- How to grant permissions (`allowThis` + `allow`) so the caller can decrypt the stored value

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
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia
npm run deploy:sepolia

# (Optional) Verify deployed contract on Etherscan
npm run verify:sepolia -- <CONTRACT_ADDRESS>
```

## Interact with the contract

> This repository ships Hardhat tasks under `tasks/`. Use them to interact with deployed contracts.

### Localhost

```bash
npx hardhat --network localhost task:address
npx hardhat --network localhost task:initialize --value 42
npx hardhat --network localhost task:decrypt
```

### Sepolia

```bash
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:initialize --value 42
npx hardhat --network sepolia task:decrypt
```

## Available tasks

| Task              | Parameters         | Description                               |
| ----------------- | ------------------ | ----------------------------------------- |
| `task:address`    | —                  | Print deployed contract address           |
| `task:initialize` | `--value <uint32>` | Encrypt a uint32 and store it on-chain    |
| `task:decrypt`    | —                  | User-decrypt and display the stored value |

## Key concepts

- **Ciphertext handles**: `euint32` stores a 32-byte handle, not the plaintext value
- **Input proof binding**: `createEncryptedInput(contract, user)` binds ciphertext to `(contractAddress, userAddress)`
- **fromExternal**: `FHE.fromExternal(handle, proof)` imports a proof-bound ciphertext and verifies the binding
- **Permissions**: user decryption requires both `FHE.allowThis()` (contract permission) and `FHE.allow(handle, user)`
  (user permission)

## Common pitfalls

- **Wrong sender**: If Alice encrypts the input but Bob sends the transaction, `FHE.fromExternal` reverts because
  `msg.sender` doesn't match the proof binding
- **Wrong contract**: If the input was encrypted for Contract A but sent to Contract B, `FHE.fromExternal` reverts
- **Missing permissions**: Storing the handle without calling `FHE.allow(handle, msg.sender)` means the caller cannot
  decrypt via `task:decrypt`

## Files

- `contracts/EncryptSingleValue.sol` — Main contract that imports and stores one encrypted uint32
- `test/EncryptSingleValue.ts` — Test suite demonstrating both success and failure cases
- `deploy/deploy.ts` — Deployment script
- `tasks/EncryptSingleValue.ts` — CLI tasks for contract interaction

## References

- [Full Documentation](https://docs.zama.ai/protocol)
- [Input Proofs Explained](https://docs.zama.ai/protocol)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
