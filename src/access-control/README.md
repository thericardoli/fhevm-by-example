# Capability Vault (Access Control)

> Treat ciphertext handles as capabilities: explicitly grant who can compute on, or decrypt, each encrypted value.

## What you'll learn

- How `FHE.allowThis` + `FHE.allow` enable user decryption
- Why `FHE.allowTransient` is useful for safe, same-tx call chains
- A practical "vault + operator" pattern for cross-contract FHE computations
- Common permission mistakes (and how to reproduce them)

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
npx hardhat --network localhost deploy
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia
npx hardhat --network sepolia deploy

# (Optional) Verify deployed contract on Etherscan
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

> This repository ships Hardhat tasks under `tasks/`. Use them to interact with deployed contracts.

### Localhost

```bash
# 1) Start node (Terminal 1)
npm run chain

# 2) Deploy (Terminal 2)
npx hardhat --network localhost deploy

# 3) Run tasks
npx hardhat --network localhost access-control:address
npx hardhat --network localhost access-control:set-secret --value 2025
npx hardhat --network localhost access-control:get-secret
npx hardhat --network localhost access-control:compute-plus-one
npx hardhat --network localhost access-control:get-last-result
```

### Sepolia

```bash
npx hardhat --network sepolia access-control:address
npx hardhat --network sepolia access-control:set-secret --value 2025
npx hardhat --network sepolia access-control:get-secret
npx hardhat --network sepolia access-control:compute-plus-one
npx hardhat --network sepolia access-control:get-last-result
```

## Available tasks

| Task                               | Parameters                | Description                                      |
| ---------------------------------- | ------------------------- | ------------------------------------------------ |
| `access-control:address`           | —                         | Print deployed vault + operator addresses        |
| `access-control:register-operator` | `--allowed <true\|false>` | Whitelist or de-whitelist the default operator   |
| `access-control:set-secret`        | `--value <uint32>`        | Encrypt and store your secret in the vault       |
| `access-control:get-secret`        | —                         | Read + user-decrypt your stored secret           |
| `access-control:compute-plus-one`  | —                         | Compute `secret + 1` via the operator call chain |
| `access-control:get-last-result`   | —                         | Read + user-decrypt your last result             |

## Key concepts

- **Ciphertext handles as capabilities**: A handle is a capability that must be explicitly granted to accounts that need
  to use or decrypt it
- **Persistent permissions**: `FHE.allowThis(handle)` for contract, `FHE.allow(handle, user)` for user decryption
- **Transient permissions**: `FHE.allowTransient(handle, account)` grants same-transaction permission only
- **Cross-contract computation**: Vault transiently authorizes operator on input; operator transiently authorizes vault
  on output

## Common pitfalls

- **Missing `allowTransient`**: The operator call reverts with `NotAllowed` because the operator lacks permission on the
  input handle
- **Operator not whitelisted**: The vault reverts with `OperatorNotWhitelisted` before the cross-contract call
- **Missing output authorization**: If the operator forgets `FHE.allowTransient(out, msg.sender)`, the vault reverts
  with `OutputNotAllowedToVault`
- **Missing `allowThis` on outputs**: The tx can succeed, but later decrypt/compute fails because the contract loses
  permission on the new handle

## Files

- `contracts/CapabilityVault.sol` — Vault that stores per-user encrypted secrets and results
- `contracts/CapabilityOperator.sol` — Trusted operator used in a same-tx call chain
- `contracts/BadCapabilityOperator.sol` — Demonstrates an unsafe operator pattern (missing output authorization)
- `test/CapabilityVault.ts` — Unit tests (mock mode)
- `tasks/CapabilityVault.ts` — Hardhat tasks for CLI interaction
- `deploy/deploy.ts` — Deployment script (tags: `AccessControl`)

## References

- [Full Documentation](https://docs.zama.ai/fhevm-examples/learn/permissions/capability-vault)
- [Permission System (ACL)](https://docs.zama.ai/fhevm-examples/learn/permissions)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
