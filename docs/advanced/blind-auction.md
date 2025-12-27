# Blind Auction

> A confidential sealed-bid auction where bids remain encrypted on-chain, the highest bid is computed homomorphically,
> and only the winner identity is publicly revealed.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example blind-auction
```

Then run it:

```bash
npm run create-example blind-auction ./output/blind-auction
cd ./output/blind-auction
npm install
npm run compile
npm run test
```

{% endhint %}

{% hint style="info" %}
**Concepts covered:** encrypted comparisons (`FHE.gt`), conditional selection (`FHE.select`),
ERC7984 transfer-and-call, public decryption with on-chain proof verification (`FHE.checkSignatures`).
{% endhint %}

## Why this example exists

Traditional sealed-bid auctions face a fundamental tension:

| Property             | Traditional approach                | Problem                             |
| -------------------- | ----------------------------------- | ----------------------------------- |
| **Privacy**          | Submit encrypted bids off-chain     | Auctioneer sees bids before reveal  |
| **Verifiability**    | Reveal all bids publicly            | Enables front-running and collusion |
| **Trustless winner** | Trusted third party computes winner | Single point of trust               |

With FHEVM, you get all three:

- Bids stay encrypted on-chain (privacy)
- Anyone can verify the winner selection logic (verifiability)
- No trusted party needed (trustless)

## How it works

### Auction lifecycle

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Blind Auction Flow                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  1. SETUP                                                               │
│     └── Deploy auction with token, seller, start/end timestamps         │
│                                                                         │
│  2. REGISTRATION                                                        │
│     └── Bidders call register() → get unique bidderId (uint32)          │
│                                                                         │
│  3. BIDDING (between start and end)                                     │
│     └── Bidders call token.confidentialTransferAndCall(auction, ...)    │
│         └── Auction receives encrypted amount via hook                  │
│         └── Updates (highestBid, winnerIdEnc) using FHE.select          │
│                                                                         │
│  4. CLOSE (after end timestamp)                                         │
│     └── Anyone calls close()                                            │
│     └── winnerIdEnc becomes publicly decryptable                        │
│                                                                         │
│  5. REVEAL                                                              │
│     └── Anyone can decrypt winnerIdEnc off-chain                        │
│     └── Submit proof to recordAndVerifyWinner() → records winner addr   │
│                                                                         │
│  6. SETTLEMENT                                                          │
│     └── Seller calls claimProceeds() → receives highestBid              │
│     └── Losers call claimRefund() → get their bid back                  │
│     └── Winner's refund is 0 (already paid via highest bid)             │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### Why encrypted winner ID, not address?

{% hint style="warning" %}
**Key constraint:** FHEVM only supports encrypted integer types (`euint8`, `euint16`,
`euint32`, `euint64`). You cannot create an encrypted `address` or use `FHE.select` on addresses.
{% endhint %}

The solution:

1. Assign each bidder a `uint32` id on registration
2. Select the winner as an encrypted `euint32` (not an address)
3. After close, reveal the winner id and look up the corresponding address

## Code walkthrough

### Winner selection logic

The core of the auction is updating the highest bid and winner id when a new bid arrives:

{% code title="contracts/ConfidentialBlindAuction.sol" lineNumbers="true" %}

```solidity
function onConfidentialTransferReceived(
  address operator,
  address from,
  euint64 encryptedAmount,
  bytes calldata data
) external returns (ebool) {
  // ... validation checks ...

  uint32 bidderId = _bidderIdOf[from];

  if (_bidCount == 1) {
    // First bid: no comparison needed
    _highestBid = encryptedAmount;
    _winnerIdEnc = FHE.asEuint32(bidderId);
  } else {
    // Compare new bid with current highest
    ebool isGreater = FHE.gt(encryptedAmount, _highestBid);

    // Conditionally update both values
    _highestBid = FHE.select(isGreater, encryptedAmount, _highestBid);
    _winnerIdEnc = FHE.select(isGreater, FHE.asEuint32(bidderId), _winnerIdEnc);
  }

  // Grant contract permission on new handles
  FHE.allowThis(_highestBid);
  FHE.allowThis(_winnerIdEnc);

  // ... emit event, return acceptance ...
}
```

{% endcode %}

{% hint style="info" %}
**Why the first-bid branch?** When there's only one bid, we skip the comparison. This is safe
because the branch condition (`_bidCount == 1`) is public—it doesn't leak any secret information.
{% endhint %}

### Public decryption and proof verification

After the auction closes, the winner id is revealed in two steps:

**Step 1: Make the handle publicly decryptable**

{% code title="contracts/ConfidentialBlindAuction.sol" %}

```solidity
function close() external {
  // ... validation ...
  _flags |= 1; // Mark as closed
  FHE.makePubliclyDecryptable(_winnerIdEnc);
  emit Closed(_winnerIdEnc, _highestBid);
}
```

{% endcode %}

**Step 2: Verify the decryption proof on-chain**

{% code title="contracts/ConfidentialBlindAuction.sol" %}

```solidity
function recordAndVerifyWinner(bytes calldata abiEncodedClearWinnerId, bytes calldata decryptionProof) external {
  // ... validation ...

  // Verify the KMS proof matches the encrypted handle
  bytes32[] memory handles = new bytes32[](1);
  handles[0] = euint32.unwrap(_winnerIdEnc);
  FHE.checkSignatures(handles, abiEncodedClearWinnerId, decryptionProof);

  // Decode and store the winner
  uint32 clearWinnerId = abi.decode(abiEncodedClearWinnerId, (uint32));
  _winner = _bidderOfId[clearWinnerId].bidder;
  _flags |= 2;

  emit WinnerRecorded(_winner, clearWinnerId);
}
```

{% endcode %}

{% hint style="success" %}
**Trustless verification:** Anyone can call `recordAndVerifyWinner` with the proof. If the
proof is invalid or doesn't match the handle, `FHE.checkSignatures` reverts.
{% endhint %}

### Cross-contract token transfers

When the seller claims proceeds, the auction transfers encrypted tokens:

{% code title="contracts/ConfidentialBlindAuction.sol" %}

```solidity
function claimProceeds() external returns (euint64 paid) {
  // ... validation ...

  // The token contract needs permission to consume this handle
  FHE.allow(_highestBid, address(_token));
  paid = _token.confidentialTransfer(_seller, _highestBid);
}
```

{% endcode %}

{% hint style="danger" %}
**Common mistake:** Forgetting `FHE.allow(_highestBid, address(_token))` before calling
`confidentialTransfer`. Without this, the token contract cannot read the encrypted amount, and the transfer reverts.
{% endhint %}

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags BlindAuction

# Interact
npx hardhat --network localhost blind-auction:addresses
npx hardhat --network localhost blind-auction:signers --count 4
npx hardhat --network localhost blind-auction:fund --tosigner 1 --amount 0.02
npx hardhat --network localhost blind-auction:register --signer 1
npx hardhat --network localhost blind-auction:register --signer 2
npx hardhat --network localhost blind-auction:mint --to <SIGNER_1_ADDR> --amount 100
npx hardhat --network localhost blind-auction:mint --to <SIGNER_2_ADDR> --amount 100
npx hardhat --network localhost blind-auction:bid --signer 1 --amount 10
npx hardhat --network localhost blind-auction:bid --signer 2 --amount 42
npx hardhat --network localhost blind-auction:close
npx hardhat --network localhost blind-auction:reveal-winner
npx hardhat --network localhost blind-auction:record-winner --abi <ABI> --proof <PROOF>
npx hardhat --network localhost blind-auction:winner
npx hardhat --network localhost blind-auction:claim-proceeds
npx hardhat --network localhost blind-auction:claim-refund --signer 1
npx hardhat --network localhost blind-auction:decrypt-balance --account <SIGNER_1_ADDR> --signer 1
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags BlindAuction
AUCTION_DURATION_SECONDS=900 npx hardhat --network sepolia deploy --tags BlindAuction

# Interact
npx hardhat --network sepolia blind-auction:addresses
npx hardhat --network sepolia blind-auction:signers --count 4
npx hardhat --network sepolia blind-auction:fund --tosigner 1 --amount 0.02
npx hardhat --network sepolia blind-auction:register --signer 1
npx hardhat --network sepolia blind-auction:mint --to <SIGNER_1_ADDR> --amount 100
npx hardhat --network sepolia blind-auction:bid --signer 1 --amount 42
npx hardhat --network sepolia blind-auction:close
npx hardhat --network sepolia blind-auction:reveal-winner
npx hardhat --network sepolia blind-auction:record-winner --abi <ABI> --proof <PROOF>
npx hardhat --network sepolia blind-auction:winner
npx hardhat --network sepolia blind-auction:claim-proceeds
npx hardhat --network sepolia blind-auction:claim-refund --signer 1
npx hardhat --network sepolia blind-auction:decrypt-balance --account <SIGNER_1_ADDR> --signer 1
```

