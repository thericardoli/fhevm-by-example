# Public Decrypt (Single Value)

This example demonstrates how to reveal an encrypted value **on-chain** for everyone to see. Unlike user decryption
(which is private), public decryption makes the plaintext permanently visible to anyone.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example public-decrypt-single
```

Then run it:

```bash
npm run create-example public-decrypt-single ./output/public-decrypt-single
cd ./output/public-decrypt-single
npm install
npm run compile
npm run test
```

{% endhint %}

The example implements a simple "Heads or Tails" coin flip game where the result is generated as an encrypted boolean
and revealed after the game.

## Why public decryption?

Sometimes you need to make encrypted computation results publicly visible:

- **Auction results**: The winning bid must be verifiable by everyone
- **Game outcomes**: Players need to verify the result was computed fairly
- **Election tallies**: Final counts should be publicly auditable
- **Random number reveals**: On-chain randomness needs to be verified

{% hint style="warning" %}
**Public decryption is irreversible**

Once you reveal a value publicly, it becomes visible to everyone forever. There's no way to "re-encrypt" or hide it.
Only use public decryption when the result should truly be public.
{% endhint %}

## How public decryption works

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Public Decryption Flow                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  1. Contract marks handle as publicly decryptable                   │
│     └── FHE.makePubliclyDecryptable(handle)                         │
│                                                                     │
│  2. Anyone requests decryption from relayer (off-chain)             │
│     └── Relayer returns: abiEncodedClearValues + decryptionProof    │
│                                                                     │
│  3. On-chain verification (REQUIRED!)                               │
│     └── FHE.checkSignatures(handles, abiEncodedClearValues, proof)  │
│                                                                     │
│  4. Use the verified plaintext                                      │
│     └── Safe to decode and use the clear value                      │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

{% hint style="danger" %}
**Always verify on-chain**

Never trust an off-chain "decrypted value" without calling `FHE.checkSignatures`. A malicious actor could provide a
forged plaintext. The on-chain verification cryptographically proves the value is correct.
{% endhint %}

## Code walkthrough

### Creating the encrypted result

{% code title="contracts/PublicDecryptSingleValue.sol (HeadsOrTails)" lineNumbers="true" %}

```solidity
function headsOrTails(address headsPlayer, address tailsPlayer) external {
  if (headsPlayer == address(0) || tailsPlayer == address(0)) revert ZeroAddress();
  if (headsPlayer == tailsPlayer) revert SamePlayer();

  // Generate encrypted random boolean (true = heads, false = tails)
  ebool headsOrTailsResult = FHE.randEbool();

  ++counter;
  uint256 gameId = counter;

  games[gameId] = Game({
    headsPlayer: headsPlayer,
    tailsPlayer: tailsPlayer,
    encryptedHasHeadsWon: headsOrTailsResult,
    winner: address(0)
  });

  // Mark the result as publicly decryptable
  FHE.makePubliclyDecryptable(headsOrTailsResult);

  emit GameCreated(gameId, headsPlayer, tailsPlayer, games[gameId].encryptedHasHeadsWon);
}
```

{% endcode %}

**Key points:**

1. **Line 6**: `FHE.randEbool()` generates a random encrypted boolean - nobody knows the result yet
2. **Line 19**: `FHE.makePubliclyDecryptable()` marks the handle so anyone can request decryption

{% hint style="info" %}
**Note**: Unlike user decryption, public decryption doesn't use `allowThis` or `allow`. Instead,
you use `makePubliclyDecryptable` to enable permissionless decryption.
{% endhint %}

### Verifying and recording the result

{% code title="contracts/PublicDecryptSingleValue.sol (HeadsOrTails)" lineNumbers="true" %}

```solidity
function recordAndVerifyWinner(
  uint256 gameId,
  bytes calldata abiEncodedClearGameResult,
  bytes calldata decryptionProof
) external {
  if (games[gameId].winner != address(0)) revert GameAlreadyRevealed();

  // Build the list of handles to verify (just one in this example)
  bytes32[] memory cts = new bytes32[](1);
  cts[0] = FHE.toBytes32(games[gameId].encryptedHasHeadsWon);

  // CRITICAL: Verify the proof before trusting the clear value
  FHE.checkSignatures(cts, abiEncodedClearGameResult, decryptionProof);

  // Now safe to decode and use the verified result
  bool decodedClearGameResult = abi.decode(abiEncodedClearGameResult, (bool));
  address winner = decodedClearGameResult ? games[gameId].headsPlayer : games[gameId].tailsPlayer;

  games[gameId].winner = winner;
}
```

{% endcode %}

**Key points:**

1. **Lines 9-10**: Build an array of handles to verify (just one in this example)
2. **Line 13**: `FHE.checkSignatures` verifies the proof - if invalid, the transaction reverts
3. **Line 16**: Only AFTER verification, decode and use the clear value

## Understanding `FHE.checkSignatures`

The `checkSignatures` function takes three parameters:

| Parameter               | Type        | Description                                   |
| ----------------------- | ----------- | --------------------------------------------- |
| `cts`                   | `bytes32[]` | Array of ciphertext handles to verify         |
| `abiEncodedClearValues` | `bytes`     | ABI-encoded plaintext values from the relayer |
| `decryptionProof`       | `bytes`     | Cryptographic proof from the relayer          |

If the proof is valid (i.e., the clear values are the true decryption of the handles), the function succeeds. Otherwise,
it reverts.

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags HeadsOrTails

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
npx hardhat --network sepolia deploy --tags HeadsOrTails

# Interact
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:play
npx hardhat --network sepolia task:reveal --game-id 1
```

