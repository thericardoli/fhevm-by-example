---
description: "Verify and reveal multiple encrypted values in a single proof."
---

# Public Decrypt Multiple Values

When a game or application has multiple encrypted values to reveal, you can verify them all in a single `FHE.checkSignatures` call.

## What You Will Learn

- How to verify multiple handles in one proof
- The critical importance of handle ordering
- A complete dice game example (Highest Die Roll)

{% hint style="info" %}
**Prerequisite**: [Public Decrypt Single Value](public-decrypt-single.md) explains `FHE.makePubliclyDecryptable` and `FHE.checkSignatures`.
{% endhint %}

## Multi-Handle Verification

The key difference from single-value verification:

```solidity
// Single handle
bytes32[] memory cts = new bytes32[](1);
cts[0] = FHE.toBytes32(handle);

// Multiple handles — ORDER MATTERS!
bytes32[] memory cts = new bytes32[](2);
cts[0] = FHE.toBytes32(handleA);  // First
cts[1] = FHE.toBytes32(handleB);  // Second
```

The ABI-encoded values must be in the **same order**:

```solidity
// Must match: (valueA, valueB) for (handleA, handleB)
(uint8 valueA, uint8 valueB) = abi.decode(abiEncodedValues, (uint8, uint8));
```

{% hint style="danger" %}
**Critical**: If handle order doesn't match value order, `FHE.checkSignatures` will **revert**.
{% endhint %}

## Example: Highest Die Roll Game

Two players each roll an encrypted 8-sided die. Highest roll wins.

### Game Structure

```solidity
contract HighestDieRoll is ZamaEthereumConfig {
    struct Game {
        address playerA;
        address playerB;
        euint8 playerAEncryptedDieRoll;
        euint8 playerBEncryptedDieRoll;
        address winner;    // address(0) if draw
        bool revealed;
    }

    uint256 private counter;
    mapping(uint256 => Game) public games;

    event GameCreated(
        uint256 indexed gameId,
        address indexed playerA,
        address indexed playerB,
        euint8 playerAEncryptedDieRoll,
        euint8 playerBEncryptedDieRoll
    );
```

### Creating a Game

```solidity
function highestDieRoll(address playerA, address playerB) external {
    if (playerA == address(0) || playerB == address(0)) 
        revert ZeroAddress();
    if (playerA == playerB) 
        revert SamePlayer();

    // Generate TWO encrypted random values
    euint8 playerADieRoll = FHE.randEuint8();
    euint8 playerBDieRoll = FHE.randEuint8();

    ++counter;
    uint256 gameId = counter;

    games[gameId] = Game({
        playerA: playerA,
        playerB: playerB,
        playerAEncryptedDieRoll: playerADieRoll,
        playerBEncryptedDieRoll: playerBDieRoll,
        winner: address(0),
        revealed: false
    });

    // Mark BOTH for public decryption
    FHE.makePubliclyDecryptable(playerADieRoll);
    FHE.makePubliclyDecryptable(playerBDieRoll);

    emit GameCreated(gameId, playerA, playerB, playerADieRoll, playerBDieRoll);
}
```

### Verifying Multiple Values

```solidity
function recordAndVerifyWinner(
    uint256 gameId,
    bytes memory abiEncodedClearGameResult,
    bytes memory decryptionProof
) public {
    if (games[gameId].revealed) revert GameAlreadyRevealed();

    // 1. Build handles array — ORDER IS CRITICAL!
    bytes32[] memory cts = new bytes32[](2);
    cts[0] = FHE.toBytes32(games[gameId].playerAEncryptedDieRoll);  // First
    cts[1] = FHE.toBytes32(games[gameId].playerBEncryptedDieRoll);  // Second

    // 2. Verify — reverts if proof invalid or order wrong
    FHE.checkSignatures(cts, abiEncodedClearGameResult, decryptionProof);

    // 3. Decode in SAME ORDER as handles
    (uint8 rollA, uint8 rollB) = abi.decode(
        abiEncodedClearGameResult,
        (uint8, uint8)  // (playerA, playerB)
    );

    // 4. Convert to d8 (1-8 range)
    rollA = (rollA % 8) + 1;
    rollB = (rollB % 8) + 1;

    // 5. Determine winner
    address winner;
    if (rollA > rollB) {
        winner = games[gameId].playerA;
    } else if (rollA < rollB) {
        winner = games[gameId].playerB;
    } else {
        winner = address(0);  // Draw
    }

    games[gameId].revealed = true;
    games[gameId].winner = winner;
}
```

