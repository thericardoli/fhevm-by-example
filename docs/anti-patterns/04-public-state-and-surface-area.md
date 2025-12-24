# 4. Public State Variables: Expanding Your Attack Surface

## The Misconception

A common rationalization when designing FHE contracts:

> "The data is encrypted anyway, so marking `euint32` as `public` doesn't matter."

**While ACL still protects against unauthorized decryption, public visibility expands your attack surface.**

## What `public` Actually Exposes

When you declare an encrypted state variable as `public`:

```solidity
euint32 public publicSecret; // ❌ Anti-pattern
```

Solidity auto-generates a getter function. This means:

- **Any address** can call `publicSecret()` and get the handle
- **Any contract** can read it (including bots, indexers, and malicious contracts)
- **Any block explorer** will show the handle value

The handle itself is "just a reference"—but now everyone has that reference.

## Why This Is Risky

The ACL is your **last line of defense**, not your only one. Consider this attack scenario:

1. You mark `userBalance` as `public`
2. A bug elsewhere grants incorrect permissions (e.g., an errant `allow()` call)
3. Now **everyone** already has the handle, and can immediately exploit the permission bug

With `private` state, attackers would need to:

1. Find the permission bug
2. **Also** find a way to obtain the handle

Defense in depth matters.

## The Anti-Pattern Code

```solidity
/// @notice ❌ Anti-pattern: encrypted state marked `public`
euint32 public publicSecret;

function setPublicSecret(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
  euint32 secret = FHE.fromExternal(inputEncrypted, inputProof);
  FHE.allowThis(secret);
  FHE.allow(secret, msg.sender);
  publicSecret = secret;
}
```

## Test: Handle Visibility vs. Decrypt Permission

```typescript
it("public encrypted state: everyone can read the handle; only allowed user can decrypt", async function () {
  const { contract, contractAddress } = await deployFixture();
  const clear = 321;

  // Alice sets the public secret
  const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();
  await contract.connect(signers.alice).setPublicSecret(enc.handles[0], enc.inputProof);

  // Both Alice and Bob can read the SAME handle
  const handleSeenByAlice = await contract.connect(signers.alice).publicSecret();
  const handleSeenByBob = await contract.connect(signers.bob).publicSecret();
  expect(handleSeenByBob).to.eq(handleSeenByAlice); // ✓ Same handle

  // Alice CAN decrypt (she has permission)
  const aliceClear = await fhevm.userDecryptEuint(FhevmType.euint32, handleSeenByAlice, contractAddress, signers.alice);
  expect(aliceClear).to.eq(clear);

  // Bob CANNOT decrypt (no permission)
  let failed = false;
  try {
    await fhevm.userDecryptEuint(FhevmType.euint32, handleSeenByBob, contractAddress, signers.bob);
  } catch {
    failed = true;
  }
  expect(failed).to.eq(true); // ✓ ACL blocks Bob
});
```

### What This Proves

- **ACL still works**: Bob can't decrypt despite having the handle
- **But**: The handle is now publicly known, which:
  - Enables tracking of when/if permissions change
  - Allows preparation for exploit attempts
  - Increases information available to attackers

## The Correct Pattern

Use `private` or `internal` for encrypted state, and expose handles through controlled functions:

```solidity
// ✅ Correct: private state with controlled access
euint32 private _userSecret;

/// @notice Returns the user's secret handle (only callable by the owner)
function getMySecret() external view returns (euint32) {
  require(msg.sender == _owner, "Not authorized");
  return _userSecret;
}
```

Or, if you need to expose handles to specific addresses:

```solidity
// ✅ Correct: explicit handle retrieval with access control
function getSecretHandle(address user) external view returns (euint32) {
  require(msg.sender == user || msg.sender == _admin, "Not authorized");
  return _secretOf[user];
}
```

## Comparison: Public vs. Private Encrypted State

| Aspect             | `public euint32`                     | `private euint32`                         |
| ------------------ | ------------------------------------ | ----------------------------------------- |
| Handle visibility  | Anyone can read                      | Only via controlled functions             |
| ACL protection     | Still enforced                       | Still enforced                            |
| Attack surface     | **Larger** (handle always available) | **Smaller** (handle access is controlled) |
| Defense in depth   | Single layer (ACL only)              | Multiple layers (access + ACL)            |
| Indexer visibility | Fully visible                        | Hidden unless explicitly exposed          |

## Real-World Implications

Consider a confidential token contract:

```solidity
// ❌ Bad: Everyone can see all balance handles
mapping(address => euint32) public balances;

// ✅ Better: Balances are private, exposed through controlled interface
mapping(address => euint32) private _balances;

function balanceOf(address user) external view returns (euint32) {
  require(msg.sender == user, "Can only view own balance");
  return _balances[user];
}
```

In the "bad" version, an indexer could:

1. Track all balance handles across all users
2. Correlate handle changes with transactions
3. Build a transaction graph even without knowing values

{% hint style="warning" %}
**Next:** Public decryption has its own set of pitfalls—from missing proof verification to information leakage. See
[Chapter 5: Public Decrypt Pitfalls](05-public-decrypt-pitfalls.md).
{% endhint %}
