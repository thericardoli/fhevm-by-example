# Public Decrypt (Multiple Values)

This example demonstrates how to verify **multiple** encrypted values in a single proof verification. It shows why
handle order is critical and how to build safe multi-value public reveal flows.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example public-decrypt-multiple
```

Then run it:

```bash
npm run create-example public-decrypt-multiple ./output/public-decrypt-multiple
cd ./output/public-decrypt-multiple
npm install
npm run compile
npm run test
```

{% endhint %}

The example implements a "Highest Die Roll" game where two players each roll an encrypted 8-sided die, and both results
are revealed together.

## Why verify multiple values together?

When revealing multiple related values, it's more efficient and safer to verify them in a single proof:

- **Efficiency**: One relayer request and one on-chain verification instead of N
- **Atomicity**: All values are verified together or all fail
- **Consistency**: Ensures the values came from the same decryption request

{% hint style="danger" %}
**Order matters!**

When verifying multiple handles, the order in your `bytes32[]` array must **exactly match** the order of values in
`abiEncodedClearValues`. If the orders don't match, `FHE.checkSignatures` will revert.
{% endhint %}

## How multi-value public decryption works

```
┌─────────────────────────────────────────────────────────────────────┐
│              Multi-Value Public Decryption Flow                     │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Contract stores:                                                   │
│    - handleA (encrypted die roll for player A)                      │
│    - handleB (encrypted die roll for player B)                      │
│                                                                     │
│  Relayer decrypts [handleA, handleB] and returns:                   │
│    - abiEncodedClearValues = abi.encode(valueA, valueB)             │
│    - decryptionProof                                                │
│                                                                     │
│  Contract verifies:                                                 │
│    bytes32[] cts = [handleA, handleB]  // ORDER MUST MATCH!         │
│    FHE.checkSignatures(cts, abiEncodedClearValues, decryptionProof) │
│                                                                     │
│  On success, decode:                                                │
│    (valueA, valueB) = abi.decode(abiEncodedClearValues, (T, T))     │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

## Code walkthrough

### Creating the encrypted values

{% code title="contracts/PublicDecryptMultipleValues.sol (HighestDieRoll)" lineNumbers="true" %}

```solidity
function highestDieRoll(address playerA, address playerB) external {
  if (playerA == address(0) || playerB == address(0)) revert ZeroAddress();
  if (playerA == playerB) revert SamePlayer();

  // Generate two encrypted random die rolls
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

  // Mark BOTH handles as publicly decryptable
  FHE.makePubliclyDecryptable(playerAEncryptedDieRoll);
  FHE.makePubliclyDecryptable(playerBEncryptedDieRoll);

  emit GameCreated(gameId, playerA, playerB, playerAEncryptedDieRoll, playerBEncryptedDieRoll);
}
```

{% endcode %}

**Key points:**

1. **Lines 6-7**: Generate two independent encrypted random values
2. **Lines 22-23**: Both handles must be marked as publicly decryptable

### Verifying multiple values

{% code title="contracts/PublicDecryptMultipleValues.sol (HighestDieRoll)" lineNumbers="true" %}

```solidity
function recordAndVerifyWinner(
  uint256 gameId,
  bytes memory abiEncodedClearGameResult,
  bytes memory decryptionProof
) public {
  if (games[gameId].revealed) revert GameAlreadyRevealed();

  // Build the handle array IN THE CORRECT ORDER
  bytes32[] memory cts = new bytes32[](2);
  cts[0] = FHE.toBytes32(games[gameId].playerAEncryptedDieRoll);
  cts[1] = FHE.toBytes32(games[gameId].playerBEncryptedDieRoll);

  // Verify - reverts if proof is invalid or order doesn't match
  FHE.checkSignatures(cts, abiEncodedClearGameResult, decryptionProof);

  // Safe to decode after verification
  (uint8 rawA, uint8 rawB) = abi.decode(abiEncodedClearGameResult, (uint8, uint8));

  // Normalize to 1-8 range (8-sided die)
  uint8 d8A = (rawA % 8) + 1;
  uint8 d8B = (rawB % 8) + 1;

  // Determine winner
  address winner;
  if (d8A > d8B) {
    winner = games[gameId].playerA;
  } else if (d8A < d8B) {
    winner = games[gameId].playerB;
  } else {
    winner = address(0); // Draw
  }

  games[gameId].revealed = true;
  games[gameId].winner = winner;
}
```

{% endcode %}

**Critical: Handle ordering**