{% endtab %} {% endtabs %}

{% hint style="warning" %}
**Sepolia ETH required**

Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from [Sepolia Faucet](https://sepoliafaucet.com/).
{% endhint %}

## Comparison: Traditional vs FHE Auction

{% tabs %} {% tab title="Traditional Auction" %}

```solidity
contract Auction {
  uint256 public highestBid;
  address public winner;

  function bid() external payable {
    require(msg.value > highestBid, "Bid too low");
    // Problem: Everyone sees highestBid and can front-run
    highestBid = msg.value;
    winner = msg.sender;
  }
}
```

{% endtab %}

{% tab title="FHE Blind Auction" %}

```solidity
contract ConfidentialBlindAuction {
    euint64 private _highestBid;      // Encrypted - nobody sees it
    euint32 private _winnerIdEnc;     // Encrypted - nobody sees it

    function onConfidentialTransferReceived(..., euint64 encryptedAmount, ...) {
        ebool isGreater = FHE.gt(encryptedAmount, _highestBid);
        // No front-running: comparison happens on encrypted values
        _highestBid = FHE.select(isGreater, encryptedAmount, _highestBid);
        _winnerIdEnc = FHE.select(isGreater, FHE.asEuint32(bidderId), _winnerIdEnc);
    }
}
```

{% endtab %} {% endtabs %}

## Anti-patterns and common mistakes

{% hint style="danger" %}
**Mistake: Trying to select an `address` with `FHE.select`**

```solidity
// ❌ Won't compile: address is not an encrypted type
_winner = FHE.select(isGreater, msg.sender, _winner);

// ✅ Correct: select an encrypted id, reveal later
_winnerIdEnc = FHE.select(isGreater, FHE.asEuint32(bidderId), _winnerIdEnc);
```

{% endhint %}

{% hint style="danger" %}
**Mistake: Forgetting cross-contract permission**

```solidity
// ❌ Reverts: token can't read _highestBid
_token.confidentialTransfer(_seller, _highestBid);

// ✅ Correct: grant permission first
FHE.allow(_highestBid, address(_token));
_token.confidentialTransfer(_seller, _highestBid);
```

{% endhint %}

{% hint style="danger" %}
**Mistake: Forgetting to register before bidding**

The auction assigns unique ids on registration. Without registration, `_bidderIdOf[from]` returns 0, which triggers
`NotRegistered`.
{% endhint %}

{% hint style="warning" %}
**Pitfall: Short auction windows**

On slower networks like Sepolia, transactions take time. If the auction window is too short, you might not complete
registration, minting, and bidding before it ends.

Use `AUCTION_DURATION_SECONDS=900` (15 min) or longer for Sepolia.
{% endhint %}

## Available tasks

| Task                            | Parameters                        | Description                          |
| ------------------------------- | --------------------------------- | ------------------------------------ |
| `blind-auction:addresses`       | —                                 | Print token and auction addresses    |
| `blind-auction:signers`         | `--count <n>`                     | Print signer addresses               |
| `blind-auction:fund`            | `--to <addr>` / `--tosigner <i>`  | Send ETH for gas (Sepolia helper)    |
| `blind-auction:register`        | `--signer <i>`                    | Register as a bidder                 |
| `blind-auction:mint`            | `--to <addr> --amount <uint64>`   | Mint bid tokens (deployer-only)      |
| `blind-auction:bid`             | `--signer <i> --amount <uint64>`  | Place an encrypted bid               |
| `blind-auction:close`           | `--signer <i>`                    | Close the auction                    |
| `blind-auction:reveal-winner`   | —                                 | Public-decrypt winnerId, print proof |
| `blind-auction:record-winner`   | `--abi <hex> --proof <hex>`       | Verify proof on-chain, record winner |
| `blind-auction:winner`          | —                                 | Print recorded winner address        |
| `blind-auction:claim-proceeds`  | `--signer <i>`                    | Seller claims highest bid            |
| `blind-auction:claim-refund`    | `--signer <i>`                    | Bidder claims refund (losers only)   |
| `blind-auction:decrypt-balance` | `[--token <addr>] [--signer <i>]` | Debug: user-decrypt a balance        |

## Next steps

- [Dutch Auction](dutch-auction.md) — Descending price auction with FHE
- [Confidential Voting](confidential-voting.md) — Another use of encrypted selection
- [Permission System](../learn/permissions/README.md) — Deep dive into `allowThis`, `allow`, `allowTransient`
- [Decryption](../learn/decryption/README.md) — User vs public decryption patterns
