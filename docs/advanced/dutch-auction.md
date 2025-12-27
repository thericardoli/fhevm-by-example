# Confidential Dutch Auction

> A descending-price auction where pricing is public but all settlement amounts remain encrypted on-chain.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example confidential-dutch-auction
```

Then run it:

```bash
npm run create-example confidential-dutch-auction ./output/confidential-dutch-auction
cd ./output/confidential-dutch-auction
npm install
npm run compile
npm run test
```

{% endhint %}

{% hint style="info" %}
**Concepts covered:** ERC7984 transfer-and-call, branchless settlement with `FHE.select`,
inventory snapshot + public decrypt verification.
{% endhint %}

## Why this example exists

Dutch auctions are a popular mechanism for on-chain sales (NFT drops, token launches, etc.), where the price starts high
and decreases over time until buyers step in. However, standard implementations expose sensitive information:

- **Purchase amounts**: Competitors can see how much each buyer is acquiring
- **Remaining inventory**: Everyone knows exactly how much supply is left
- **Strategic information**: Large buyers can be front-run or copied

This example demonstrates how to keep the **price curve public** (for transparency) while keeping **all settlement
amounts private** (for confidentiality). Buyers can verify the pricing logic is fair, but no one can see individual
purchase quantities or remaining inventory until the auction closes.

## How Dutch auctions work

In a Dutch auction, the price decreases linearly from a start price to an end price over a fixed duration:

```
Price
  │
  │ startPrice ─────╮
  │                  ╲
  │                   ╲
  │                    ╲
  │                     ╲
  │                      ╲
  │ endPrice ─────────────╲────────
  │
  └─────────────────────────────────► Time
        start              end
```

- At `start`, the price equals `startPrice`
- At `end`, the price equals `endPrice`
- Between `start` and `end`, the price decreases linearly

Buyers can purchase at any time during the auction window. The earlier they buy, the higher the price — but waiting
risks the inventory selling out.

## High-level flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Confidential Dutch Auction                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  1. SETUP                                                                   │
│     └── Seller deploys auction and funds inventory (tokenOut)               │
│                                                                             │
│  2. BUYING (during auction window)                                          │
│     └── Buyer calls tokenIn.confidentialTransferAndCall(auction, amount)    │
│         └── Auction receives encrypted amountIn                             │
│         └── Computes: wantOut = amountIn / price                            │
│         └── Computes: fillOut = min(wantOut, availableOut)                  │
│         └── Computes: refundIn = amountIn - (fillOut * price)               │
│         └── Transfers fillOut (tokenOut) to buyer                           │
│         └── Transfers refundIn (tokenIn) back to buyer                      │
│                                                                             │
│  3. CLOSING (after end timestamp)                                           │
│     └── Anyone calls close()                                                │
│     └── Remaining inventory is snapshotted and made publicly decryptable    │
│                                                                             │
│  4. REVEAL (after close)                                                    │
│     └── Anyone public-decrypts remaining inventory                          │
│     └── Anyone records the clear value on-chain by verifying the proof      │
│                                                                             │
│  5. CLAIM                                                                   │
│     └── Seller claims all tokenIn proceeds                                  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Why branchless settlement matters

In FHE, you cannot branch on encrypted values — the following pattern is **impossible**:

```solidity
// ❌ WRONG: Cannot branch on encrypted condition
if (FHE.decrypt(wantOut <= availableOut)) {
    fillOut = wantOut;
} else {
    fillOut = availableOut;
}
```

Instead, you must use `FHE.select` to compute both branches and select the result based on an encrypted condition:

```solidity
// ✅ CORRECT: Branchless computation using FHE.select
ebool full = FHE.le(wantOut, availableOut);
euint64 fillOut = FHE.select(full, wantOut, availableOut);
```

This computes both `wantOut` and `availableOut` paths, then selects the appropriate result without ever revealing which
branch was taken.

## Key contract mechanics

### Settlement logic

{% code title="contracts/ConfidentialDutchAuction.sol" lineNumbers="true" %}

```solidity
function onConfidentialTransferReceived(
  address operator,
  address from,
  euint64 encryptedAmount,
  bytes calldata data
) external returns (ebool) {
  // Validate caller and auction state
  if (msg.sender != address(_tokenIn)) revert NotTokenIn();
  if ((_flags & 1) != 0) revert AuctionAlreadyClosed();
  if (block.timestamp < _start || block.timestamp + 1 > _end) revert AuctionNotOpen();

  uint64 price = currentPrice();

  // Available inventory is the auction's tokenOut balance
  euint64 availableOut = _tokenOut.confidentialBalanceOf(address(this));

  // wantOut = amountIn / price
  euint64 wantOut = FHE.div(encryptedAmount, price);

  // fillOut = min(wantOut, availableOut)
  ebool full = FHE.le(wantOut, availableOut);
  euint64 fillOut = FHE.select(full, wantOut, availableOut);
  FHE.allowThis(fillOut);

  // spentIn = fillOut * price
  euint64 spentIn = FHE.mul(fillOut, price);
  FHE.allowThis(spentIn);

  // refundIn = max(amountIn - spentIn, 0) (defensive)
  ebool ok = FHE.le(spentIn, encryptedAmount);
  euint64 refundIn = FHE.select(ok, FHE.sub(encryptedAmount, spentIn), FHE.asEuint64(0));
  FHE.allowThis(refundIn);

  // Deliver tokenOut to buyer
  FHE.allow(fillOut, address(_tokenOut));
  _tokenOut.confidentialTransfer(from, fillOut);

  // Refund unused tokenIn
  FHE.allow(refundIn, address(_tokenIn));
  _tokenIn.confidentialTransfer(from, refundIn);

  emit Bought(from, price, encryptedAmount, fillOut, refundIn);
  return FHE.asEbool(true);
}
```

{% endcode %}

### Public decrypt flow

After the auction closes, the remaining inventory can be publicly revealed:

{% code title="contracts/ConfidentialDutchAuction.sol" lineNumbers="true" %}

```solidity
function close() external {
  if ((_flags & 1) != 0) revert AuctionAlreadyClosed();
  if (block.timestamp < _end) revert AuctionNotClosed();

  _flags |= 1;

  // Snapshot remaining inventory and make it publicly decryptable
  _remainingOutAtClose = _tokenOut.confidentialBalanceOf(address(this));
  FHE.makePubliclyDecryptable(_remainingOutAtClose);

  emit Closed(_remainingOutAtClose);
}

