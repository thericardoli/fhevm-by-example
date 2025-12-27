# Anti-Patterns

> A deliberately broken teaching example: learn common FHEVM mistakes by reproducing them in a safe environment.

## What you'll learn

- Why `view` functions return ciphertext handles, not plaintext values
- How missing `FHE.allowThis` / `FHE.allow` leads to "tx succeeds but decrypt fails"
- Why input proofs prevent cross-user forwarding attacks
- How control flow based on decrypted values leaks information via gas and execution traces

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

# Verify deployed contract (optional)
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

> This repository ships Hardhat tasks under `tasks/`. Some tasks demonstrate failures on purpose—this is intentional for
> learning.

### Localhost

```bash
# Print deployed address
npx hardhat --network localhost antipatterns:address

# Good pattern: set secret with proper permissions
npx hardhat --network localhost antipatterns:set-my-secret --value 123

# Good pattern: decrypt your secret
npx hardhat --network localhost antipatterns:decrypt-my-secret

# Bad pattern: missing allowThis (demonstrates failure)
npx hardhat --network localhost antipatterns:bad-missing-allow-this --value 77

# Bad pattern: missing user permission (demonstrates failure)
npx hardhat --network localhost antipatterns:bad-missing-allow-user --value 77

# Public decrypt demo (good vs bad finalize patterns)
npx hardhat --network localhost antipatterns:public-decrypt-demo --value true

# Loop anti-pattern (leaks info via gas)
npx hardhat --network localhost antipatterns:loop-demo --upper 8
```

### Sepolia

```bash
# Print deployed address
npx hardhat --network sepolia antipatterns:address

# Set secret with proper permissions
npx hardhat --network sepolia antipatterns:set-my-secret --value 123

# Decrypt your secret
npx hardhat --network sepolia antipatterns:decrypt-my-secret
```

## Available tasks

| Task                                  | Parameters               | Description                                          |
| ------------------------------------- | ------------------------ | ---------------------------------------------------- |
| `antipatterns:address`                | —                        | Print deployed contract address                      |
| `antipatterns:set-my-secret`          | `--value <uint32>`       | Encrypt and store a secret with proper permissions   |
| `antipatterns:decrypt-my-secret`      | —                        | User-decrypt and display your stored secret          |
| `antipatterns:bad-missing-allow-this` | `--value <uint32>`       | Demonstrates failure when `allowThis` is missing     |
| `antipatterns:bad-missing-allow-user` | `--value <uint32>`       | Demonstrates failure when user permission is missing |
| `antipatterns:public-decrypt-demo`    | `--value <true\|false>`  | Demonstrates good vs bad public decryption finalize  |
| `antipatterns:loop-demo`              | `--upper <power-of-two>` | Demonstrates control flow leakage via loops          |

## Key concepts

- **Ciphertext handles**: `euint32` stores a handle (bytes32), not the plaintext value
- **Ephemeral vs persistent permission**: FHE ops create handles with temporary permission; use `allowThis` for
  persistence
- **Input proof binding**: Proofs are cryptographically bound to `(contractAddress, userAddress)` pairs
- **Side channels**: Control flow based on decrypted values leaks information via gas consumption

## Common pitfalls

- **View returns handle, not plaintext**: Call `fhevm.userDecryptEuint()` to get the actual value
- **Missing `allowThis`**: Handle stored but inaccessible in future transactions
- **Missing `allow(user)`**: Contract can use handle, but user cannot decrypt
- **Wrong sender for input proof**: Proof created by Alice cannot be used by Bob
- **Loops on decrypted values**: Gas consumption reveals the loop count

## Files

- `contracts/BadPractices.sol` — A collection of "what not to do" patterns
- `test/BadPractices.ts` — Unit tests demonstrating each anti-pattern
- `tasks/AntiPatterns.ts` — Hardhat tasks for CLI interaction
- `deploy/deploy.ts` — Deployment script (tags: `AntiPatterns`)

## References

- [Full Documentation](https://docs.zama.ai/fhevm-examples/anti-patterns)
- [Permission Mistakes](https://docs.zama.ai/fhevm-examples/anti-patterns/permission-mistakes)
- [Input Proof Mistakes](https://docs.zama.ai/fhevm-examples/anti-patterns/input-proof-mistakes)
- [View Function Mistakes](https://docs.zama.ai/fhevm-examples/anti-patterns/view-function-mistakes)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
