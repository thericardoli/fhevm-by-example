# ERC20 to ERC7984 Wrapper

> Wrap public ERC20 tokens into confidential ERC7984-style balances, then unwrap back using a two-step public decryption
> flow.

## What you'll learn

- How to bridge public ERC20 tokens into the confidential world (wrap/deposit)
- How to exit from confidential balances back to public ERC20 (unwrap/withdraw)
- Why unwrapping requires a two-step flow with public decryption and proof verification
- How `FHE.makePubliclyDecryptable()` opts a ciphertext into public decryption
- How `FHE.checkSignatures()` verifies a KMS decryption proof on-chain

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
npx hardhat --network localhost deploy --tags ERC7984Wrapper
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC        # Your wallet mnemonic
npx hardhat vars set INFURA_API_KEY  # Infura API key for RPC access

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia
npx hardhat --network sepolia deploy --tags ERC7984Wrapper

# (Optional) Verify deployed contract on Etherscan
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

### Localhost

```bash
# Check deployed addresses
npx hardhat --network localhost wrapper:address

# Wrap 10 ERC20 tokens into confidential balance
npx hardhat --network localhost wrapper:wrap --amount 10

# Check your ERC20 and ERC7984 balances
npx hardhat --network localhost wrapper:erc20-balance
npx hardhat --network localhost wrapper:erc7984-balance

# Request unwrap: burns confidential balance, starts public decryption (step 1)
npx hardhat --network localhost wrapper:request-unwrap --amount 4

# Check pending unwrap status
npx hardhat --network localhost wrapper:pending-unwrap --unwrap-id 1

# Finalize unwrap: provide decryption proof to release ERC20 (step 2)
npx hardhat --network localhost wrapper:finalize-unwrap --unwrap-id 1 --clear-wrapped-amount 4000000 --proof 0x...
```

### Sepolia

```bash
npx hardhat --network sepolia wrapper:address
npx hardhat --network sepolia wrapper:wrap --amount 10
npx hardhat --network sepolia wrapper:erc20-balance
npx hardhat --network sepolia wrapper:erc7984-balance
npx hardhat --network sepolia wrapper:request-unwrap --amount 4
```

## Available tasks

| Task                      | Parameters                                         | Description                                             |
| ------------------------- | -------------------------------------------------- | ------------------------------------------------------- |
| `wrapper:address`         | `--wrapper`, `--token` (optional)                  | Print wrapper and underlying token addresses            |
| `wrapper:wrap`            | `--amount`, `--to` (optional)                      | Deposit ERC20 and mint confidential balance             |
| `wrapper:request-unwrap`  | `--amount`                                         | Step 1: burn confidential balance, start public decrypt |
| `wrapper:pending-unwrap`  | `--unwrap-id`                                      | Inspect a pending unwrap entry                          |
| `wrapper:finalize-unwrap` | `--unwrap-id`, `--clear-wrapped-amount`, `--proof` | Step 2: verify proof and release ERC20                  |
| `wrapper:erc20-balance`   | `--account` (optional)                             | Read underlying ERC20 balance                           |
| `wrapper:erc7984-balance` | `--account` (optional)                             | Decrypt confidential wrapper balance                    |

## Key concepts

- **Wrap (single-step)**: ERC20 amount is already public, so wrapping is a single atomic operation
- **Unwrap (two-step)**: ERC7984 amount is confidential; must first make it publicly decryptable, then provide a proof
- **Decimals conversion**: Wrapper uses 6 decimals; underlying ERC20 must have >= 6 decimals
- **Privacy boundary**: Unwrapping reveals the amount on-chain, as it becomes publicly decryptable

## Common pitfalls

- **Decimals mismatch**: The wrapper requires the underlying token to have at least 6 decimals
- **ERC20 return values**: This wrapper expects `transfer`/`transferFrom` to return `true` on success
- **Incorrect proof inputs**: `finalizeUnwrap` must pass the exact ABI-encoded clear amount matching the proof
- **Amount not divisible by rate**: The underlying amount must be divisible by the conversion rate

## Files

- `contracts/ERC20ToERC7984Wrapper.sol` — Wrapper token contract (ERC20 <-> ERC7984)
- `contracts/ExampleERC20.sol` — Minimal ERC20 base contract
- `contracts/ExampleERC20Token.sol` — Mintable ERC20 for testing (underlying asset)
- `test/ERC7984Wrapper.ts` — Hardhat test using local FHEVM mock
- `deploy/deploy.ts` — Deployment script (hardhat-deploy)
- `tasks/ERC7984Wrapper.ts` — CLI tasks for contract interaction

## References

- [Full Documentation](../../../docs/confidential-contracts/erc7984-wrapper.md)
- [OpenZeppelin Confidential Contracts](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