function recordAndVerifyRemainingOut(bytes calldata abiEncodedClearRemaining, bytes calldata decryptionProof) external {
  if ((_flags & 1) == 0) revert AuctionNotClosed();
  if ((_flags & 4) != 0) revert RemainingAlreadyRecorded();

  // Verify the KMS proof on-chain
  bytes32[] memory handles = new bytes32[](1);
  handles[0] = euint64.unwrap(_remainingOutAtClose);
  FHE.checkSignatures(handles, abiEncodedClearRemaining, decryptionProof);

  // Record the verified clear value
  _remainingOutClear = abi.decode(abiEncodedClearRemaining, (uint64));
  _flags |= 4;

  emit RemainingRecorded(_remainingOutClear);
}
```

{% endcode %}

{% hint style="info" %}
**Public decrypt** allows anyone to decrypt a value and verify the result on-chain. This is
different from **user decrypt**, where only authorized addresses can decrypt.
{% endhint %}

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags ConfidentialDutchAuction

# Interact
npx hardhat --network localhost confidential-dutch-auction:addresses # Print auction + token addresses
npx hardhat --network localhost confidential-dutch-auction:signers --count 5 # Print signer addresses by index
npx hardhat --network localhost confidential-dutch-auction:fund --tosigner 1 --amount 0.02 # Fund signer with ETH for gas
npx hardhat --network localhost confidential-dutch-auction:fund-inventory --amount 1000 # Mint tokenOut inventory (deployer-only)
npx hardhat --network localhost confidential-dutch-auction:mint-in --to <BUYER_ADDR> --amount 100 # Mint tokenIn to buyer (deployer-only)
npx hardhat --network localhost confidential-dutch-auction:buy --signer 1 --amountin 20 # Buy via encrypted transfer-and-call
npx hardhat --network localhost confidential-dutch-auction:close # Close auction (auto-advances time on localhost)
npx hardhat --network localhost confidential-dutch-auction:reveal-remaining # Public-decrypt remaining inventory, print proof
npx hardhat --network localhost confidential-dutch-auction:record-remaining --abi <ABI> --proof <PROOF> # Verify proof and record clear value
npx hardhat --network localhost confidential-dutch-auction:claim-proceeds # Seller claims proceeds after close
npx hardhat --network localhost confidential-dutch-auction:decrypt-balance --token <TOKEN_ADDR> --account <ACCOUNT> # Debug decrypt ERC7984 balance
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags ConfidentialDutchAuction

# Interact
npx hardhat --network sepolia confidential-dutch-auction:addresses # Print auction + token addresses
npx hardhat --network sepolia confidential-dutch-auction:signers --count 5 # Print signer addresses by index
npx hardhat --network sepolia confidential-dutch-auction:fund --tosigner 1 --amount 0.02 # Fund signer with ETH for gas
npx hardhat --network sepolia confidential-dutch-auction:fund-inventory --amount 1000 # Mint tokenOut inventory (deployer-only)
npx hardhat --network sepolia confidential-dutch-auction:mint-in --to <BUYER_ADDR> --amount 100 # Mint tokenIn to buyer (deployer-only)
npx hardhat --network sepolia confidential-dutch-auction:buy --signer 1 --amountin 20 # Buy via encrypted transfer-and-call
npx hardhat --network sepolia confidential-dutch-auction:close # Close auction (after end time)
npx hardhat --network sepolia confidential-dutch-auction:reveal-remaining # Public-decrypt remaining inventory, print proof
npx hardhat --network sepolia confidential-dutch-auction:record-remaining --abi <ABI> --proof <PROOF> # Verify proof and record clear value
npx hardhat --network sepolia confidential-dutch-auction:claim-proceeds # Seller claims proceeds after close
npx hardhat --network sepolia confidential-dutch-auction:decrypt-balance --token <TOKEN_ADDR> --account <ACCOUNT> # Debug decrypt ERC7984 balance
```

