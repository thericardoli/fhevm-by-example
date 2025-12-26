# Blind Auction

> Sealed-bid auction where bids stay encrypted on-chain, the winner is selected homomorphically, and only the winner
> identity is publicly revealed.

{% hint style="info" %}
**Concepts covered:** encrypted comparisons, `FHE.select`, ERC7984 transfer-and-call, public decrypt + proof verification.
{% endhint %}

## Why this example exists

Blind auctions need two properties that are usually in tension:

- **Privacy during bidding** (so bidders don’t front-run each other)
- **Public verifiability** (so anyone can audit the winner selection)

With FHEVM, bids can remain confidential while still allowing on-chain winner computation.

## High-level flow

1. **Register** bidders (public).
2. **Bid** by transferring confidential tokens to the auction using ERC7984 `confidentialTransferAndCall`.
3. Auction updates an encrypted `(highestBid, winnerIdEnc)` using `FHE.gt` and `FHE.select`.
4. **Close** after the end time, and make `winnerIdEnc` publicly decryptable.
5. Anyone can **reveal** the winner id off-chain, then **record** it on-chain by verifying the proof.
6. **Settle**: seller claims proceeds, losers claim refunds (winner refund is 0).

{% hint style="warning" %}
**Key constraint:** you cannot homomorphically select an `address`.

Instead, select an encrypted `uint32` bidder id (`winnerIdEnc`), then reveal it after close.
{% endhint %}

## Key contract mechanics

{% code title="contracts/ConfidentialBlindAuction.sol" lineNumbers="true" %}
```solidity
// Winner selection (simplified)
ebool isGreater = FHE.gt(encryptedAmount, _highestBid);
_highestBid = FHE.select(isGreater, encryptedAmount, _highestBid);
_winnerIdEnc = FHE.select(isGreater, FHE.asEuint32(bidderId), _winnerIdEnc);
FHE.allowThis(_highestBid);
FHE.allowThis(_winnerIdEnc);
```
{% endcode %}

After close:

- `FHE.makePubliclyDecryptable(_winnerIdEnc)` allows anyone to produce a public decrypt proof.
- `recordAndVerifyWinner(...)` verifies the proof via `FHE.checkSignatures` and records the clear winner address.

## Deploy

{% tabs %}
{% tab title="Localhost" %}
```bash
# Terminal 1
npm run chain

# Terminal 2
npx hardhat --network localhost deploy --tags BlindAuction
```
{% endtab %}

{% tab title="Sepolia" %}
```bash
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

npx hardhat --network sepolia deploy --tags BlindAuction
```
{% endtab %}
{% endtabs %}

## Interact (tasks)

{% tabs %}
{% tab title="Localhost" %}
```bash
npx hardhat --network localhost blind-auction:addresses
npx hardhat --network localhost blind-auction:signers --count 4

# Register + fund bidders
npx hardhat --network localhost blind-auction:register --signer 1
npx hardhat --network localhost blind-auction:register --signer 2

npx hardhat --network localhost blind-auction:mint --to <SIGNER_1_ADDR> --amount 100
npx hardhat --network localhost blind-auction:mint --to <SIGNER_2_ADDR> --amount 100

# Place bids
npx hardhat --network localhost blind-auction:bid --signer 1 --amount 10
npx hardhat --network localhost blind-auction:bid --signer 2 --amount 42

# Close (auto-warps time on localhost)
npx hardhat --network localhost blind-auction:close

# Reveal + record winner
npx hardhat --network localhost blind-auction:reveal-winner
npx hardhat --network localhost blind-auction:record-winner --abi <ABI> --proof <PROOF>

# Settle
npx hardhat --network localhost blind-auction:claim-proceeds
npx hardhat --network localhost blind-auction:claim-refund --signer 1
```
{% endtab %}

{% tab title="Sepolia" %}
```bash
npx hardhat --network sepolia blind-auction:signers --count 4
npx hardhat --network sepolia blind-auction:fund --tosigner 1 --amount 0.02

npx hardhat --network sepolia blind-auction:register --signer 1
npx hardhat --network sepolia blind-auction:mint --to <SIGNER_1_ADDR> --amount 100
npx hardhat --network sepolia blind-auction:bid --signer 1 --amount 42
```
{% endtab %}
{% endtabs %}

## Anti-patterns & pitfalls

- **Selecting an `address` with `FHE.select`**: select an encrypted id instead.
- **Short auction windows**: keep the window long enough to run the full flow (especially on slower networks).
- **Forgetting registration**: bids revert if the bidder id isn’t set.

## Next steps

- [Dutch Auction](dutch-auction.md)
- [Permission System (ACL)](../learn/permissions/README.md)
- [Decryption](../learn/decryption/README.md)

