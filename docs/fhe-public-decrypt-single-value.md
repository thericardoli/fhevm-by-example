# Public Decrypt Single Value: Revealing Results On-Chain

## Overview

This example demonstrates **public decryption** in FHEVM—the process of revealing an encrypted value so that anyone can
see the plaintext on-chain. Unlike user decryption (which reveals values only to authorized users), public decryption
makes the result permanently visible to everyone.

Public decryption is essential for applications that need to reveal outcomes:

- **Game results**: Who won a coin flip, dice roll, or lottery
- **Auction winners**: The winning bid in a sealed-bid auction
- **Voting outcomes**: The final tally after voting ends
- **Random selections**: Publicly verifiable random number generation

This example implements a **Heads or Tails** game where two players compete, the result is generated using encrypted
randomness, and anyone can trigger the reveal with a cryptographic proof.

{% hint style="info" %} 
**What you'll learn:**
- How `FHE.makePubliclyDecryptable()` marks a ciphertext for public reveal
- How to request decryption from the Zama Relayer using `fhevm.publicDecrypt()`
- How `FHE.checkSignatures()` verifies decryption proofs on-chain
- The security model: proofs prevent forgery and replay attacks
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
  HeadsOrTails
    ✓ decryption should succeed
    ✓ should fail when the decryption proof is invalid
    ✓ should fail when using a decryption proof with a forged game result
    ✓ should fail when using the result of a different game
```

---

## Contract Walkthrough

### Game Structure

```solidity
struct Game {
    address headsPlayer;           // Player who chose Heads
    address tailsPlayer;           // Player who chose Tails
    ebool encryptedHasHeadsWon;    // Encrypted result (true = Heads won)
    address winner;                // Set after reveal
}

