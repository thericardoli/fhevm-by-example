# FHE Addition

> Demonstrates that **every FHE operation produces a new ciphertext handle** — the fundamental pattern behind permission
> management in FHEVM.

## What you'll learn

- How `FHE.add` operates in the ciphertext domain and returns a **new handle** (not an in-place update)
- Why the **contract** (not the caller) performs FHE operations — callers don't need permission on inputs
- Why every result handle requires `allowThis` + `allow(msg.sender)` for successful user decryption
- The difference between ephemeral (transient) and persistent permissions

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
npm run verify:sepolia -- <CONTRACT_ADDRESS>
```

> **Note**: Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from
> [Sepolia Faucet](https://sepoliafaucet.com/).

## Interact with the contract

> This repository ships Hardhat tasks under `tasks/`. Use them to interact with deployed contracts.

### Localhost

```bash
# Check deployed address
npx hardhat --network localhost task:address

# Set operand A (encrypted)
npx hardhat --network localhost task:set-a --value 80

# Set operand B (encrypted)
npx hardhat --network localhost task:set-b --value 123

# Compute A + B (homomorphic addition)
npx hardhat --network localhost task:compute

# Decrypt and display result
npx hardhat --network localhost task:decrypt
```

Expected output: `Clear result: 203` (80 + 123 = 203)

### Sepolia

```bash
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:set-a --value 80
npx hardhat --network sepolia task:set-b --value 123
npx hardhat --network sepolia task:compute
npx hardhat --network sepolia task:decrypt
```

## Available tasks

| Task           | Parameters        | Description                                |
| -------------- | ----------------- | ------------------------------------------ |
| `task:address` | —                 | Print deployed contract address            |
| `task:set-a`   | `--value <uint8>` | Encrypt and set operand A                  |
| `task:set-b`   | `--value <uint8>` | Encrypt and set operand B                  |
| `task:compute` | —                 | Execute `FHE.add(_a, _b)` and store result |
| `task:decrypt` | —                 | User-decrypt and display the result        |

## Key concepts

- **New handle on every operation**: `FHE.add(_a, _b)` returns a fresh ciphertext handle. The original handles `_a` and
  `_b` remain unchanged.

- **Contract executes FHE ops**: The contract has permission on `_a` and `_b` (via `allowThis`), so it can perform
  `FHE.add`. The caller (`msg.sender`) doesn't need permission on inputs.

- **Permission flow**: After `FHE.add`, the result has only ephemeral permission. Call `allowThis` to persist contract
  permission; call `allow(user)` to enable user decryption.

- **Handles are not plaintexts**: The `result()` view returns a handle (bytes32), not the actual value. Decryption
  happens off-chain via user decryption.

## Common pitfalls

- **Missing `allowThis` in setters**: If `setA`/`setB` don't call `FHE.allowThis`, the contract loses permission on
  inputs after the function exits. Subsequent `computeAPlusB` will fail with a permission error.

- **Missing `allow(msg.sender)` on result**: If `computeAPlusB` only calls `allowThis` but not `allow(msg.sender)`, the
  caller cannot decrypt the result via user decryption.

- **Wrong sender in input proof**: If Alice creates the encrypted input but Bob sends the transaction,
  `FHE.fromExternal` will revert. The proof must be created by the transaction sender.

- **Testing on Sepolia**: The test suite uses the FHEVM mock for local encryption. Use Hardhat tasks (not tests) for
  Sepolia interaction.

## Files

| File                   | Description                                                      |
| ---------------------- | ---------------------------------------------------------------- |
| `contracts/FHEAdd.sol` | Main contract with `setA`, `setB`, `computeAPlusB`, and `result` |
| `test/FHEAdd.ts`       | Hardhat test demonstrating the full permission flow              |
| `deploy/deploy.ts`     | Deployment script (hardhat-deploy)                               |
| `tasks/FHEAdd.ts`      | CLI tasks for contract interaction                               |

## References

- [Full Documentation](https://docs.zama.ai/fhevm-by-example/learn/basics/fhe-add)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