```solidity
// The handle order in cts[] MUST match the value order in abiEncodedClearGameResult
cts[0] = handleA;  // corresponds to first value in abi.encode(valueA, valueB)
cts[1] = handleB;  // corresponds to second value in abi.encode(valueA, valueB)
```

{% hint style="danger" %}
**What happens if you swap the order?**

```solidity
// ❌ WRONG - handles in wrong order
cts[0] = FHE.toBytes32(games[gameId].playerBEncryptedDieRoll); // B first
cts[1] = FHE.toBytes32(games[gameId].playerAEncryptedDieRoll); // A second

// But abiEncodedClearGameResult is abi.encode(valueA, valueB) - A first!
// FHE.checkSignatures will REVERT
```

The proof is tied to specific handles in a specific order. Swapping handles causes verification failure.
{% endhint %}

## Understanding ABI encoding order

When the relayer decrypts multiple handles, it returns ABI-encoded values in the same order as the handles were
requested:

| Handles requested    | ABI-encoded result           | Decoded as                        |
| -------------------- | ---------------------------- | --------------------------------- |
| `[handleA]`          | `abi.encode(valueA)`         | `(uint8)`                         |
| `[handleA, handleB]` | `abi.encode(valueA, valueB)` | `(uint8, uint8)`                  |
| `[handleB, handleA]` | `abi.encode(valueB, valueA)` | `(uint8, uint8)` (note: B first!) |

Your contract's handle array must match the order used when requesting decryption.

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags HighestDieRoll

# Interact
npx hardhat --network localhost task:address
npx hardhat --network localhost task:play
npx hardhat --network localhost task:reveal --game-id 1
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags HighestDieRoll

# Interact
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:play
npx hardhat --network sepolia task:reveal --game-id 1
```

{% endtab %} {% endtabs %}

## Available tasks

| Task           | Parameters         | Description                                            |
| -------------- | ------------------ | ------------------------------------------------------ |
| `task:address` | -                  | Print deployed contract address                        |
| `task:play`    | `--a` `--b`        | Create a new game (optional: specify player addresses) |
| `task:reveal`  | `--game-id <uint>` | Request decryption and record winner on-chain          |

## Common mistakes

{% hint style="danger" %}
**Mistake 1: Swapping handle order**

The most common error. Double-check that your handle array matches the expected ABI encoding order.

```solidity
// ✅ Correct: A first, B second (matches how we request decryption)
cts[0] = FHE.toBytes32(playerAHandle);
cts[1] = FHE.toBytes32(playerBHandle);

// ❌ Wrong: B first, A second (doesn't match!)
cts[0] = FHE.toBytes32(playerBHandle);
cts[1] = FHE.toBytes32(playerAHandle);
```

{% endhint %}

{% hint style="warning" %}
**Mistake 2: Forgetting to mark all handles as publicly decryptable**

Every handle you want to include in the public decryption must have `FHE.makePubliclyDecryptable()` called on it. If you
forget one, the relayer will refuse to decrypt it.
{% endhint %}

{% hint style="warning" %}
**Mistake 3: Using wrong decode types**

The types in `abi.decode()` must match the encrypted types:

```solidity
// If handles are euint8, decode as uint8
(uint8 a, uint8 b) = abi.decode(abiEncodedClearGameResult, (uint8, uint8));

// If handles are euint32, decode as uint32
(uint32 a, uint32 b) = abi.decode(abiEncodedClearGameResult, (uint32, uint32));
```

{% endhint %}

## Best practices for multi-value decryption

1. **Document the order**: Add comments showing which handle corresponds to which position
2. **Use meaningful names**: `playerAHandle`, `playerBHandle` instead of `handle1`, `handle2`
3. **Verify all handles**: Don't partially verify - if you need N values, verify all N together
4. **Test with known values**: During development, use deterministic values to verify ordering

## Source files

| File                                        | Description                          |
| ------------------------------------------- | ------------------------------------ |
| `contracts/PublicDecryptMultipleValues.sol` | HighestDieRoll game contract         |
| `test/PublicDecryptMultipleValues.ts`       | Hardhat tests using local FHEVM mock |
| `tasks/HighestDieRoll.ts`                   | CLI tasks for game interaction       |
| `deploy/deploy.ts`                          | Deployment script                    |

## Next steps

- [User Decrypt (Single)](user-decrypt-single.md) - Review private decryption patterns
- [Confidential Voting](../../advanced/confidential-voting.md) - See multi-value decryption in elections
- [Dutch Auction](../../advanced/dutch-auction.md) - Another advanced use case