mapping(uint256 gameId => Game game) public games;
```

The game stores:

- Two player addresses
- An encrypted boolean result
- The winner (set to `address(0)` until revealed)

### Starting a Game

```solidity
function headsOrTails(address headsPlayer, address tailsPlayer) external {
  if (headsPlayer == address(0) || tailsPlayer == address(0)) revert ZeroAddress();
  if (headsPlayer == tailsPlayer) revert SamePlayer();

  // Generate encrypted random boolean
  ebool headsOrTailsResult = FHE.randEbool();

  ++counter;
  uint256 gameId = counter;

  games[gameId] = Game({
    headsPlayer: headsPlayer,
    tailsPlayer: tailsPlayer,
    encryptedHasHeadsWon: headsOrTailsResult,
    winner: address(0)
  });

  // Mark for public decryption
  FHE.makePubliclyDecryptable(headsOrTailsResult);

  emit GameCreated(gameId, headsPlayer, tailsPlayer, games[gameId].encryptedHasHeadsWon);
}
```

**Key points:**

1. `FHE.randEbool()` generates an encrypted random boolean—even the contract doesn't know the result
2. `FHE.makePubliclyDecryptable()` marks this ciphertext as eligible for public reveal
3. The event emits the encrypted handle so off-chain systems can request decryption

### `makePubliclyDecryptable` vs `allowThis`/`allow`

| Function                        | Purpose                                   |
| ------------------------------- | ----------------------------------------- |
| `FHE.allowThis()`               | Contract can operate on the ciphertext    |
| `FHE.allow(user)`               | Specific user can request user decryption |
| `FHE.makePubliclyDecryptable()` | Anyone can request public decryption      |

{% hint style="warning" %} **Security implication:** Once you call `makePubliclyDecryptable()`, the value WILL become
public. There's no way to "un-mark" it. Only use this for values intended to be revealed. {% endhint %}

### Verifying and Recording the Winner

```solidity
function recordAndVerifyWinner(
  uint256 gameId,
  bytes memory abiEncodedClearGameResult,
  bytes memory decryptionProof
) public {
  if (games[gameId].winner != address(0)) revert GameAlreadyRevealed();

  // Build the list of ciphertext handles
  bytes32[] memory cts = new bytes32[](1);
  cts[0] = FHE.toBytes32(games[gameId].encryptedHasHeadsWon);

  // Verify the proof - reverts if invalid
  FHE.checkSignatures(cts, abiEncodedClearGameResult, decryptionProof);

  // Decode and determine winner
  bool decodedClearGameResult = abi.decode(abiEncodedClearGameResult, (bool));
  address winner = decodedClearGameResult ? games[gameId].headsPlayer : games[gameId].tailsPlayer;

  games[gameId].winner = winner;
}
```

**The verification flow:**

1. Convert the encrypted handle to `bytes32` format
2. Call `FHE.checkSignatures()` with:
   - The list of ciphertext handles
   - The ABI-encoded clear values
   - The decryption proof from the Relayer
3. If verification passes, decode the result and update state

{% hint style="danger" %} **Critical:** `FHE.checkSignatures()` reverts if:

- The proof doesn't match the ciphertext handles
- The clear values don't match what the proof attests
- The proof was tampered with

This prevents anyone from submitting fake results. {% endhint %}

---

## Tests Walkthrough

### Success Case: Full Game Flow

```typescript
it("decryption should succeed", async function () {
  // Step 1: Start a game
  const tx = await contract.connect(signers.owner).headsOrTails(playerA, playerB);
  const gameCreatedEvent = parseGameCreatedEvent(await tx.wait());

  const gameId = gameCreatedEvent.gameId;
  const encryptedBool: string = gameCreatedEvent.encryptedHasHeadsWon;

  // Step 2: Request public decryption from the Relayer
  const publicDecryptResults = await fhevm.publicDecrypt([encryptedBool]);

  // Step 3: Extract proof components
  const abiEncodedClearGameResult = publicDecryptResults.abiEncodedClearValues;
  const decryptionProof = publicDecryptResults.decryptionProof;

  // Step 4: Submit proof to contract
  await contract.recordAndVerifyWinner(gameId, abiEncodedClearGameResult, decryptionProof);

  // Step 5: Verify winner is set
  const winner = await contract.getWinner(gameId);
  expect(winner === playerA.address || winner === playerB.address).to.eq(true);
});
```

**The decryption flow:**

```text
┌─────────────────────────────────────────────────────────────────┐
│ Off-chain (Your Application)                                    │
│                                                                 │
│  1. Parse GameCreated event to get encrypted handle             │
│  2. Call fhevm.publicDecrypt([handle])                          │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ Zama Relayer (KMS)                                              │
│                                                                 │
│  3. Verify handle is marked as publicly decryptable             │
│  4. Decrypt the ciphertext                                      │
│  5. Generate cryptographic proof                                │
│  6. Return: clearValues, abiEncodedClearValues, decryptionProof │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ Smart Contract                                                  │
│                                                                 │
│  7. recordAndVerifyWinner(gameId, abiEncoded, proof)            │
│  8. FHE.checkSignatures() verifies proof                        │
│  9. Decode clear value and update state                         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Security Test: Invalid Proof

```typescript
it("should fail when the decryption proof is invalid", async function () {
  const tx = await contract.connect(signers.owner).headsOrTails(playerA, playerB);
  const gameCreatedEvent = parseGameCreatedEvent(await tx.wait());

  const publicDecryptResults = await fhevm.publicDecrypt([gameCreatedEvent.encryptedHasHeadsWon]);

  // Tamper with the proof
  await expect(
    contract.recordAndVerifyWinner(
      gameCreatedEvent.gameId,
      publicDecryptResults.abiEncodedClearValues,
      publicDecryptResults.decryptionProof + "dead", // ← Corrupted proof
    ),
  ).to.be.revertedWithCustomError(
    { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
    "KMSInvalidSigner",
  );
});
```

### Security Test: Forged Result

```typescript
it("should fail when using a decryption proof with a forged game result", async function () {
  const tx = await contract.connect(signers.owner).headsOrTails(playerA, playerB);
  const gameCreatedEvent = parseGameCreatedEvent(await tx.wait());

  const publicDecryptResults = await fhevm.publicDecrypt([gameCreatedEvent.encryptedHasHeadsWon]);
  const clearHeadsHasWon = publicDecryptResults.clearValues[gameCreatedEvent.encryptedHasHeadsWon];

  // Try to flip the result
  const forgedABIEncodedClearValues = EthersT.AbiCoder.defaultAbiCoder().encode(
    ["bool"],
    [!clearHeadsHasWon]  // ← Opposite of true result
  );

  await expect(
    contract.recordAndVerifyWinner(
      gameCreatedEvent.gameId,
      forgedABIEncodedClearValues,  // ← Forged value
      publicDecryptResults.decryptionProof,
    ),
  ).to.be.revertedWithCustomError(..., "KMSInvalidSigner");
});
```