{% endtab %} {% endtabs %}

## Available tasks

| Task           | Parameters          | Description                                            |
| -------------- | ------------------- | ------------------------------------------------------ |
| `task:address` | -                   | Print deployed contract address                        |
| `task:play`    | `--heads` `--tails` | Create a new game (optional: specify player addresses) |
| `task:reveal`  | `--game-id <uint>`  | Request decryption and record winner on-chain          |

## Common mistakes

{% hint style="danger" %}
**Mistake 1: Skipping on-chain verification**

```solidity
// ❌ WRONG - trusting unverified input!
function unsafeRecordWinner(uint256 gameId, bool clearResult) external {
  // Anyone can call this with any value - no proof verification!
  games[gameId].winner = clearResult ? games[gameId].headsPlayer : games[gameId].tailsPlayer;
}
```

Without `FHE.checkSignatures`, anyone can submit a fake result and cheat.
{% endhint %}

{% hint style="warning" %}
**Mistake 2: Using public decrypt for private data**

If you need to keep data private to specific users, use user decryption instead. Public decryption makes the value
visible to everyone forever.
{% endhint %}

{% hint style="warning" %}
**Mistake 3: Forgetting `makePubliclyDecryptable`**

If you don't call `FHE.makePubliclyDecryptable(handle)` when creating the ciphertext, the relayer will refuse to decrypt
it.
{% endhint %}

## Security considerations

1. **Verification is non-negotiable**: Always call `FHE.checkSignatures` before using decrypted values
2. **Timing matters**: Only reveal results when appropriate (e.g., after auction ends)
3. **Irreversibility**: Once revealed, the plaintext is public forever - design your protocol accordingly

## Source files

| File                                     | Description                          |
| ---------------------------------------- | ------------------------------------ |
| `contracts/PublicDecryptSingleValue.sol` | HeadsOrTails game contract           |
| `test/PublicDecryptSingleValue.ts`       | Hardhat tests using local FHEVM mock |
| `tasks/HeadsOrTails.ts`                  | CLI tasks for game interaction       |
| `deploy/deploy.ts`                       | Deployment script                    |

## Next steps

- [Public Decrypt (Multiple)](public-decrypt-multiple.md) - Verify multiple handles in one proof
- [Blind Auction](../../advanced/blind-auction.md) - See public decryption in a real application
- [Confidential Voting](../../advanced/confidential-voting.md) - Another use case for public decryption
