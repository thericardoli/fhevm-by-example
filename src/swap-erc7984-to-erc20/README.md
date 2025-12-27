# Swap ERC7984 to ERC20

> Exchange confidential ERC7984-style tokens for public ERC20 tokens using a two-step swap with public decryption and
> on-chain proof verification.

## What you'll learn

- How to implement a confidential-to-public swap pattern
- How `confidentialTransferAndCall` enables composable receiver contracts (ERC7984 hooks)
- Why bridging confidential to public requires a two-step flow (request + finalize)
- How `FHE.makePubliclyDecryptable()` marks a ciphertext for public decryption
- How `FHE.checkSignatures()` verifies KMS decryption proofs on-chain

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
npx hardhat --network localhost deploy --tags SwapERC7984ToERC20
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC        # Your wallet mnemonic
npx hardhat vars set INFURA_API_KEY  # Infura API key for RPC access

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia
npx hardhat --network sepolia deploy --tags SwapERC7984ToERC20

# (Optional) Verify deployed contract on Etherscan
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

### Localhost

```bash
# Check deployed addresses
npx hardhat --network localhost swap-to-erc20:address

# Fund the swap contract with ERC20 (tokenOut)
npx hardhat --network localhost swap-to-erc20:mint-out --amount 1000

# Mint ERC7984 tokens (tokenIn) to yourself
npx hardhat --network localhost swap-to-erc20:mint-in --amount 100

# Check your balances
npx hardhat --network localhost swap-to-erc20:balance-in
npx hardhat --network localhost swap-to-erc20:balance-out

# Step 1: Request swap (transfers ERC7984, starts public decryption)
npx hardhat --network localhost swap-to-erc20:request --amount 7

# Check pending swap status
npx hardhat --network localhost swap-to-erc20:pending --swap-id 1

# Step 2: Finalize swap (provide decryption proof to receive ERC20)
npx hardhat --network localhost swap-to-erc20:finalize --swap-id 1 --clear-amount 7 --proof 0x...
```

### Sepolia

```bash
npx hardhat --network sepolia swap-to-erc20:address
npx hardhat --network sepolia swap-to-erc20:mint-out --amount 1000
npx hardhat --network sepolia swap-to-erc20:mint-in --amount 100
npx hardhat --network sepolia swap-to-erc20:request --amount 7
npx hardhat --network sepolia swap-to-erc20:pending --swap-id 1
```

## Available tasks

| Task                        | Parameters                                     | Description                                            |
| --------------------------- | ---------------------------------------------- | ------------------------------------------------------ |
| `swap-to-erc20:address`     | `--swap`, `--tokenIn`, `--tokenOut` (optional) | Print swap and token addresses                         |
| `swap-to-erc20:mint-in`     | `--amount`, `--to` (optional)                  | Mint ERC7984 (tokenIn) to an account                   |
| `swap-to-erc20:mint-out`    | `--amount`, `--to` (optional)                  | Mint ERC20 (tokenOut), defaults to funding the swap    |
| `swap-to-erc20:request`     | `--amount`                                     | Step 1: transfer ERC7984 to swap, start public decrypt |
| `swap-to-erc20:pending`     | `--swap-id`                                    | Inspect a pending swap entry                           |
| `swap-to-erc20:finalize`    | `--swap-id`, `--clear-amount`, `--proof`       | Step 2: verify proof and receive ERC20 payout          |
| `swap-to-erc20:balance-in`  | `--account` (optional)                         | Decrypt ERC7984 (tokenIn) balance                      |
| `swap-to-erc20:balance-out` | `--account` (optional)                         | Read ERC20 (tokenOut) balance                          |

## Key concepts

- **Transfer-and-call pattern**: `confidentialTransferAndCall` sends tokens and triggers a receiver hook atomically
- **Two-step swap**: Request initiates the swap and makes the amount publicly decryptable; finalize verifies the proof
- **Privacy boundary**: The swap amount becomes publicly visible only after the request step
- **1:1 payout**: This example uses a simple 1:1 exchange rate (6 decimals aligned)

## Common pitfalls

- **Missing ERC20 funding**: The swap contract must hold enough ERC20 (tokenOut) to pay out; otherwise finalize reverts
- **Implicit disclosure**: Calling `makePubliclyDecryptable` is a privacy-reducing step; treat it as user-visible
- **Wrong proof inputs**: The proof must match the exact ABI-encoded clear amount used in finalize
- **Swap not owned**: Only the user who requested the swap can finalize it

## Files

- `contracts/SwapERC7984ToERC20.sol` — Swap contract implementing `IERC7984Receiver`
- `contracts/ExampleERC7984Token.sol` — Confidential input token (tokenIn)
- `contracts/ExamplePaymentERC20.sol` — Mintable ERC20 output token (tokenOut)
- `contracts/ExampleERC20.sol` — Minimal ERC20 base contract
- `test/SwapERC7984ToERC20.ts` — Hardhat test using local FHEVM mock
- `deploy/deploy.ts` — Deployment script (hardhat-deploy)
- `tasks/SwapERC7984ToERC20.ts` — CLI tasks for contract interaction

## References

- [Full Documentation](../../../docs/confidential-contracts/swap-erc7984-to-erc20.md)
- [OpenZeppelin Confidential Contracts](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
