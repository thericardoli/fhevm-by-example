# 2. ACL Permission Mistakes: Forgetting `allowThis` or `allow`

## The Misconception

In FHEVM, every ciphertext handle has an ACL (Access Control List). A common intuition trap is:

> "I stored the result and granted permission to the user, so they should be able to decrypt."

**Reality: User decryption typically requires BOTH the contract AND the user to be authorized.**

This chapter demonstrates two common permission mistakes with tests that prove the failures.

---

## Anti-Pattern #1: Forgetting `allowThis(out)`

### The Broken Code

```solidity
function badMissingAllowThisOnOutput(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
  euint32 a = FHE.fromExternal(inputEncrypted, inputProof);
  euint32 out = FHE.add(a, FHE.asEuint32(1));

  FHE.allow(out, msg.sender); // ✓ User has permission
  // ❌ Missing: FHE.allowThis(out)

  _badNoAllowThisOut = out;
}
```

This code **looks correct**—it grants permission to the user. But it's broken.

### The Test

```typescript
it("bad_missingAllowThisOnOutput: tx succeeds but userDecrypt must fail", async function () {
  const { contract, contractAddress } = await deployFixture();
  const clear = 77;

  const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();

  // Transaction succeeds!
  await contract.connect(signers.alice).badMissingAllowThisOnOutput(enc.handles[0], enc.inputProof);

  const outHandle = await contract.badNoAllowThisOut();

  // But decryption fails
  let failed = false;
  try {
    await fhevm.userDecryptEuint(FhevmType.euint32, outHandle, contractAddress, signers.alice);
  } catch {
    failed = true;
  }
  expect(failed).to.eq(true); // ✓ Decryption fails as expected
});
```

### Why It Fails

User decryption requests are routed **through the contract**. The decryption system checks:

1. Is the **contract** authorized on this handle? → **No** (`allowThis` wasn't called)
2. Is the **user** authorized? → Yes, but irrelevant since step 1 failed

**Result:** Transaction succeeds, but decryption is impossible.

---

## Anti-Pattern #2: Forgetting `allow(out, user)`

### The Broken Code

```solidity
function badMissingAllowUserOnOutput(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
  euint32 a = FHE.fromExternal(inputEncrypted, inputProof);
  euint32 out = FHE.add(a, FHE.asEuint32(1));

  FHE.allowThis(out); // ✓ Contract has permission
  // ❌ Missing: FHE.allow(out, msg.sender)

  _badNoAllowUserOut = out;
}
```

This is the opposite mistake: the contract can use the ciphertext, but the user cannot decrypt.

### The Test

```typescript
it("bad_missingAllowUserOnOutput: tx succeeds but userDecrypt must fail", async function () {
  const { contract, contractAddress } = await deployFixture();
  const clear = 55;

  const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();

  // Transaction succeeds
  await contract.connect(signers.alice).badMissingAllowUserOnOutput(enc.handles[0], enc.inputProof);

  const outHandle = await contract.badNoAllowUserOut();

  // Decryption fails
  let failed = false;
  try {
    await fhevm.userDecryptEuint(FhevmType.euint32, outHandle, contractAddress, signers.alice);
  } catch {
    failed = true;
  }
  expect(failed).to.eq(true); // ✓ Fails as expected
});
```

### Why It Fails

1. Is the **contract** authorized? → **Yes** (`allowThis` was called)
2. Is the **user** authorized? → **No** (`allow(user)` wasn't called)

**Result:** The contract can perform operations on this ciphertext, but the user cannot decrypt it.

---

## The Correct Pattern

When generating or updating a ciphertext that a user needs to decrypt:

```solidity
function correctExample(externalEuint32 input, bytes calldata proof) external {
  euint32 a = FHE.fromExternal(input, proof);
  euint32 out = FHE.add(a, FHE.asEuint32(1));

  // ✅ Both permissions required
  FHE.allowThis(out); // Contract can operate on it
  FHE.allow(out, msg.sender); // User can decrypt it

  _result = out;
}
```

---

## Permission Requirements Summary

| Permission Pattern | Contract Can Use | User Can Decrypt |
| ------------------ | ---------------- | ---------------- |
| Neither            | No               | No               |
| Only `allowThis()` | Yes              | **No**           |
| Only `allow(user)` | No               | **No**           |
| Both               | Yes              | **Yes**          |

{% hint style="danger" %}
**Critical Rule:** For user decryption to work, you need **BOTH**:

1. `FHE.allowThis(ciphertext)` — authorizes the contract
2. `FHE.allow(ciphertext, user)` — authorizes the specific user
{% endhint %}

---

## Advanced: Cross-Contract Permission

If you need to pass a handle to another contract for computation:

```solidity
// Option 1: Permanent permission to another contract
FHE.allow(out, targetContractAddress);

// Option 2: Transient permission (for same-transaction calls)
FHE.allowTransient(out, targetContractAddress);
```

This is a separate topic, but the principle is the same: explicit permission grants are always required.

{% hint style="warning" %}
**Next:** Another subtle bug is trying to reuse someone else's encrypted input. See
[Chapter 3: Cross-User Proof Binding](03-cross-user-proof-binding.md).
{% endhint %}
