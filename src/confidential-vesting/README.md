# Confidential Vesting

> A linear vesting wallet for ERC7984-style confidential tokens where allocation and release amounts remain encrypted
> on-chain.

## What you'll learn

- How to perform encrypted arithmetic with clear constants (`FHE.mul`, `FHE.div`)
- How to use `FHE.select` for safe encrypted math (avoiding underflow)
- How ACL permissions determine who can decrypt which ciphertext handles
- The difference between funding a wallet and initializing an allocation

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
npx hardhat --network localhost deploy --tags ConfidentialVesting
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia
npx hardhat --network sepolia deploy --tags ConfidentialVesting

# (Optional) Verify deployed contract on Etherscan
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

### Localhost

```bash
# Check deployed addresses and vesting schedule
npx hardhat --network localhost vesting:address

# Initialize allocation (this task also funds the vesting wallet by minting tokens)
npx hardhat --network localhost vesting:initialize --amount 1000

# Check vesting status (time progress, percent vested)
npx hardhat --network localhost vesting:status

# Decrypt and view allocation/released amounts (beneficiary only)
npx hardhat --network localhost vesting:allocation
npx hardhat --network localhost vesting:released

# Release vested tokens to beneficiary
npx hardhat --network localhost vesting:release

# Check beneficiary's token balance
npx hardhat --network localhost vesting:beneficiary-balance

# Check vesting wallet balance (encrypted handle only - not user-decryptable)
npx hardhat --network localhost vesting:wallet-balance
```

### Sepolia

```bash
npx hardhat --network sepolia vesting:address
npx hardhat --network sepolia vesting:initialize --amount 1000
npx hardhat --network sepolia vesting:status
npx hardhat --network sepolia vesting:release
npx hardhat --network sepolia vesting:beneficiary-balance
```

## Available tasks

| Task                          | Parameters          | Description                                                |
| ----------------------------- | ------------------- | ---------------------------------------------------------- |
| `vesting:address`             | —                   | Print vesting wallet, token addresses, and schedule        |
| `vesting:initialize`          | `--amount <uint64>` | Fund the wallet and initialize encrypted total allocation  |
| `vesting:release`             | —                   | Release currently vested tokens to the beneficiary         |
| `vesting:allocation`          | —                   | Query and decrypt total allocation (beneficiary only)      |
| `vesting:released`            | —                   | Query and decrypt released amount (beneficiary only)       |
| `vesting:beneficiary-balance` | —                   | Query and decrypt beneficiary's token balance              |
| `vesting:wallet-balance`      | —                   | Print vesting wallet balance handle (not user-decryptable) |
| `vesting:status`              | —                   | Print current vesting progress (time/percent)              |

## Key concepts

- **Encrypted math with clear constants**: Compute `total * elapsed / duration` where `total` is encrypted but `elapsed`
  and `duration` are public timestamps
- **Safe encrypted subtraction**: Use `FHE.select` to prevent underflow: `FHE.select(ok, FHE.sub(a, b), 0)`
- **Funding vs allocation**: The vesting wallet must hold tokens to release them; allocation tracks how much _should_
  vest
- **Who can decrypt what**: The beneficiary can decrypt `totalAllocation` and `released`, but contract-owned balances
  have no user key

## Common pitfalls

- **Initializing allocation without funding**: The `release()` function transfers from the wallet's actual balance. If
  the wallet holds 0 tokens, releases transfer 0.

- **Trying to user-decrypt a contract's balance**: Contract addresses have no private key. Use the ciphertext handle for
  logging, or implement explicit public decryption if needed.

- **Missing ACL permissions**: When storing or transferring encrypted values, remember to call `FHE.allowThis()` and
  `FHE.allow()` for all parties that need access.

- **Testing on Sepolia**: The test suite uses the FHEVM mock for local encryption. Use Hardhat tasks (not tests) for
  Sepolia interaction.

## Files

- `contracts/ConfidentialVestingWallet.sol` — Linear vesting logic with encrypted amounts
- `contracts/ExampleERC7984Token.sol` — Mintable ERC7984 confidential token for testing
- `deploy/deploy.ts` — Deployment script (hardhat-deploy)
- `tasks/ConfidentialVesting.ts` — CLI tasks for contract interaction
- `test/ConfidentialVesting.ts` — Test suite using local FHEVM mock

## References

- [Full Documentation](https://docs.zama.ai/fhevm-examples/confidential-contracts/confidential-vesting)
- [ERC7984 Basic](https://docs.zama.ai/fhevm-examples/confidential-contracts/erc7984-basic)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
