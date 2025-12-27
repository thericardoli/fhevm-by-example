# Encrypt Multiple Values

> Import multiple encrypted values with a single input proof — demonstrates batching and positional handle ordering.

## What you'll learn

- How to batch multiple values (`bool`, `uint32`, `address`) into one `encrypt()` call
- Why a single proof can cover multiple ciphertext handles
- Why handle order is **positional**: the `add*()` order must match the contract parameter order
- How to grant permissions for each stored handle so the caller can decrypt them all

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
npx hardhat --network localhost task:initialize --a true --b 123456 --c 0x0000000000000000000000000000000000000001
npx hardhat --network localhost task:decrypt
```

### Sepolia

```bash
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:initialize --a true --b 123456 --c 0x0000000000000000000000000000000000000001
npx hardhat --network sepolia task:decrypt
```

## Available tasks

| Task              | Parameters                              | Description                                  |
| ----------------- | --------------------------------------- | -------------------------------------------- |
| `task:address`    | —                                       | Print deployed contract address              |
| `task:initialize` | `--a <bool> --b <uint32> --c <address>` | Encrypt three values and store them on-chain |
| `task:decrypt`    | —                                       | User-decrypt and display all stored values   |

## Key concepts

- **One proof, many handles**: a single `encrypt()` call returns `handles[]` + one `inputProof` covering all values
- **Positional ordering**: the `add*()` call order defines handle order — this must match the contract function
  signature
- **Shared binding**: the proof binds the entire bundle to `(contractAddress, senderAddress)`
- **Per-handle permissions**: each stored handle needs its own `FHE.allowThis()` + `FHE.allow(handle, user)` calls

## Common pitfalls

- **Mismatched order**: Swapping `add*()` order or contract arguments leads to incorrect decryption results (handles map
  to the wrong types)
- **Wrong sender/contract**: Even with multiple handles, the shared `inputProof` is bound to `(contract, sender)` —
  mismatches revert
- **Missing permissions**: Each handle must be granted permissions individually; forgetting one means that value cannot
  be decrypted

## Files

- `contracts/EncryptMultipleValues.sol` — Main contract that imports and stores three encrypted values
- `test/EncryptMultipleValues.ts` — Test suite demonstrating batch encryption success and sender mismatch failure
- `deploy/deploy.ts` — Deployment script
- `tasks/EncryptMultipleValues.ts` — CLI tasks for contract interaction

## References

- [Full Documentation](https://docs.zama.ai/protocol)
- [Input Proofs Explained](https://docs.zama.ai/protocol)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