### Security Test: Cross-Game Replay

```typescript
it("should fail when using the result of a different game", async function () {
  // Game 1
  const tx1 = await contract.connect(signers.owner).headsOrTails(playerA, playerB);
  const gameCreatedEvent1 = parseGameCreatedEvent(await tx1.wait());

  // Game 2
  const tx2 = await contract.connect(signers.owner).headsOrTails(playerA, playerB);
  const gameCreatedEvent2 = parseGameCreatedEvent(await tx2.wait());

  // Try to use Game2's proof for Game1
  const publicDecryptResults2 = await fhevm.publicDecrypt([gameCreatedEvent2.encryptedHasHeadsWon]);

  await expect(
    contract.recordAndVerifyWinner(
      gameCreatedEvent1.gameId,  // ← Game 1
      publicDecryptResults2.abiEncodedClearValues,  // ← Game 2's values
      publicDecryptResults2.decryptionProof,        // ← Game 2's proof
    ),
  ).to.be.revertedWithCustomError(..., "KMSInvalidSigner");
});
```

---

## User Decryption vs Public Decryption

| Aspect             | User Decryption                        | Public Decryption                        |
| ------------------ | -------------------------------------- | ---------------------------------------- |
| Who sees plaintext | Only authorized user                   | Everyone (on-chain)                      |
| Permission setup   | `allowThis()` + `allow(user)`          | `makePubliclyDecryptable()`              |
| Verification       | Off-chain (Relayer handles it)         | On-chain via `checkSignatures()`         |
| Use case           | Private data (balances, personal info) | Public outcomes (games, votes, auctions) |
| Reversibility      | Can revoke with new permissions        | Permanent once revealed                  |

---

## Key Takeaways

1. **`makePubliclyDecryptable()` is irreversible**—once marked, the value will become public when someone requests
   decryption; design your application accordingly

2. **Proofs are cryptographically bound**—`FHE.checkSignatures()` ensures the clear value matches the specific
   ciphertext; you cannot forge results or replay proofs from other ciphertexts

3. **Anyone can trigger the reveal**—the `recordAndVerifyWinner` function is permissionless; any address can submit a
   valid proof to reveal the result

4. **Order matters for multiple values**—when decrypting multiple values, the order in `cts[]` must match the order in
   `abiEncodedClearValues` (see the multiple values example)

5. **Events are essential**—emit the encrypted handle in events so off-chain systems know what to decrypt

---

## Troubleshooting

### "KMSInvalidSigner" error

**Cause:** The proof doesn't match the ciphertext or clear values.

**Possible reasons:**

- Proof was tampered with
- Clear values were modified
- Wrong ciphertext handle in `cts[]`
- Order mismatch (for multiple values)

**Solution:** Ensure you pass the exact values returned by `publicDecrypt()` without modification.

### "GameAlreadyRevealed" error

**Cause:** Someone already called `recordAndVerifyWinner` for this game.

**Solution:** Check `games[gameId].winner != address(0)` before attempting to reveal.

### Public decrypt returns empty or fails

**Cause:** The ciphertext wasn't marked with `makePubliclyDecryptable()`.

**Solution:** Ensure the contract calls `FHE.makePubliclyDecryptable(handle)` before anyone tries to decrypt.

### Can't find the encrypted handle

**Cause:** You need to parse the event to get the handle.

**Solution:** Listen for the `GameCreated` event and extract `encryptedHasHeadsWon`:

```typescript
const gameCreatedEvent = parseGameCreatedEvent(await tx.wait());
const handle = gameCreatedEvent.encryptedHasHeadsWon;
```

### Result is revealed but winner is wrong

**Cause:** Logic error in determining winner from the clear value.

**Solution:** Double-check your decoding logic:

```solidity
bool decodedResult = abi.decode(abiEncodedClearGameResult, (bool));
// true = Heads won, false = Tails won
address winner = decodedResult ? headsPlayer : tailsPlayer;
```
