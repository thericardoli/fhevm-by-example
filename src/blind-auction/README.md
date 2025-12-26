# Blind Auction

> A confidential sealed-bid auction where bids remain encrypted on-chain, the winner is computed homomorphically, and
> only the winner identity is publicly revealed (with an on-chain verified proof).

## What you'll learn

- How to submit encrypted bids using ERC7984 `confidentialTransferAndCall`
- How to compute `max(bid)` on ciphertexts using `FHE.gt` + `FHE.select`
- Why you cannot select an `address` homomorphically (and how to select an encrypted `winnerId` instead)
- How to perform public decryption and verify the proof on-chain (`FHE.checkSignatures`)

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
npx hardhat --network localhost deploy --tags BlindAuction
```

### Sepolia Testnet

```bash
# One-time setup: set required Hardhat variables
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy (override if needed)
# AUCTION_DURATION_SECONDS=900 npx hardhat --network sepolia deploy --tags BlindAuction
npx hardhat --network sepolia deploy --tags BlindAuction
```

## Interact with the contract

### Localhost

```bash
npx hardhat --network localhost blind-auction:addresses
npx hardhat --network localhost blind-auction:signers --count 5

# Register bidders (different signers)
npx hardhat --network localhost blind-auction:register --signer 1
npx hardhat --network localhost blind-auction:register --signer 2

# Mint bid tokens (deployer-only)
npx hardhat --network localhost blind-auction:mint --to <SIGNER_1_ADDR> --amount 100
npx hardhat --network localhost blind-auction:mint --to <SIGNER_2_ADDR> --amount 100

# Place bids
npx hardhat --network localhost blind-auction:bid --signer 1 --amount 42
npx hardhat --network localhost blind-auction:bid --signer 2 --amount 30

# Close (auto-advances time on localhost if needed)
npx hardhat --network localhost blind-auction:close

# Reveal and record the winner
npx hardhat --network localhost blind-auction:reveal-winner
npx hardhat --network localhost blind-auction:record-winner --abi <ABI> --proof <PROOF>

# Settle
npx hardhat --network localhost blind-auction:claim-proceeds
npx hardhat --network localhost blind-auction:claim-refund --signer 1
npx hardhat --network localhost blind-auction:claim-refund --signer 2
```

### Sepolia

```bash
npx hardhat --network sepolia blind-auction:addresses
npx hardhat --network sepolia blind-auction:signers --count 5

# (Optional) fund a signer with ETH for gas
npx hardhat --network sepolia blind-auction:fund --tosigner 1 --amount 0.02

# Same flow as localhost, different network
npx hardhat --network sepolia blind-auction:register --signer 1
npx hardhat --network sepolia blind-auction:mint --to <SIGNER_1_ADDR> --amount 100
npx hardhat --network sepolia blind-auction:bid --signer 1 --amount 42
npx hardhat --network sepolia blind-auction:close
npx hardhat --network sepolia blind-auction:reveal-winner
npx hardhat --network sepolia blind-auction:record-winner --abi <ABI> --proof <PROOF>
```

## Available tasks

| Task                            | Parameters                                           | Description                                          |
| ------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| `blind-auction:addresses`       | —                                                    | Print token + auction addresses                      |
| `blind-auction:signers`         | `--count <n>`                                        | Print signer addresses by index                      |
| `blind-auction:fund`            | `--to <addr>` / `--tosigner <i>`, `--fromsigner <i>` | Fund an address/signer with ETH for gas              |
| `blind-auction:register`        | `--signer <i>`                                       | Register caller as a bidder                          |
| `blind-auction:mint`            | `--to <addr> --amount <uint64>`                      | Mint bid tokens to an address (deployer-only)        |
| `blind-auction:bid`             | `--signer <i> --amount <uint64>`                     | Encrypt and submit a bid via transfer-and-call       |
| `blind-auction:close`           | `--signer <i>`                                       | Close the auction (auto-warps time on localhost)     |
| `blind-auction:reveal-winner`   | —                                                    | Public-decrypt `winnerIdEnc` and print proof payload |
| `blind-auction:record-winner`   | `--abi <hex> --proof <hex> [--signer <i>]`           | Verify proof on-chain and record the winner          |
| `blind-auction:winner`          | —                                                    | Print the recorded winner address                    |
| `blind-auction:claim-proceeds`  | `--signer <i>`                                       | Seller claims the encrypted highest bid              |
| `blind-auction:claim-refund`    | `--signer <i>`                                       | Bidder claims refund (losers only)                   |
| `blind-auction:decrypt-balance` | `[--token <addr>] [--account <addr>] [--signer <i>]` | Debug: user-decrypt a token balance                  |

## Key concepts

- **ERC7984 transfer-and-call**: encrypted amounts move via `confidentialTransferAndCall` + receiver hook.
- **Encrypted winner id**: select an encrypted `uint32` id, not an `address`.
- **Public decrypt + proof verification**: make a handle publicly decryptable, then verify proofs on-chain.

## Common pitfalls

- **Trying to select an `address` with `FHE.select`**: you must select an encrypted id and reveal it later.
- **Forgetting to register or fund bidders**: registration is required before bidding, and bidders need bid tokens.
- **Short auction windows**: on localhost, keep durations long enough to run the flow without expiring.

## Files

- `contracts/ConfidentialBlindAuction.sol` — Main contract
- `contracts/ExampleERC7984Token.sol` — Mintable confidential bid token
- `deploy/deploy.ts` — Deploy script
- `tasks/BlindAuction.ts` — Hardhat tasks
- `test/BlindAuction.ts` — Test suite (Hardhat FHEVM mock)

## References

- [Full Documentation](https://docs.zama.org/protocol/examples) (see “Blind Auction”)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
