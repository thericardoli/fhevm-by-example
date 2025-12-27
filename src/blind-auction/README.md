# Blind Auction

> A confidential sealed-bid auction where bids remain encrypted on-chain, the highest bid is computed homomorphically,
> and only the winner identity is publicly revealed with on-chain proof verification.

## What you'll learn

- How to receive encrypted bids via ERC7984 `confidentialTransferAndCall` hook
- How to compute `max(bid)` on ciphertexts using `FHE.gt` + `FHE.select`
- Why you cannot select an `address` homomorphically (and how to use an encrypted `winnerId` instead)
- How to make a handle publicly decryptable and verify the proof on-chain with `FHE.checkSignatures`
- How to grant cross-contract permissions for encrypted token transfers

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
npx hardhat vars set MNEMONIC        # Your wallet mnemonic
npx hardhat vars set INFURA_API_KEY  # Infura API key for RPC access

# Optional: for contract verification on Etherscan
npx hardhat vars set ETHERSCAN_API_KEY

# Deploy to Sepolia (default auction duration: 15 minutes)
npx hardhat --network sepolia deploy --tags BlindAuction

# Or customize auction duration (in seconds)
AUCTION_DURATION_SECONDS=900 npx hardhat --network sepolia deploy --tags BlindAuction

# (Optional) Verify deployed contracts on Etherscan
npx hardhat --network sepolia verify <CONTRACT_ADDRESS>
```

## Interact with the contract

### Localhost

```bash
# Print deployed addresses
npx hardhat --network localhost blind-auction:addresses

# List available signers
npx hardhat --network localhost blind-auction:signers --count 5

# Register bidders (use different signers)
npx hardhat --network localhost blind-auction:register --signer 1
npx hardhat --network localhost blind-auction:register --signer 2

# Mint bid tokens to bidders (deployer-only)
npx hardhat --network localhost blind-auction:mint --to <SIGNER_1_ADDR> --amount 100
npx hardhat --network localhost blind-auction:mint --to <SIGNER_2_ADDR> --amount 100

# Place encrypted bids
npx hardhat --network localhost blind-auction:bid --signer 1 --amount 42
npx hardhat --network localhost blind-auction:bid --signer 2 --amount 30

# Close auction (auto-advances time on localhost)
npx hardhat --network localhost blind-auction:close

# Reveal winner (public decrypt)
npx hardhat --network localhost blind-auction:reveal-winner
# Copy the abiEncodedClearValues and decryptionProof from output

# Record winner on-chain (verify proof)
npx hardhat --network localhost blind-auction:record-winner --abi <ABI> --proof <PROOF>

# Check recorded winner
npx hardhat --network localhost blind-auction:winner

# Settle: seller claims proceeds, losers claim refunds
npx hardhat --network localhost blind-auction:claim-proceeds
npx hardhat --network localhost blind-auction:claim-refund --signer 1
npx hardhat --network localhost blind-auction:claim-refund --signer 2
```

### Sepolia

```bash
# Print deployed addresses
npx hardhat --network sepolia blind-auction:addresses

# List signers and fund them with ETH for gas
npx hardhat --network sepolia blind-auction:signers --count 5
npx hardhat --network sepolia blind-auction:fund --tosigner 1 --amount 0.02

# Same flow as localhost
npx hardhat --network sepolia blind-auction:register --signer 1
npx hardhat --network sepolia blind-auction:mint --to <SIGNER_1_ADDR> --amount 100
npx hardhat --network sepolia blind-auction:bid --signer 1 --amount 42

# Wait for auction end time, then close
npx hardhat --network sepolia blind-auction:close

# Reveal and record winner
npx hardhat --network sepolia blind-auction:reveal-winner
npx hardhat --network sepolia blind-auction:record-winner --abi <ABI> --proof <PROOF>
```

## Available tasks

| Task                            | Parameters                                           | Description                                       |
| ------------------------------- | ---------------------------------------------------- | ------------------------------------------------- |
| `blind-auction:addresses`       | —                                                    | Print token and auction contract addresses        |
| `blind-auction:signers`         | `--count <n>`                                        | Print signer addresses by index                   |
| `blind-auction:fund`            | `--to <addr>` / `--tosigner <i>`, `--fromsigner <i>` | Fund an address with ETH for gas (Sepolia helper) |
| `blind-auction:register`        | `--signer <i>`                                       | Register caller as a bidder                       |
| `blind-auction:mint`            | `--to <addr> --amount <uint64>`                      | Mint bid tokens to an address (deployer-only)     |
| `blind-auction:bid`             | `--signer <i> --amount <uint64>`                     | Encrypt and submit a bid via transfer-and-call    |
| `blind-auction:close`           | `--signer <i>`                                       | Close auction (auto-warps time on localhost)      |
| `blind-auction:reveal-winner`   | —                                                    | Public-decrypt winnerId and print proof payload   |
| `blind-auction:record-winner`   | `--abi <hex> --proof <hex> [--signer <i>]`           | Verify proof on-chain and record winner           |
| `blind-auction:winner`          | —                                                    | Print the recorded winner address                 |
| `blind-auction:claim-proceeds`  | `--signer <i>`                                       | Seller claims the highest bid as proceeds         |
| `blind-auction:claim-refund`    | `--signer <i>`                                       | Bidder claims refund (losers get bid back)        |
| `blind-auction:decrypt-balance` | `[--token <addr>] [--account <addr>] [--signer <i>]` | Debug: user-decrypt a token balance               |

## Key concepts

- **ERC7984 transfer-and-call**: Bids are placed by calling `confidentialTransferAndCall` which transfers encrypted
  tokens and triggers the auction's receiver hook
- **Encrypted winner selection**: Cannot `FHE.select` an `address`, so we select an encrypted `uint32` bidder id instead
- **Public decrypt + proof verification**: After close, `FHE.makePubliclyDecryptable` allows anyone to decrypt;
  `FHE.checkSignatures` verifies the proof on-chain
- **Cross-contract permissions**: Use `FHE.allow(handle, tokenAddress)` before calling `confidentialTransfer` so the
  token contract can consume the handle

## Common pitfalls

- **Trying to select an `address` with `FHE.select`**: FHEVM only supports encrypted integer types. Select an encrypted
  bidder id, then reveal it to get the address.

- **Forgetting to register before bidding**: The auction assigns each bidder a unique id on registration. Bids from
  unregistered addresses will revert with `NotRegistered`.

- **Missing cross-contract permission**: When the auction calls `token.confidentialTransfer(seller, _highestBid)`, the
  token needs permission on `_highestBid`. Call `FHE.allow(_highestBid, address(_token))` first.

- **Short auction windows on slow networks**: On Sepolia, leave enough time for registration, minting, and bidding
  before the auction ends.

- **Using test suite on Sepolia**: The Hardhat tests use the local FHEVM mock. Use Hardhat tasks (not tests) when
  interacting with Sepolia.

## Files

- `contracts/ConfidentialBlindAuction.sol` — Blind auction with encrypted bids and winner selection
- `contracts/ExampleERC7984Token.sol` — Mintable ERC7984 confidential token for bidding
- `deploy/deploy.ts` — Deployment script for both contracts
- `tasks/BlindAuction.ts` — Hardhat tasks for CLI interaction
- `test/BlindAuction.ts` — Test suite using local FHEVM mock

## References

- [Full Documentation](https://docs.zama.ai/fhevm) (see "Blind Auction")
- [ERC7984 Confidential Token Standard](https://eips.ethereum.org/EIPS/eip-7984)
- [Zama FHEVM Docs](https://docs.zama.ai/protocol)
