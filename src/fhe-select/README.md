# FHE Select (Encrypted If-Then-Else)

> Demonstrates **encrypted conditional logic** using `FHE.select` — branching on encrypted conditions without revealing
> which branch was taken.

## What you'll learn

- How to compare ciphertexts (`FHE.ge`) and keep the condition encrypted (`ebool`)
- How to perform encrypted branching with `FHE.select` (no information leakage)
- Why both branches are always evaluated (no short-circuit)
- Why the result still needs `allowThis` + `allow(msg.sender)` permissions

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

# Set values: a=80, b=123
npx hardhat --network localhost task:set-a --value 80
npx hardhat --network localhost task:set-b --value 123

# Compute max(80, 123) and decrypt
npx hardhat --network localhost task:compute
npx hardhat --network localhost task:decrypt
```

Expected output: `Clear result: 123` (since 123 > 80)

### Sepolia

```bash
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:set-a --value 80
npx hardhat --network sepolia task:set-b --value 123
npx hardhat --network sepolia task:compute
npx hardhat --network sepolia task:decrypt
```

## Available tasks

| Task           | Parameters        | Description                            |
| -------------- | ----------------- | -------------------------------------- |
| `task:address` | —                 | Print deployed contract address        |
| `task:set-a`   | `--value <uint8>` | Encrypt and set operand A              |
| `task:set-b`   | `--value <uint8>` | Encrypt and set operand B              |
| `task:compute` | —                 | Compute `max(A, B)` using `FHE.select` |
| `task:decrypt` | —                 | User-decrypt and display the result    |

## Key concepts

- **Encrypted comparison**: `FHE.ge(_a, _b)` returns an `ebool` handle, not a plaintext boolean. The comparison result
  stays encrypted.

- **No short-circuit**: `FHE.select(cond, a, b)` evaluates both branches and selects one. This prevents timing attacks
  that could reveal the condition.

- **No `if` with `ebool`**: You cannot use `ebool` in Solidity `if` statements. Always use `FHE.select` for encrypted
  branching.

- **Permissions**: The output handle from `FHE.select` is a new handle and requires `FHE.allowThis` +
  `FHE.allow(msg.sender)` for user decryption.

## Common pitfalls

- **Using Solidity `if` with `ebool`**: `ebool` is an encrypted type, not a Solidity `bool`. Use `FHE.select` instead of
  `if-else`.

- **Forgetting output permissions**: Without `allowThis` + `allow`, you cannot decrypt the computed result. Both
  permissions are required.

- **Asymmetric branch costs**: Both branches are always evaluated. If one branch is much more expensive, you still pay
  for both.

- **Testing on Sepolia**: The test suite uses the FHEVM mock for local encryption/decryption. Use Hardhat tasks for
  Sepolia testing.

## Files

| File                          | Description                                                   |
| ----------------------------- | ------------------------------------------------------------- |
| `contracts/FHEIfThenElse.sol` | Main contract with `setA`, `setB`, `computeMax`, and `result` |
| `test/FHEIfThenElse.ts`       | Hardhat test demonstrating encrypted selection                |
| `deploy/deploy.ts`            | Deployment script                                             |
| `tasks/FHESelect.ts`          | Hardhat tasks for CLI interaction                             |

## References

- [Full Documentation](https://docs.zama.ai/fhevm-by-example/learn/basics/fhe-select)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
