# 5. Public Decrypt Pitfalls: Proof Verification and Information Leakage

## Overview

`FHE.makePubliclyDecryptable(x)` enables anyone to decrypt a ciphertext through the relayer/KMS. This is useful for:

- Game outcomes that need to be revealed
- Auction results
- Any scenario where a value should become public

**However, public decryption has two critical pitfalls that many developers miss.**

---

## Pitfall #1: Missing Proof Verification

### The Problem

Public decryption is a two-step process:

1. **Off-chain**: Call `fhevm.publicDecrypt([handle])` to get:
   - `abiEncodedClearValues` — the decrypted plaintext
   - `decryptionProof` — cryptographic proof that the plaintext is correct
2. **On-chain**: Verify the proof with `FHE.checkSignatures()`

**If you skip step 2, anyone can submit fake plaintext values.**

### The Anti-Pattern Code

```solidity
// ❌ BAD: No proof verification
function badFinalizePublicBoolNoProofCheck(
  bytes calldata abiEncodedClearBool,
  bytes calldata decryptionProof
) external {
  decryptionProof; // Ignored!
  bool clear = abi.decode(abiEncodedClearBool, (bool));
  lastRevealedBool = clear; // Accepts ANY value
  lastBranch = clear ? 1 : 2;
}

// ✅ GOOD: Verifies the proof
function goodFinalizePublicBoolWithProofCheck(
  bytes calldata abiEncodedClearBool,
  bytes calldata decryptionProof
) external {
  bytes32[] memory cts = new bytes32[](1);
  cts[0] = FHE.toBytes32(_publicBool);
  FHE.checkSignatures(cts, abiEncodedClearBool, decryptionProof); // Verify!

  bool clear = abi.decode(abiEncodedClearBool, (bool));
  lastRevealedBool = clear;
  lastBranch = clear ? 1 : 2;
}
```

### Test: Forged Values Are Accepted Without Verification

```typescript
it("unverified public decrypt: forged clear value should succeed (bad) but revert when verified (good)", async function () {
  const { contract } = await deployFixture();

  // Create a publicly decryptable bool
  await contract.connect(signers.owner).createPublicBool();
  const handle = await contract.publicBool();

  // Get the real decryption
  const publicDecryptResults = await fhevm.publicDecrypt([handle]);
  const clear = publicDecryptResults.clearValues[handle] as boolean;

  // Forge the OPPOSITE value
  const forgedAbi = EthersT.AbiCoder.defaultAbiCoder().encode(["bool"], [!clear]);

  // ❌ Bad function accepts forged value
  await contract.badFinalizePublicBoolNoProofCheck(forgedAbi, "0x");
  expect(await contract.lastRevealedBool()).to.eq(!clear); // Wrong value accepted!

  // ✅ Good function rejects forged value
  await expect(
    contract.goodFinalizePublicBoolWithProofCheck(forgedAbi, publicDecryptResults.decryptionProof),
  ).to.be.revertedWithCustomError(
    { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
    "KMSInvalidSigner",
  );
});
```

### The Impact

Without proof verification, an attacker can:

- **Manipulate game outcomes**: Submit "I won" regardless of actual result
- **Steal funds**: Claim they had the winning bid in an auction
- **Corrupt state**: Force any branch of conditional logic

{% hint style="danger" %} **Rule:** ALWAYS call `FHE.checkSignatures()` when processing public decrypt results. No
exceptions. {% endhint %}

---

## Pitfall #2: Information Leakage After Verification

### The Problem

Verifying the proof only ensures **the plaintext is authentic**. It doesn't prevent **you from leaking that plaintext**.

Common leakage patterns:

1. **Storing plaintext in public state**
2. **Emitting plaintext in events**
3. **Using plaintext in observable branches**
4. **Loop iterations depending on plaintext**

### Leakage Example: Public State and Events

