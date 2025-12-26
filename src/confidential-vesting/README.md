# Confidential Vesting

> Linear vesting for confidential (ERC7984-style) tokens, where the allocation and released amounts remain encrypted.

## What you'll learn

- How to store an encrypted allocation (`euint64`) and compute vested amounts over time
- How to release encrypted tokens to a beneficiary without revealing amounts publicly
- How ACL affects what the beneficiary can decrypt (allocation/released vs contract-held balances)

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

npx hardhat --network sepolia deploy --tags ConfidentialVesting
```

## Interact with the contract

### Localhost

```bash
npx hardhat --network localhost vesting:address

# Initialize allocation (this task also funds the vesting wallet by minting tokens to it)
npx hardhat --network localhost vesting:initialize --amount 100

# Inspect status and balances
npx hardhat --network localhost vesting:status
npx hardhat --network localhost vesting:allocation
npx hardhat --network localhost vesting:released
npx hardhat --network localhost vesting:beneficiary-balance

# Release vested tokens
npx hardhat --network localhost vesting:release
npx hardhat --network localhost vesting:beneficiary-balance
```

## Available tasks

| Task                          | Parameters          | Description                                                                               |
| ----------------------------- | ------------------- | ----------------------------------------------------------------------------------------- |
| `vesting:address`             | —                   | Print vesting + token addresses and schedule                                              |
| `vesting:initialize`          | `--amount <uint64>` | Fund the vesting wallet and initialize the (encrypted) total allocation                   |
| `vesting:release`             | —                   | Release currently vested tokens to the beneficiary                                        |
| `vesting:allocation`          | —                   | Query and decrypt total allocation                                                        |
| `vesting:released`            | —                   | Query and decrypt released amount                                                         |
| `vesting:beneficiary-balance` | —                   | Query and decrypt beneficiary token balance                                               |
| `vesting:wallet-balance`      | —                   | Print the vesting wallet balance handle (contract-owned balances aren’t user-decryptable) |
| `vesting:status`              | —                   | Print current vesting status (time/percent)                                               |

## Key concepts

- **Encrypted math with clear constants**: compute `total * elapsed / duration` on ciphertexts.
- **Funding vs allocation**: the vesting wallet must hold tokens to release them.
- **Who can decrypt what**: the beneficiary can decrypt allocation/released handles, but not the vesting wallet balance.

## Common pitfalls

- **Initializing allocation without funding**: releases can only transfer what the wallet holds.
- **Trying to user-decrypt a contract’s balance**: contract-owned ciphertexts have no user key; show the handle instead.

## Files

- `contracts/ConfidentialVestingWallet.sol` — Main contract
- `contracts/ExampleERC7984Token.sol` — Mintable confidential token
- `deploy/deploy.ts` — Deploy script
- `tasks/ConfidentialVesting.ts` — Hardhat tasks
- `test/ConfidentialVesting.ts` — Test suite (Hardhat FHEVM mock)

## References

- [Full Documentation](https://docs.zama.org/protocol/examples) (see “Confidential Vesting”)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
