# Dutch Auction

> Descending-price auction where pricing is public but settlement (amounts and inventory) stays encrypted on-chain.

{% hint style="info" %}
**Concepts covered:** ERC7984 transfer-and-call, `FHE.select` settlement logic, inventory snapshot + public decrypt.
{% endhint %}

## Why this example exists

Dutch auctions are common for on-chain sales, but amounts can be sensitive:

- you may want to hide how much each buyer is purchasing,
- you may want to hide remaining inventory until after close,
- while still keeping the pricing logic transparent.

This example keeps the **price curve clear** and the **settlement private**.

## High-level flow

1. Seller deploys the auction and funds inventory (`tokenOut`).
2. Buyers purchase by transferring encrypted `tokenIn` using ERC7984 `confidentialTransferAndCall`.
3. The auction computes:
   - `wantOut = amountIn / price`
   - `fillOut = min(wantOut, availableOut)`
   - `refundIn = amountIn - fillOut * price`
4. After the end time, anyone can close the auction.
5. The auction snapshots remaining inventory and makes it publicly decryptable.
6. Anyone can reveal the remaining inventory and record it on-chain by verifying the proof.
7. Seller claims proceeds (`tokenIn`).

{% hint style="warning" %}
Because `wantOut = floor(amountIn / price)`, you may see a small refund due to integer division rounding.
{% endhint %}

## Key contract mechanics

{% code title="contracts/ConfidentialDutchAuction.sol" lineNumbers="true" %}
```solidity
// Settlement (simplified)
euint64 wantOut = FHE.div(encryptedAmount, price);
ebool full = FHE.le(wantOut, availableOut);
euint64 fillOut = FHE.select(full, wantOut, availableOut);

euint64 spentIn = FHE.mul(fillOut, price);
ebool ok = FHE.le(spentIn, encryptedAmount);
euint64 refundIn = FHE.select(ok, FHE.sub(encryptedAmount, spentIn), FHE.asEuint64(0));
```
{% endcode %}

After close:

- `FHE.makePubliclyDecryptable(_remainingOutAtClose)` enables public decrypt.
- `recordAndVerifyRemainingOut(...)` verifies the proof and stores the clear remaining inventory.

## Deploy

{% tabs %}
{% tab title="Localhost" %}
```bash
# Terminal 1
npm run chain

# Terminal 2
npx hardhat --network localhost deploy --tags ConfidentialDutchAuction
```
{% endtab %}

{% tab title="Sepolia" %}
```bash
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

npx hardhat --network sepolia deploy --tags ConfidentialDutchAuction
```
{% endtab %}
{% endtabs %}

## Interact (tasks)

```bash
npx hardhat --network localhost confidential-dutch-auction:addresses
npx hardhat --network localhost confidential-dutch-auction:signers --count 3

# Fund inventory + mint tokenIn to buyer
npx hardhat --network localhost confidential-dutch-auction:fund-inventory --amount 1000
npx hardhat --network localhost confidential-dutch-auction:mint-in --to <SIGNER_1_ADDR> --amount 100

# Buy (encrypted)
npx hardhat --network localhost confidential-dutch-auction:buy --signer 1 --amountin 20

# Close and reveal remaining inventory
npx hardhat --network localhost confidential-dutch-auction:close
npx hardhat --network localhost confidential-dutch-auction:reveal-remaining
npx hardhat --network localhost confidential-dutch-auction:record-remaining --abi <ABI> --proof <PROOF>
```

## Anti-patterns & pitfalls

- **Not funding inventory**: fills are limited by the auction’s `tokenOut` balance.
- **Wrong payment token**: `onConfidentialTransferReceived` reverts if called by the wrong token.
- **Hardhat CLI flags must be lowercase**: `--amountin`, not `--amountIn`.

## Next steps

- [Blind Auction](blind-auction.md)
- [Public Decrypt](../learn/decryption/public-decrypt-single.md)
- [Permission System (ACL)](../learn/permissions/README.md)

