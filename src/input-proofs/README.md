# Input Proofs

> Demonstrate why input proofs are mandatory when importing external ciphertexts and what attacks they prevent.

## What you'll learn

- What an input proof is and how it binds encrypted values to `(contractAddress, senderAddress)`
- Why input proofs prevent forwarding and replay attacks
- How to import multiple ciphertexts with a single proof using `FHE.fromExternal`
- Typical failure modes: wrong sender, wrong contract, missing handles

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
npx hardhat --network localhost task:verify-addition --a 10 --b 32
npx hardhat --network localhost task:decrypt-last-sum
```

### Sepolia

```bash
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:verify-addition --a 10 --b 32
npx hardhat --network sepolia task:decrypt-last-sum
```

## Available tasks

| Task                    | Parameters                  | Description                                        |
| ----------------------- | --------------------------- | -------------------------------------------------- |
| `task:address`          | —                           | Print deployed `ProofVerifier` address             |
| `task:verify-addition`  | `--a <uint32> --b <uint32>` | Encrypt two values and call `verifyAddition(a, b)` |
| `task:decrypt-last-sum` | —                           | User-decrypt the last encrypted sum for the caller |

## Key concepts

- **Input proof binding**: `createEncryptedInput(contract, user)` produces a proof bound to
  `(contractAddress, userAddress)`
- **Batching ciphertexts**: you can encrypt multiple values with one proof; the contract must consume them in the same
  order
- **Forwarding prevention**: without input proofs, a contract could accept ciphertexts from a different sender
- **Replay prevention**: proofs are contract-specific; reusing a proof on another contract reverts

## Common pitfalls

- **Wrong sender**: If Alice creates the encrypted input but Bob sends the transaction, `FHE.fromExternal` reverts
  because `msg.sender` doesn't match the proof binding
- **Wrong contract**: If the proof was created for Contract A but submitted to Contract B, `FHE.fromExternal` reverts
- **Missing handles**: If the proof does not cover all ciphertext handles passed to the contract, the call reverts
- **Handle order mismatch**: If you reorder batched handles between encryption and on-chain consumption, you will
  compute on the wrong encrypted values

## Files

- `contracts/ProofVerifier.sol` — Verifies imported ciphertexts and stores an encrypted sum per user
- `test/InputProofs.ts` — Test suite demonstrating success and failure cases for input proofs
- `deploy/deploy.ts` — Deployment script (tags: `InputProofs`)
- `tasks/InputProofs.ts` — CLI tasks for contract interaction

## References

- [Full Documentation](https://docs.zama.ai/fhevm-bounty/learn/encryption/input-proofs)
- [Input Proof Mistakes](https://docs.zama.ai/fhevm-bounty/anti-patterns/input-proof-mistakes)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
