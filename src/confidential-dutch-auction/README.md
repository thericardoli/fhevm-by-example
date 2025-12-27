# Confidential Dutch Auction

> A descending-price auction where the price curve is public but all settlement amounts (payments, fills, refunds, and
> inventory) remain encrypted on-chain using FHE.

## What you'll learn

- How to combine public pricing logic with confidential settlement using `euint64`
- How to use `FHE.select` for branchless min/max computation on encrypted values
- How to implement ERC7984 `onConfidentialTransferReceived` for transfer-and-call patterns
- How to snapshot encrypted state and reveal it later via public decrypt with proof verification
- How to manage cross-contract permissions for confidential token transfers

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
npx hardhat --network localhost deploy --tags ConfidentialDutchAuction
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC        # Your wallet mnemonic
npx hardhat vars set INFURA_API_KEY  # Infura API key for RPC access

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia (optionally override auction parameters)
# AUCTION_DURATION_SECONDS=1800 AUCTION_START_PRICE=10 AUCTION_END_PRICE=2 \
npx hardhat --network sepolia deploy --tags ConfidentialDutchAuction

# Verify deployed contract on Etherscan (optional)
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

> **Note:** Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from
> [Sepolia Faucet](https://sepoliafaucet.com/).

## Interact with the contract

### Localhost

```bash
# Check deployed addresses
npx hardhat --network localhost confidential-dutch-auction:addresses

# List available signers
npx hardhat --network localhost confidential-dutch-auction:signers --count 5

# Fund inventory (deployer-only): mint tokenOut to the auction
npx hardhat --network localhost confidential-dutch-auction:fund-inventory --amount 1000

# Mint tokenIn to a buyer (deployer-only)
npx hardhat --network localhost confidential-dutch-auction:mint-in --to <BUYER_ADDR> --amount 100

# Buy (as signer 1) using encrypted transfer-and-call
npx hardhat --network localhost confidential-dutch-auction:buy --signer 1 --amountin 20

# Close the auction (auto-advances time on localhost if needed)
npx hardhat --network localhost confidential-dutch-auction:close

# Reveal and record remaining inventory (public decrypt flow)
npx hardhat --network localhost confidential-dutch-auction:reveal-remaining
npx hardhat --network localhost confidential-dutch-auction:record-remaining --abi <ABI> --proof <PROOF>

# Seller claims proceeds (tokenIn) after close
npx hardhat --network localhost confidential-dutch-auction:claim-proceeds
```

### Sepolia

```bash
# Check deployed addresses
npx hardhat --network sepolia confidential-dutch-auction:addresses

# Mint tokenIn to a buyer
npx hardhat --network sepolia confidential-dutch-auction:mint-in --to <BUYER_ADDR> --amount 100

# Buy using encrypted transfer-and-call
npx hardhat --network sepolia confidential-dutch-auction:buy --signer 1 --amountin 20

# Close and reveal remaining inventory
npx hardhat --network sepolia confidential-dutch-auction:close
npx hardhat --network sepolia confidential-dutch-auction:reveal-remaining
npx hardhat --network sepolia confidential-dutch-auction:record-remaining --abi <ABI> --proof <PROOF>

# Seller claims proceeds
npx hardhat --network sepolia confidential-dutch-auction:claim-proceeds
```

## Available tasks

| Task                                          | Parameters                                           | Description                                            |
| --------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------ |
| `confidential-dutch-auction:addresses`        | —                                                    | Print auction + token addresses                        |
| `confidential-dutch-auction:signers`          | `--count <n>`                                        | Print signer addresses by index                        |
| `confidential-dutch-auction:fund`             | `--to <addr>` / `--tosigner <i>`, `--fromsigner <i>` | Fund an address/signer with ETH for gas                |
| `confidential-dutch-auction:mint-in`          | `--to <addr> --amount <uint64>`                      | Mint tokenIn to an address (deployer-only)             |
| `confidential-dutch-auction:fund-inventory`   | `--amount <uint64>`                                  | Mint tokenOut inventory to the auction (deployer-only) |
| `confidential-dutch-auction:buy`              | `--signer <i> --amountin <uint64>`                   | Buy via encrypted transfer-and-call                    |
| `confidential-dutch-auction:close`            | `--signer <i>`                                       | Close and snapshot remaining inventory                 |
| `confidential-dutch-auction:reveal-remaining` | —                                                    | Public-decrypt remaining inventory and print proof     |
| `confidential-dutch-auction:record-remaining` | `--abi <hex> --proof <hex> [--signer <i>]`           | Verify proof on-chain and record remaining inventory   |
| `confidential-dutch-auction:claim-proceeds`   | `--signer <i>`                                       | Seller claims tokenIn proceeds                         |
| `confidential-dutch-auction:decrypt-balance`  | `--token <addr> [--account <addr>] [--signer <i>]`   | Debug: user-decrypt an ERC7984 balance                 |

## Key concepts

- **Public price, private amounts**: The price curve (start → end price over time) is public and transparent, but all
  payment amounts, fill quantities, and refunds remain encrypted on-chain
- **Branchless settlement**: Uses `FHE.select(condition, a, b)` to compute fill/refund without branching on secret
  values — essential for FHE correctness
- **Transfer-and-call pattern**: Buyers call `confidentialTransferAndCall` on tokenIn, which triggers
  `onConfidentialTransferReceived` on the auction contract for atomic settlement
- **Public decrypt verification**: After close, the remaining inventory is made publicly decryptable; anyone can reveal
  the value and record it on-chain by verifying the KMS proof

## Common pitfalls

- **Forgetting to fund inventory**: The auction can only sell what it holds. Call `fund-inventory` before buyers can
  purchase.

- **Wrong payment token**: The auction only accepts tokenIn via `confidentialTransferAndCall`. Sending any other token
  will revert.

- **Integer division rounding**: `wantOut = floor(amountIn / price)`, so buyers may receive a small refund if `amountIn`
  is not evenly divisible by the current price.

- **Hardhat CLI flags must be lowercase**: Use `--amountin`, not `--amountIn`. Hardhat normalizes task arguments to
  lowercase.

- **Closing before end time**: The `close()` function reverts if called before the auction end timestamp. On localhost,
  the task auto-advances time.

## Files

- `contracts/ConfidentialDutchAuction.sol` — Main auction contract with encrypted settlement logic
- `contracts/ExampleERC7984Token.sol` — Mintable ERC7984 confidential token (used for tokenIn and tokenOut)
- `test/ConfidentialDutchAuction.ts` — Test suite using Hardhat FHEVM mock
- `deploy/deploy.ts` — Deployment script with configurable auction parameters
- `tasks/ConfidentialDutchAuction.ts` — Hardhat tasks for CLI interaction

## References

- [Full Documentation](https://docs.zama.ai/fhevm-examples/advanced/dutch-auction)
- [Blind Auction Example](../blind-auction/README.md)
- [ERC7984 Basic Example](../erc7984-basic/README.md)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
