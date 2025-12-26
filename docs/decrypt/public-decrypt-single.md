---
description: "Public decryption: how to reveal encrypted values to everyone on-chain."
---

# Public Decrypt Single Value

Public decryption reveals an encrypted value to **everyone** — the result becomes publicly visible on-chain. This is used for outcomes that all participants need to see.

## What You Will Learn

- The difference between user and public decryption
- How `FHE.makePubliclyDecryptable` marks a value for public reveal
- How `FHE.checkSignatures` verifies decryption proofs on-chain
- A complete game example (Heads or Tails)

{% hint style="info" %}
**Prerequisite**: Understanding of handles and permissions from [User Decrypt Single Value](user-decrypt-single.md).
{% endhint %}

## User vs Public Decryption

| Aspect | User Decryption | Public Decryption |
|--------|-----------------|-------------------|
| Who sees result | Only the authorized user | Everyone |
| Permission needed | `allowThis` + `allow` | `makePubliclyDecryptable` |
| Result location | Off-chain (user's client) | On-chain (stored in contract) |
| Use case | Private balances, personal data | Game outcomes, auction results |

## The Public Decryption Flow

```mermaid
sequenceDiagram
    participant Contract
    participant Gateway
    participant Anyone as Anyone (Relayer)
    
    Note over Contract: FHE.makePubliclyDecryptable(handle)
    Contract->>Gateway: Handle marked for public decrypt
    Gateway->>Gateway: Wait for threshold signatures
    Gateway-->>Anyone: Decryption proof available
    Anyone->>Contract: recordAndVerifyWinner(proof, clearValue)
    Contract->>Contract: FHE.checkSignatures() verifies
    Contract->>Contract: Store result on-chain
```

## Example: Heads or Tails Game

A simple game where two players bet on a coin flip:

```solidity
contract HeadsOrTails is ZamaEthereumConfig {
    error ZeroAddress();
    error SamePlayer();
    error GameNotRevealed();
    error GameAlreadyRevealed();

    struct Game {
        address headsPlayer;
        address tailsPlayer;
        ebool encryptedHasHeadsWon;  // true = Heads won
        address winner;              // Set after reveal
    }

    uint256 private counter;
    mapping(uint256 => Game) public games;

    event GameCreated(
        uint256 indexed gameId,
        address indexed headsPlayer,
        address indexed tailsPlayer,
        ebool encryptedHasHeadsWon
    );
```

### Starting a Game

```solidity
function headsOrTails(address headsPlayer, address tailsPlayer) external {
    if (headsPlayer == address(0) || tailsPlayer == address(0)) 
        revert ZeroAddress();
    if (headsPlayer == tailsPlayer) 
        revert SamePlayer();

    // Generate encrypted random boolean (true = Heads)
    ebool headsOrTailsResult = FHE.randEbool();

    ++counter;
    uint256 gameId = counter;

    games[gameId] = Game({
        headsPlayer: headsPlayer,
        tailsPlayer: tailsPlayer,
        encryptedHasHeadsWon: headsOrTailsResult,
        winner: address(0)
    });

    // ✅ KEY: Mark for public decryption (NOT allowThis!)
    FHE.makePubliclyDecryptable(headsOrTailsResult);

    emit GameCreated(gameId, headsPlayer, tailsPlayer, headsOrTailsResult);
}
```

{% hint style="warning" %}
**Critical Difference**: 
- `allowThis` = User can request private decryption
- `makePubliclyDecryptable` = Anyone can reveal publicly
{% endhint %}

### Verifying and Recording the Winner

After the Gateway provides the decryption proof, anyone can submit it:

```solidity
function recordAndVerifyWinner(
    uint256 gameId,
    bytes memory abiEncodedClearGameResult,
    bytes memory decryptionProof
) public {
    if (games[gameId].winner != address(0)) 
        revert GameAlreadyRevealed();

    // 1. Build list of handles to verify
    bytes32[] memory cts = new bytes32[](1);
    cts[0] = FHE.toBytes32(games[gameId].encryptedHasHeadsWon);

    // 2. Verify the proof — reverts if invalid!
    FHE.checkSignatures(cts, abiEncodedClearGameResult, decryptionProof);

    // 3. Decode and determine winner
    bool hasHeadsWon = abi.decode(abiEncodedClearGameResult, (bool));
    address winner = hasHeadsWon 
        ? games[gameId].headsPlayer 
        : games[gameId].tailsPlayer;

    // 4. Store result on-chain (now public)
    games[gameId].winner = winner;
}
```

### Understanding `FHE.checkSignatures`

This function is the **verification step** for public decryption:

```solidity
FHE.checkSignatures(
    bytes32[] memory handles,      // List of ciphertext handles
    bytes memory abiEncodedValues, // ABI-encoded clear values
    bytes memory proof             // Decryption proof from Gateway
);
```

| Outcome | Behavior |
|---------|----------|
| Proof valid | Function returns, execution continues |
| Proof invalid | Transaction **reverts** |

{% hint style="info" %}
The order of handles in the array must match the order of values in `abiEncodedValues`.
{% endhint %}

## Quick Start

```bash
npm run create-example decrypt output/decrypt
cd output/decrypt && npm install && npm run compile

# Terminal 1
npx hardhat node

# Terminal 2
npx hardhat deploy --network localhost

# Create a game between Alice and Bob
npx hardhat --network localhost task:create-game \
  --heads 0xAliceAddress \
  --tails 0xBobAddress

# Game created! gameId = 1

# Wait for Gateway to provide proof, then reveal
npx hardhat --network localhost task:reveal-game --gameid 1

# Check winner
npx hardhat --network localhost task:get-winner --gameid 1
# Winner: 0xAliceAddress (Heads won!)
```

## Client-Side: Requesting the Proof

```typescript
async function revealGame(
  contract: HeadsOrTails,
  gameId: number,
  fhevm: FhevmInstance
) {
  // 1. Get the encrypted handle
  const encryptedHandle = await contract.hasHeadsWon(gameId);

  // 2. Request public decryption from Gateway
  const { clearValue, decryptionProof } = await fhevm.publicDecrypt(
    encryptedHandle,
    contract.address
  );

  // 3. Submit proof to contract
  const abiEncodedValue = ethers.AbiCoder.defaultAbiCoder().encode(
    ["bool"],
    [clearValue]
  );

  await contract.recordAndVerifyWinner(
    gameId,
    abiEncodedValue,
    decryptionProof
  );
}
```

## Design Patterns

### When to Use Public Decryption

| ✅ Use For | ❌ Don't Use For |
|-----------|-----------------|
| Game outcomes | User balances |
| Auction winners | Private votes |
| Lottery results | Medical data |
| Verified randomness | Access credentials |

### Who Submits the Proof?

Anyone can submit the proof — it doesn't have to be a player:

```solidity
// recordAndVerifyWinner is public, not restricted
function recordAndVerifyWinner(...) public { // Anyone can call
```

This enables:
- Relayer services
- Automated bots
- Either player
- Third-party observers

## Common Pitfalls

| Pitfall | What Happens | Fix |
|---------|-------------|-----|
| Using `allowThis` instead of `makePubliclyDecryptable` | Public decryption won't work | Use correct function |
| Wrong handle order in array | `checkSignatures` reverts | Match order to ABI encoding |
| Not checking `winner != address(0)` | Winner overwritten | Add guard check |
| Missing ABI encoding | Verification fails | Use `abi.encode()` |

## Exercises

1. **Add betting**: Modify to accept ETH stakes and pay winner
2. **Best of 3**: Create a tournament that requires 2 wins
3. **Timeout**: Add a deadline where game can be cancelled if not revealed

## Next Steps

- [Public Decrypt Multiple Values](public-decrypt-multiple.md) — Verify multiple values at once
