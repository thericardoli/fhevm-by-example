# Swap ERC7984 to ERC7984

> Atomic 1:1 swap between two confidential ERC7984-style tokens without any public decryption—the encrypted amount stays
> confidential end-to-end.

## What you'll learn

- How to implement an atomic confidential-to-confidential swap pattern
- How `FHE.allow()` enables ciphertext handle sharing across contracts
- Why confidential-to-confidential swaps don't need a two-step flow or public decryption
- How `confidentialTransferAndCall` triggers receiver hooks for composable token flows
- How to reuse the same encrypted amount handle for the output transfer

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
npx hardhat --network localhost deploy --tags SwapERC7984ToERC7984
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC        # Your wallet mnemonic
npx hardhat vars set INFURA_API_KEY  # Infura API key for RPC access

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia
npx hardhat --network sepolia deploy --tags SwapERC7984ToERC7984

# (Optional) Verify deployed contract on Etherscan
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

### Localhost

```bash
# Check deployed addresses
npx hardhat --network localhost swap-7984:address

# Mint tokenIn to yourself
npx hardhat --network localhost swap-7984:mint-in --amount 100

# Fund the swap contract with tokenOut
npx hardhat --network localhost swap-7984:mint-out --amount 100

# Check your balances before swap
npx hardhat --network localhost swap-7984:balance-in
npx hardhat --network localhost swap-7984:balance-out

# Execute atomic swap (no decryption needed!)
npx hardhat --network localhost swap-7984:swap --amount 3

# Check your balances after swap
npx hardhat --network localhost swap-7984:balance-in
npx hardhat --network localhost swap-7984:balance-out
```

### Sepolia

```bash
npx hardhat --network sepolia swap-7984:address
npx hardhat --network sepolia swap-7984:mint-in --amount 100
npx hardhat --network sepolia swap-7984:mint-out --amount 100
npx hardhat --network sepolia swap-7984:swap --amount 3
npx hardhat --network sepolia swap-7984:balance-in
npx hardhat --network sepolia swap-7984:balance-out
```

## Available tasks

| Task                    | Parameters                                     | Description                               |
| ----------------------- | ---------------------------------------------- | ----------------------------------------- |
| `swap-7984:address`     | `--swap`, `--tokenIn`, `--tokenOut` (optional) | Print swap and token addresses            |
| `swap-7984:mint-in`     | `--amount`, `--to` (optional)                  | Mint tokenIn (ERC7984) to an account      |
| `swap-7984:mint-out`    | `--amount`, `--to` (optional)                  | Mint tokenOut (ERC7984), defaults to swap |
| `swap-7984:swap`        | `--amount`                                     | Atomic 1:1 swap (no decryption needed)    |
| `swap-7984:balance-in`  | `--account` (optional)                         | Decrypt tokenIn balance                   |
| `swap-7984:balance-out` | `--account` (optional)                         | Decrypt tokenOut balance                  |

## Key concepts

- **Atomic swap**: The entire swap happens in a single transaction with no public decryption step
- **Handle sharing**: `FHE.allow(handle, address)` grants another contract permission to use a ciphertext
- **Privacy preserved**: The swap amount never becomes publicly visible on-chain
- **Transfer-and-call**: `confidentialTransferAndCall` triggers the receiver hook atomically

## Common pitfalls

- **Not allowing handle reuse**: The swap contract must call `FHE.allow(encryptedAmount, tokenOut)` before tokenOut can
  use the handle
- **Insufficient funding**: The swap contract must hold enough tokenOut; some ERC7984 implementations may transfer 0
  instead of reverting on insufficient balance
- **Wrong token calling**: The `onConfidentialTransferReceived` hook validates that `msg.sender == tokenIn`

## Files

- `contracts/SwapERC7984ToERC7984.sol` — Atomic swap contract implementing `IERC7984Receiver`
- `contracts/ExampleERC7984Token.sol` — Used for both tokenIn and tokenOut
- `test/SwapERC7984ToERC7984.ts` — Hardhat test using local FHEVM mock
- `deploy/deploy.ts` — Deployment script (hardhat-deploy)
- `tasks/SwapERC7984ToERC7984.ts` — CLI tasks for contract interaction

## References

- [Full Documentation](../../../docs/confidential-contracts/swap-erc7984-to-erc7984.md)
- [OpenZeppelin Confidential Contracts](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
