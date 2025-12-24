# Public Decrypt Multiple Values: Batch Decryption with Ordered Proofs

## Overview

This example extends [Public Decrypt Single Value](fhe-public-decrypt-single-value.md) to demonstrate decrypting
**multiple encrypted values** in a single public decryption request. When revealing multiple values, the order of
handles and clear values must match exactly—this is enforced cryptographically.

This example implements a **Highest Die Roll** game where two players each roll an encrypted 8-sided die, and the
results are revealed together to determine the winner.

Batch public decryption is important for:

- **Fairness**: Reveal all relevant values atomically (e.g., both players' rolls at once)
- **Efficiency**: One proof covers multiple values, reducing verification overhead
- **Consistency**: Ensures related values are revealed together or not at all

{% hint style="info" %} 
**What you'll learn:**
- How to decrypt multiple values with `fhevm.publicDecrypt([handle1, handle2, ...])`
- Why handle order in `cts[]` must match the order used when requesting decryption
- How `FHE.checkSignatures()` verifies multiple ciphertext-cleartext pairs
- The security implications of order mismatches 
{% endhint %}

## Quickstart

### 1. Generate a Standalone Repository

From the generator repo root:

```bash
npm run create-example decrypt output/decrypt
```

### 2. Install, Compile, and Test

```bash
cd output/decrypt
npm install
npm run compile
npm run test
```

Expected output:

```text
  HighestDieRoll
    ✓ decryption should succeed
    ✓ decryption should fail when ABI-encoding is wrongly ordered
```

---

## Contract Walkthrough

### Game Structure

```solidity
struct Game {
    address playerA;
    address playerB;
    euint8 playerAEncryptedDieRoll;    // Player A's encrypted roll
    euint8 playerBEncryptedDieRoll;    // Player B's encrypted roll
    address winner;                     // address(0) if draw
    bool revealed;
}

mapping(uint256 gameId => Game game) public games;
```

Unlike the single-value example, this game stores **two** encrypted values per game.

### Starting a Game

```solidity
function highestDieRoll(address playerA, address playerB) external {
  if (playerA == address(0) || playerB == address(0)) revert ZeroAddress();
  if (playerA == playerB) revert SamePlayer();

  // Generate two independent encrypted random values
  euint8 playerAEncryptedDieRoll = FHE.randEuint8();
  euint8 playerBEncryptedDieRoll = FHE.randEuint8();

  ++counter;
  uint256 gameId = counter;

  games[gameId] = Game({
    playerA: playerA,
    playerB: playerB,
    playerAEncryptedDieRoll: playerAEncryptedDieRoll,
    playerBEncryptedDieRoll: playerBEncryptedDieRoll,
    winner: address(0),
    revealed: false
  });

  // Mark BOTH values for public decryption
  FHE.makePubliclyDecryptable(playerAEncryptedDieRoll);
  FHE.makePubliclyDecryptable(playerBEncryptedDieRoll);

  emit GameCreated(gameId, playerA, playerB, playerAEncryptedDieRoll, playerBEncryptedDieRoll);
}
```

**Key differences from single value:**

1. Two `FHE.randEuint8()` calls generate independent random values
2. Both values must be marked with `FHE.makePubliclyDecryptable()`
3. The event includes both encrypted handles

### Verifying Multiple Values

```solidity
function recordAndVerifyWinner(
  uint256 gameId,
  bytes memory abiEncodedClearGameResult,
  bytes memory decryptionProof
) public {
  if (games[gameId].revealed) revert GameAlreadyRevealed();

  // Build the list of handles IN THE CORRECT ORDER
  bytes32[] memory cts = new bytes32[](2);
  cts[0] = FHE.toBytes32(games[gameId].playerAEncryptedDieRoll); // First
  cts[1] = FHE.toBytes32(games[gameId].playerBEncryptedDieRoll); // Second

  // Verify - reverts if proof doesn't match handles + clear values
  FHE.checkSignatures(cts, abiEncodedClearGameResult, decryptionProof);

  // Decode both values
  (uint8 decodedClearPlayerADieRoll, uint8 decodedClearPlayerBDieRoll) = abi.decode(
    abiEncodedClearGameResult,
    (uint8, uint8)
  );

  // Convert to 8-sided die (1-8)
  decodedClearPlayerADieRoll = (decodedClearPlayerADieRoll % 8) + 1;
  decodedClearPlayerBDieRoll = (decodedClearPlayerBDieRoll % 8) + 1;

  // Determine winner
  address winner;
  if (decodedClearPlayerADieRoll > decodedClearPlayerBDieRoll) {
    winner = games[gameId].playerA;
  } else if (decodedClearPlayerADieRoll < decodedClearPlayerBDieRoll) {
    winner = games[gameId].playerB;
  } else {
    winner = address(0); // Draw
  }

  games[gameId].revealed = true;
  games[gameId].winner = winner;
}
```

{% hint style="danger" %} **Critical: Order must match!**

The order of handles in `cts[]` must exactly match:

1. The order you passed to `fhevm.publicDecrypt()`
2. The order of values in `abiEncodedClearGameResult`

If order (A, B) was used for decryption, the contract must verify with order (A, B). {% endhint %}

---

## Tests Walkthrough

### Success Case: Correct Order

```typescript
it("decryption should succeed", async function () {
  // Start game
  const tx = await contract.connect(signers.owner).highestDieRoll(playerA, playerB);
  const gameCreatedEvent = parseGameCreatedEvent(await tx.wait());

  const gameId = gameCreatedEvent.gameId;
  const playerADiceRoll = gameCreatedEvent.playerAEncryptedDiceRoll;
  const playerBDiceRoll = gameCreatedEvent.playerBEncryptedDiceRoll;

  // Request decryption in order (A, B)
  const publicDecryptResults = await fhevm.publicDecrypt([playerADiceRoll, playerBDiceRoll]);

  const abiEncodedClearGameResult = publicDecryptResults.abiEncodedClearValues;
  const decryptionProof = publicDecryptResults.decryptionProof;

  // Access individual clear values
  const clearValueA = publicDecryptResults.clearValues[playerADiceRoll];
  const clearValueB = publicDecryptResults.clearValues[playerBDiceRoll];

  // Convert to die rolls (1-8)
  const a = (Number(clearValueA) % 8) + 1;
  const b = (Number(clearValueB) % 8) + 1;

  // Submit proof to contract
  await contract.recordAndVerifyWinner(gameId, abiEncodedClearGameResult, decryptionProof);

  // Verify result
  const winner = await contract.getWinner(gameId);
  const isDraw = a === b;
  const playerAWon = a > b;
  const playerBWon = a < b;

  expect(isDraw).to.eq(winner === EthersT.ZeroAddress);
  expect(playerAWon).to.eq(winner === playerA.address);
  expect(playerBWon).to.eq(winner === playerB.address);
});
```

**Understanding `publicDecryptResults`:**

```typescript
{
  // Individual clear values keyed by handle
  clearValues: {
    "0x...handleA": 42n,   // BigInt
    "0x...handleB": 117n,  // BigInt
  },

  // ABI-encoded values in the ORDER you requested
  abiEncodedClearValues: "0x...",  // abi.encode(42, 117)

  // Cryptographic proof for this specific order
  decryptionProof: "0x..."
}
```

### Failure Case: Wrong Order

```typescript
it("decryption should fail when ABI-encoding is wrongly ordered", async function () {
  const tx = await contract.connect(signers.owner).highestDieRoll(playerA, playerB);
  const gameCreatedEvent = parseGameCreatedEvent(await tx.wait());

  const gameId = gameCreatedEvent.gameId;
  const playerADiceRoll = gameCreatedEvent.playerAEncryptedDiceRoll;
  const playerBDiceRoll = gameCreatedEvent.playerBEncryptedDiceRoll;

  // Request decryption in order (A, B)
  const publicDecryptResults = await fhevm.publicDecrypt([playerADiceRoll, playerBDiceRoll]);

  const clearValueA = publicDecryptResults.clearValues[playerADiceRoll];
  const clearValueB = publicDecryptResults.clearValues[playerBDiceRoll];
  const decryptionProof = publicDecryptResults.decryptionProof;

  // Create WRONG order encoding (B, A) instead of (A, B)
  const wrongOrderBAInsteadOfABAbiEncodedValues = ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint256", "uint256"],
    [clearValueB, clearValueA]  // ← Swapped!
  );

  // This MUST fail
  await expect(
    contract.recordAndVerifyWinner(gameId, wrongOrderBAInsteadOfABAbiEncodedValues, decryptionProof),
  ).to.be.revertedWithCustomError(..., "KMSInvalidSigner");
});
```

{% hint style="warning" %} **Why does order matter?**

The decryption proof is computed over the hash of:

```text
hash(handle[0] || clearValue[0] || handle[1] || clearValue[1] || ...)
```

If you swap the order of clear values, the hash changes, and the proof becomes invalid. {% endhint %}

---

## Order Consistency Diagram

```text
┌────────────────────────────────────────────────────────────────────────┐
│ Off-chain Request                                                      │
│                                                                        │
│   fhevm.publicDecrypt([handleA, handleB])                              │
│                         ───┬───  ───┬───                               │
│                            │        │                                  │
│                         index 0  index 1                               │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ Relayer Response                                                       │
│                                                                        │
│   abiEncodedClearValues = abi.encode(clearA, clearB)                   │
│                                     ───┬──  ───┬──                     │
│                                        │       │                       │
│                                     index 0  index 1                   │
│                                                                        │
│   proof = sign(hash(handleA, clearA, handleB, clearB))                 │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ On-chain Verification                                                  │
│                                                                        │
│   bytes32[] memory cts = new bytes32[](2);                             │
│   cts[0] = handleA;  // Must match request order!                      │
│   cts[1] = handleB;                                                    │
│                                                                        │
│   FHE.checkSignatures(cts, abiEncodedClearValues, proof);              │
│   // Internally: verify(hash(cts[0], decoded[0], cts[1], decoded[1]))  │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Key Takeaways

1. **Order is cryptographically enforced**—the proof is bound to a specific ordering of handles and clear values; any
   mismatch causes verification to fail

2. **Request order determines proof order**—the order you pass to `publicDecrypt([...])` determines how
   `abiEncodedClearValues` is structured and how the proof is generated

3. **Contract must match the request order**—when building `cts[]` in the contract, use the same order as the original
   decryption request

4. **Individual values are still accessible**—`clearValues[handle]` lets you look up any value by its handle regardless
   of order, but the proof only works with the encoded order

5. **Atomic reveal**—batch decryption ensures all values are revealed together; you can't reveal A without B if they
   were requested together

---

## Troubleshooting

### "KMSInvalidSigner" with multiple values

**Cause:** Order mismatch between request, ABI encoding, and contract verification.

**Solution:** Ensure consistency across all three:

```typescript
// Request order: A, B
const results = await fhevm.publicDecrypt([handleA, handleB]);

// Contract order must match:
bytes32[] memory cts = new bytes32[](2);
cts[0] = handleA;  // Same as request
cts[1] = handleB;  // Same as request
```

### Clear values look swapped

**Cause:** You may have decoded them in the wrong order.

**Solution:** The ABI decoding order matches the request order:

```solidity
// If requested as [handleA, handleB]:
(uint8 valueA, uint8 valueB) = abi.decode(abiEncodedClearValues, (uint8, uint8));
// valueA corresponds to handleA, valueB to handleB
```

### BigInt vs Number type issues

**Cause:** `euint8` and larger types return `BigInt` in JavaScript.

**Solution:** Convert explicitly:

```typescript
const clearValue = publicDecryptResults.clearValues[handle];
const numValue = Number(clearValue); // Convert BigInt to Number

// Or use BigInt arithmetic:
const dieRoll = (clearValue % 8n) + 1n; // Note: 8n and 1n are BigInt literals
```

### One handle decrypts but another fails

**Cause:** You may have forgotten to call `makePubliclyDecryptable()` for one of the handles.

**Solution:** Mark all handles in the contract:

```solidity
FHE.makePubliclyDecryptable(playerAEncryptedDieRoll);
FHE.makePubliclyDecryptable(playerBEncryptedDieRoll);  // Don't forget this one!
```

### How do I add more values?

**Solution:** Extend the pattern:

```typescript
// Request
const results = await fhevm.publicDecrypt([handleA, handleB, handleC]);

// Contract
bytes32[] memory cts = new bytes32[](3);
cts[0] = handleA;
cts[1] = handleB;
cts[2] = handleC;

// Decode
(uint8 a, uint8 b, uint8 c) = abi.decode(abiEncodedClearValues, (uint8, uint8, uint8));
```