{% endtab %} {% endtabs %}

{% hint style="warning" %}
**Sepolia ETH required**

Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from [Sepolia Faucet](https://sepoliafaucet.com/).
{% endhint %}

## Understanding the settlement math

| Variable   | Formula                                     | Description                               |
| ---------- | ------------------------------------------- | ----------------------------------------- |
| `price`    | `startPrice - (elapsed * delta / duration)` | Current price (tokenIn per tokenOut)      |
| `wantOut`  | `floor(amountIn / price)`                   | How many tokenOut the buyer wants         |
| `fillOut`  | `min(wantOut, availableOut)`                | How many tokenOut the buyer actually gets |
| `spentIn`  | `fillOut * price`                           | How much tokenIn is actually spent        |
| `refundIn` | `amountIn - spentIn`                        | How much tokenIn is refunded              |

{% hint style="warning" %}
**Integer division rounding**

Because `wantOut = floor(amountIn / price)`, buyers may receive a small refund if `amountIn` is not evenly divisible by
the current price. For example, if `price = 3` and `amountIn = 10`, then `wantOut = 3`, `spentIn = 9`, and
`refundIn = 1`.
{% endhint %}

## Anti-patterns and common mistakes

{% hint style="danger" %}
**Not funding inventory**

The auction can only sell what it holds. If you forget to call `fund-inventory`, all buys will result in zero fills (and
full refunds).

```bash
# ❌ Forgot to fund inventory — all buys return refunds
npx hardhat --network localhost confidential-dutch-auction:buy --signer 1 --amountin 100

# ✅ Fund inventory first
npx hardhat --network localhost confidential-dutch-auction:fund-inventory --amount 1000
npx hardhat --network localhost confidential-dutch-auction:buy --signer 1 --amountin 100
```

{% endhint %}

{% hint style="danger" %}
**Wrong payment token**

The auction only accepts tokenIn via `confidentialTransferAndCall`. Attempting to send any other token (including
tokenOut) will revert with `NotTokenIn()`.
{% endhint %}

{% hint style="danger" %}
**Hardhat CLI flags must be lowercase**

Hardhat normalizes task argument names to lowercase. Use `--amountin`, not `--amountIn`.

```bash
# ❌ Wrong
npx hardhat --network localhost confidential-dutch-auction:buy --amountIn 20

# ✅ Correct
npx hardhat --network localhost confidential-dutch-auction:buy --amountin 20
```

{% endhint %}

## Comparison: standard vs confidential Dutch auction

| Aspect              | Standard Dutch Auction    | Confidential Dutch Auction                    |
| ------------------- | ------------------------- | --------------------------------------------- |
| Price curve         | Public                    | Public                                        |
| Purchase amounts    | Public (visible on-chain) | Encrypted (only buyer knows)                  |
| Remaining inventory | Public (visible on-chain) | Encrypted until close, then publicly revealed |
| Settlement logic    | Simple arithmetic         | FHE operations + `FHE.select`                 |
| Front-running risk  | High (amounts visible)    | Low (amounts encrypted)                       |
| Gas cost            | Lower                     | Higher (FHE operations)                       |

## Next steps

- [Blind Auction](blind-auction.md) — A sealed-bid auction where bids remain encrypted until reveal
- [Public Decrypt](../learn/decryption/public-decrypt-single.md) — Deep dive into public decryption mechanics
- [Permission System (ACL)](../learn/permissions/README.md) — Understanding `FHE.allow` and `FHE.allowThis`
- [ERC7984 Basic](../confidential-contracts/erc7984-basic.md) — The confidential token standard used in this example