## Handle Order Reference

| Handles Array | ABI Encoding | Result |
|---------------|-------------|--------|
| `[A, B]` | `abi.encode(valueA, valueB)` | ✅ Valid |
| `[B, A]` | `abi.encode(valueB, valueA)` | ✅ Valid |
| `[A, B]` | `abi.encode(valueB, valueA)` | ❌ Reverts |
| `[A, B]` | `abi.encode(valueA)` | ❌ Reverts (wrong count) |

## Quick Start

```bash
npm run create-example decrypt output/decrypt
cd output/decrypt && npm install && npm run compile

# Terminal 1
npx hardhat node

# Terminal 2
npx hardhat deploy --network localhost

# Create a dice game
npx hardhat --network localhost task:create-dice-game \
  --playera 0xPlayerAAddress \
  --playerb 0xPlayerBAddress

# Game created! gameId = 1

# Reveal the results
npx hardhat --network localhost task:reveal-dice-game --gameid 1

# Check winner (address(0) means draw)
npx hardhat --network localhost task:dice-winner --gameid 1
```

## Client-Side Implementation

```typescript
async function revealDiceGame(
  contract: HighestDieRoll,
  gameId: number,
  fhevm: FhevmInstance
) {
  // 1. Get both encrypted handles
  const handleA = await contract.getPlayerADieRoll(gameId);
  const handleB = await contract.getPlayerBDieRoll(gameId);

  // 2. Request proof for BOTH handles
  const { clearValues, decryptionProof } = await fhevm.publicDecryptMultiple(
    [handleA, handleB],  // Order matters!
    contract.address
  );

  // 3. ABI encode in SAME order
  const abiEncodedValues = ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint8", "uint8"],
    clearValues  // [valueA, valueB]
  );

  // 4. Submit to contract
  await contract.recordAndVerifyWinner(
    gameId,
    abiEncodedValues,
    decryptionProof
  );
}
```

## Design Considerations

### Single Proof vs Multiple Proofs

| Approach | When to Use |
|----------|-------------|
| Single proof with multiple handles | Values revealed together (game outcome) |
| Multiple separate proofs | Values revealed at different times |

### Gas Costs

```solidity
// More efficient: one call with multiple handles
bytes32[] memory cts = new bytes32[](3);
// ... populate ...
FHE.checkSignatures(cts, encodedValues, proof);

// Less efficient: three separate calls
FHE.checkSignatures(cts1, encodedValue1, proof1);
FHE.checkSignatures(cts2, encodedValue2, proof2);
FHE.checkSignatures(cts3, encodedValue3, proof3);
```

## Common Pitfalls

| Pitfall | Symptom | Solution |
|---------|---------|----------|
| Wrong handle order | `checkSignatures` reverts | Match array order to ABI order |
| Missing handle | `checkSignatures` reverts | Include all handles in proof |
| Different types | Decode fails | Match types exactly |
| Forgot `makePubliclyDecryptable` | No proof available | Call for each handle |

## Exercises

1. **Add scoring**: Track cumulative wins per player address
2. **Tournaments**: Create bracket-style elimination
3. **Minimum bet**: Require both players to stake ETH before rolling

## Summary

Multi-value public decryption follows the same pattern as single value:

1. `FHE.makePubliclyDecryptable` for **each** handle
2. Build `bytes32[]` array with handles **in order**
3. ABI encode values **in same order**
4. `FHE.checkSignatures` verifies everything at once

{% hint style="success" %}
**Congratulations!** You've completed the decrypt tutorials. You now understand both user (private) and public decryption patterns in FHEVM.
{% endhint %}
