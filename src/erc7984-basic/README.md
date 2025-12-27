# ERC7984 Basic

> Your first confidential token: a minimal ERC7984-style fungible token with encrypted balances, transfers, and operator
> delegation.

## What you'll learn

- How ERC7984-style tokens store balances as encrypted handles (`euint64`) instead of plaintext values
- How to use `FHE.fromExternal(handle, inputProof)` to import encrypted inputs
- How `confidentialTransfer` moves encrypted amounts between accounts
- How to query and user-decrypt confidential balances
- How to delegate transfers using the operator pattern (`setOperator`)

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
npx hardhat --network localhost deploy --tags ERC7984Basic
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC        # Your wallet mnemonic
npx hardhat vars set INFURA_API_KEY  # Infura API key for RPC access

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia
npx hardhat --network sepolia deploy --tags ERC7984Basic

# (Optional) Verify deployed contract on Etherscan
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

### Localhost

```bash
# Check deployed address
npx hardhat --network localhost erc7984:address

# Mint 1000 tokens to an account
npx hardhat --network localhost erc7984:mint --to 0xYourAddress --amount 1000

# Check and decrypt balance
npx hardhat --network localhost erc7984:balance --account 0xYourAddress

# Transfer 100 tokens
npx hardhat --network localhost erc7984:transfer --to 0xRecipient --amount 100

# Set an operator (can transfer on your behalf until timestamp)
npx hardhat --network localhost erc7984:set-operator --operator 0xOperator --until 1893456000
```

### Sepolia

```bash
npx hardhat --network sepolia erc7984:address
npx hardhat --network sepolia erc7984:mint --to 0xYourAddress --amount 1000
npx hardhat --network sepolia erc7984:balance --account 0xYourAddress
npx hardhat --network sepolia erc7984:transfer --to 0xRecipient --amount 100
```

## Available tasks

| Task                   | Parameters              | Description                                       |
| ---------------------- | ----------------------- | ------------------------------------------------- |
| `erc7984:address`      | `--token` (optional)    | Print the deployed `ExampleERC7984Token` address  |
| `erc7984:mint`         | `--to`, `--amount`      | Mint confidential tokens to an address            |
| `erc7984:balance`      | `--account` (optional)  | Query `confidentialBalanceOf` and user-decrypt it |
| `erc7984:transfer`     | `--to`, `--amount`      | Transfer confidential tokens                      |
| `erc7984:set-operator` | `--operator`, `--until` | Set an operator with expiration timestamp         |

## Key concepts

- **Encrypted handles**: `euint64` stores a ciphertext handle (bytes32), not the actual value
- **Input proofs**: Encrypted inputs must include a valid proof bound to `(contractAddress, userAddress)`
- **Confidential balances**: `confidentialBalanceOf()` returns a handle; decryption is a separate step
- **Operator pattern**: Allows time-bounded delegation of transfer rights without revealing balances

## Common pitfalls

- **Forgetting input proofs**: All encrypted inputs require a valid proof, otherwise calls revert
- **Expecting reverts on insufficient balance**: Some ERC7984 implementations may transfer 0 on insufficient balance
  instead of reverting; always verify the behavior you rely on
- **Decrypting with the wrong key**: User decryption only works if you hold the private key for that account

## Files

- `contracts/ExampleERC7984Token.sol` — Mintable ERC7984 token with owner-restricted minting
- `test/ERC7984Basic.ts` — Hardhat test using local FHEVM mock
- `deploy/deploy.ts` — Deployment script (hardhat-deploy)
- `tasks/ERC7984Basic.ts` — CLI tasks for contract interaction

## References

- [Full Documentation](../../../docs/confidential-contracts/erc7984-basic.md)
- [OpenZeppelin Confidential Contracts](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
