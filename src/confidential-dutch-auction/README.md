# Confidential Dutch Auction

> A Dutch auction with a public (clear) price curve and confidential settlement: payments, fills, and refunds remain
> encrypted on-chain.

## What you'll learn

- How to keep pricing public but amounts confidential (ERC7984 + `euint64`)
- How to settle fills/refunds without branching on secrets (`FHE.select`)
- How to snapshot remaining inventory and reveal it via public decrypt + proof verification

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
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy (override if needed)
# AUCTION_DURATION_SECONDS=1800 AUCTION_START_PRICE=10 AUCTION_END_PRICE=2 npx hardhat --network sepolia deploy --tags ConfidentialDutchAuction
npx hardhat --network sepolia deploy --tags ConfidentialDutchAuction
```

## Interact with the contract

### Localhost

```bash
npx hardhat --network localhost confidential-dutch-auction:addresses
npx hardhat --network localhost confidential-dutch-auction:signers --count 5

# Fund inventory (deployer-only) and mint tokenIn to a buyer
npx hardhat --network localhost confidential-dutch-auction:fund-inventory --amount 1000
npx hardhat --network localhost confidential-dutch-auction:mint-in --to <SIGNER_1_ADDR> --amount 100

# Buy (encrypted) with signer 1
npx hardhat --network localhost confidential-dutch-auction:buy --signer 1 --amountin 20

# Close (auto-advances time on localhost if needed)
npx hardhat --network localhost confidential-dutch-auction:close

# Reveal and record remaining inventory
npx hardhat --network localhost confidential-dutch-auction:reveal-remaining
npx hardhat --network localhost confidential-dutch-auction:record-remaining --abi <ABI> --proof <PROOF>

# Seller claims proceeds (tokenIn) after close
npx hardhat --network localhost confidential-dutch-auction:claim-proceeds
```

### Sepolia

```bash
npx hardhat --network sepolia confidential-dutch-auction:addresses
npx hardhat --network sepolia confidential-dutch-auction:mint-in --to <BUYER_ADDR> --amount 100
npx hardhat --network sepolia confidential-dutch-auction:buy --signer 1 --amountin 20
```

## Available tasks

| Task                                          | Parameters                                           | Description                                                |
| --------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------- |
| `confidential-dutch-auction:addresses`        | —                                                    | Print auction + token addresses                            |
| `confidential-dutch-auction:signers`          | `--count <n>`                                        | Print signer addresses by index                            |
| `confidential-dutch-auction:fund`             | `--to <addr>` / `--tosigner <i>`, `--fromsigner <i>` | Fund an address/signer with ETH for gas                    |
| `confidential-dutch-auction:mint-in`          | `--to <addr> --amount <uint64>`                      | Mint tokenIn to an address (deployer-only)                 |
| `confidential-dutch-auction:fund-inventory`   | `--amount <uint64>`                                  | Mint tokenOut inventory to the auction (deployer-only)     |
| `confidential-dutch-auction:buy`              | `--signer <i> --amountin <uint64>`                   | Buy via encrypted transfer-and-call                        |
| `confidential-dutch-auction:close`            | `--signer <i>`                                       | Close and snapshot remaining inventory                     |
| `confidential-dutch-auction:reveal-remaining` | —                                                    | Public-decrypt remaining inventory and print proof payload |
| `confidential-dutch-auction:record-remaining` | `--abi <hex> --proof <hex> [--signer <i>]`           | Verify proof on-chain and record remaining inventory       |
| `confidential-dutch-auction:claim-proceeds`   | `--signer <i>`                                       | Seller claims tokenIn proceeds                             |
| `confidential-dutch-auction:decrypt-balance`  | `--token <addr> [--account <addr>] [--signer <i>]`   | Debug: user-decrypt an ERC7984 balance                     |

## Key concepts

- **Public price, private settlement**: price is clear, but amounts remain ciphertexts.
- **No secret branching**: compute fill/refund with encrypted comparisons + `FHE.select`.
- **Public decrypt verification**: snapshot an encrypted value and later verify its public reveal on-chain.

## Common pitfalls

- **Forgetting to fund `tokenOut` inventory**: the auction can only sell what it holds.
- **Division rounding**: `wantOut = floor(amountIn / price)`, so you may see a small refund.
- **Hardhat CLI flags must be lowercase**: use `--amountin`, not `--amountIn`.

## Files

- `contracts/ConfidentialDutchAuction.sol` — Main contract
- `contracts/ExampleERC7984Token.sol` — Mintable confidential token (`tokenIn`/`tokenOut`)
- `deploy/deploy.ts` — Deploy script
- `tasks/ConfidentialDutchAuction.ts` — Hardhat tasks
- `test/ConfidentialDutchAuction.ts` — Test suite (Hardhat FHEVM mock)

## References

- [Full Documentation](https://docs.zama.org/protocol/examples) (see “Dutch Auction”)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