```solidity
function goodFinalizePublicBoolWithProofCheck(...) external {
  FHE.checkSignatures(...); // ✅ Verified

  bool clear = abi.decode(abiEncodedClearBool, (bool));

  // ❌ LEAKAGE: storing plaintext publicly
  lastRevealedBool = clear;

  // ❌ LEAKAGE: branch observable via state
  lastBranch = clear ? 1 : 2;
}
```

Even with valid proof verification, `lastRevealedBool` and `lastBranch` are public state—anyone can read the plaintext.

**This may be intentional** (e.g., revealing a game outcome), but many developers do this accidentally for values that
should remain confidential.

---

## Pitfall #3: Plaintext-Dependent Loops

### The Problem

This is a classic FHE security issue: **loop iteration counts reveal secret values**.

```solidity
function badLoopDependsOnClear(bytes calldata abiEncodedClearUint8, bytes calldata decryptionProof) external {
  // ✅ Proof is verified
  bytes32[] memory cts = new bytes32[](1);
  cts[0] = FHE.toBytes32(_loopSecret);
  FHE.checkSignatures(cts, abiEncodedClearUint8, decryptionProof);

  uint8 clear = abi.decode(abiEncodedClearUint8, (uint8));

  // ❌ LEAKAGE: loop count depends on secret
  uint256 i = 0;
  for (; i < 255; ++i) {
    if (i == clear) break;
  }
  lastLoopIters = i; // Stores the secret value!
}
```

### Test: Loop Leaks the Plaintext

```typescript
it("loop depending on revealed value: the plaintext drives the loop (leak)", async function () {
  const { contract } = await deployFixture();

  await contract.createLoopSecret(8);
  const handle = await contract.loopSecret();

  const publicDecryptResults = await fhevm.publicDecrypt([handle]);
  const clear = publicDecryptResults.clearValues[handle] as bigint;

  await contract.badLoopDependsOnClear(
    publicDecryptResults.abiEncodedClearValues,
    publicDecryptResults.decryptionProof,
  );

  // The loop count equals the secret!
  expect(await contract.lastLoopIters()).to.eq(clear);
});
```

### Why This Matters

Even if you don't store `lastLoopIters`, observers can infer the value from:

- **Gas consumption**: More iterations = more gas
- **Execution traces**: Debuggers/indexers can see the loop count
- **Transaction timing**: Different iteration counts may have measurable timing differences

### The Fix: Constant-Time Operations

```solidity
// ✅ CORRECT: Fixed iteration count
function constantTimeProcess(uint8 clear) internal {
  uint256 result = 0;
  for (uint256 i = 0; i < 256; ++i) {
    // Always iterate the same number of times
    // Use conditional assignment instead of early exit
    if (i == clear) {
      result = i;
    }
  }
  // Or better: use FHE.select() in the encrypted domain
}
```

For most use cases, prefer `FHE.select()` to keep operations in the encrypted domain:

```solidity
// ✅ BEST: Stay in encrypted domain
euint32 result = FHE.select(condition, valueIfTrue, valueIfFalse);
```

---

## Summary: Public Decrypt Checklist

| Step                      | What to check                                             | Consequence of failure                  |
| ------------------------- | --------------------------------------------------------- | --------------------------------------- |
| **Verify proof**          | Always call `FHE.checkSignatures()`                       | Attackers can submit fake values        |
| **Audit state writes**    | Don't store plaintext unless intentionally public         | Accidental information disclosure       |
| **Audit events**          | Don't emit plaintext unless intentionally public          | Plaintext visible in logs               |
| **Audit control flow**    | Don't branch on plaintext if branches are observable      | Side-channel leakage                    |
| **Audit loops**           | Don't use plaintext as loop bound or break condition      | Gas/timing side-channel reveals secrets |
| **Consider alternatives** | Can you stay in the encrypted domain with `FHE.select()`? | Avoid decryption entirely when possible |

{% hint style="warning" %} **Next:** Ready to run the examples yourself? See
[Chapter 6: How to Run Tests and Tasks](06-how-to-run-tests-and-tasks.md). {% endhint %}
