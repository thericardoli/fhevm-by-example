# FHE Add: Multi-User Computation on Encrypted Values

## Overview

This example demonstrates **homomorphic addition** with a twist: one user provides the encrypted inputs, but a
_different_ user triggers the computation and receives the result. This pattern is fundamental to understanding how FHE
permissions work in multi-user scenarios.

In regular smart contracts, if Alice stores private data, Bob cannot use it without Alice's explicit approval per
transaction. But with FHEVM, Alice can grant the **contract** permission to use her encrypted data, allowing anyone to
trigger computations—while still controlling who can decrypt the results.

This example answers a critical question: **"If Alice encrypts the inputs, how can Bob compute on them?"**

{% hint style="info" %}
**What you'll learn:**

- How contract-level permissions differ from user-level permissions
- Why `FHE.allowThis()` enables computation by any caller
- How ephemeral (transaction-scoped) permissions work
- Why the person who calls `computeAPlusB()` gets decryption rights
{% endhint %}

## Quickstart

### 1. Generate a Standalone Repository

```bash
npm run create-example basic output/basic
```

### 2. Install, Compile, and Test

```bash
cd output/basic
npm install
npm run compile
npm run test
```

You should see:

```
FHEAdd
  ✓ a + b should succeed
```

## Contract Walkthrough

### State Variables

```solidity
contract FHEAdd is ZamaEthereumConfig {
  euint8 private _a;
  euint8 private _b;
  euint8 private _a_plus_b;
}
```

Three encrypted 8-bit integers:

- `_a` and `_b`: The operands (set by users)
- `_a_plus_b`: The computed result

{% hint style="info" %}
**Why `euint8`?** This example uses 8-bit integers to keep values small and readable (e.g., 80 + 123 = 203). In
production, you'd choose the type based on your data range.
{% endhint %}

### setA() and setB()

```solidity
function setA(externalEuint8 inputA, bytes calldata inputProof) external {
  _a = FHE.fromExternal(inputA, inputProof);
  FHE.allowThis(_a);
}

function setB(externalEuint8 inputB, bytes calldata inputProof) external {
  _b = FHE.fromExternal(inputB, inputProof);
  FHE.allowThis(_b);
}
```

These setters do two things:

1. **Verify and store** the encrypted input using `FHE.fromExternal()`
2. **Grant contract permission** using `FHE.allowThis()`

{% hint style="warning" %}
**Notice:** There's no `FHE.allow(_a, msg.sender)` here. The setter doesn't grant the caller permission to decrypt `_a`.
Only the contract can use these values.
{% endhint %}

### computeAPlusB() - The Key Function

```solidity
function computeAPlusB() external {
  // The contract performs the addition (contract has permission via allowThis)
  _a_plus_b = FHE.add(_a, _b);

  // Grant permanent permissions for future use
  FHE.allowThis(_a_plus_b);
  FHE.allow(_a_plus_b, msg.sender);
}
```

This is where the permission model becomes interesting:

#### Who can call this function?

**Anyone.** The caller doesn't need permission over `_a` or `_b`. Here's why:

```
┌─────────────────────────────────────────────────────────────┐
│                     Permission Flow                          │
├─────────────────────────────────────────────────────────────┤
│  Alice calls setA() → _a stored → contract gets permission  │
│  Alice calls setB() → _b stored → contract gets permission  │
│                                                             │
│  Bob calls computeAPlusB():                                 │
│    1. Contract reads _a (contract has permission) ✓         │
│    2. Contract reads _b (contract has permission) ✓         │
│    3. FHE.add() creates _a_plus_b                           │
│    4. Contract gets ephemeral permission on _a_plus_b       │
│    5. FHE.allowThis() makes it permanent                    │
│    6. FHE.allow(msg.sender) grants Bob decryption rights    │
│                                                             │
│  Result: Bob can decrypt _a_plus_b, but not _a or _b        │
└─────────────────────────────────────────────────────────────┘
```

#### Ephemeral vs Persistent Permissions

When `FHE.add()` creates `_a_plus_b`, the contract receives an **ephemeral permission**—valid only for the current
transaction. Without `FHE.allowThis(_a_plus_b)`, the contract would lose access to `_a_plus_b` after the transaction
ends.

{% hint style="success" %}
**Best Practice:** Always call `FHE.allowThis()` on newly computed values that you need to store or use in future
transactions.
{% endhint %}

### result()

```solidity
function result() public view returns (euint8) {
  return _a_plus_b;
}
```

Returns the encrypted handle. Only users who were granted permission via `FHE.allow()` can decrypt it.

## Tests Walkthrough

### Test Setup

```typescript
before(async function () {
  const ethSigners = await ethers.getSigners();
  signers = { owner: ethSigners[0], alice: ethSigners[1] };
  bob = ethSigners[2];
});
```

Three actors:

- **Owner**: Deploys the contract
- **Alice**: Sets the encrypted values
- **Bob**: Triggers the computation and decrypts the result

### Success Case: Alice Sets, Bob Computes

```typescript
it("a + b should succeed", async function () {
  const a = 80;
  const b = 123;

  // Alice encrypts and sets `a`
  const inputA = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(a).encrypt();
  await contract.connect(signers.alice).setA(inputA.handles[0], inputA.inputProof);

  // Alice encrypts and sets `b`
  const inputB = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(b).encrypt();
  await contract.connect(signers.alice).setB(inputB.handles[0], inputB.inputProof);

  // Bob triggers the computation (doesn't need permission over _a or _b)
  await contract.connect(bob).computeAPlusB();

  // Bob decrypts the result
  const encryptedResult = await contract.result();
  const clearResult = await fhevm.userDecryptEuint(FhevmType.euint8, encryptedResult, contractAddress, bob);

  expect(clearResult).to.equal(a + b); // 80 + 123 = 203
});
```

#### Key Observations

1. **Alice's encryption is bound to her address**: `createEncryptedInput(contractAddress, signers.alice.address)` means
   Alice must be the one to call `setA()` and `setB()`.

2. **Bob has no permission over `_a` or `_b`**: He cannot decrypt these values even after the computation.

3. **Bob gains permission over `_a_plus_b`**: Because `computeAPlusB()` calls `FHE.allow(_a_plus_b, msg.sender)`, and
   Bob is `msg.sender`.

4. **The computation succeeds because the _contract_ has permission**: `FHE.allowThis(_a)` and `FHE.allowThis(_b)` were
   called in the setters.

{% hint style="info" %}
**Why doesn't Bob need to know `_a` or `_b` to compute?** This is the power of FHE: computation happens on ciphertexts.
Bob triggers the operation, but the actual values remain hidden. He only sees the encrypted result.
{% endhint %}

## Permission Model Deep Dive

### The Three Permission Types

| Permission Type | Function                           | Scope            | Duration        |
| --------------- | ---------------------------------- | ---------------- | --------------- |
| **Contract**    | `FHE.allowThis(handle)`            | Contract itself  | Persistent      |
| **User**        | `FHE.allow(handle, user)`          | Specific address | Persistent      |
| **Transient**   | `FHE.allowTransient(handle, addr)` | Specific address | Current tx only |

### Why This Pattern Matters

This "set-then-compute" pattern enables powerful use cases:

- **Private auctions**: Bidders submit encrypted bids, auctioneer computes winner
- **Blind voting**: Voters submit encrypted votes, contract tallies without revealing
- **Confidential payroll**: HR sets encrypted salaries, employees can only see their own

In each case, the person who _provides_ the data is different from the person who _uses_ the computation result.

## Key Takeaways

1. **Contract permissions enable third-party computation**: When Alice calls `FHE.allowThis(_a)`, she's allowing the
   contract (not other users) to operate on `_a`.

2. **Callers don't need input permissions**: Bob can call `computeAPlusB()` without permission over `_a` or `_b` because
   the _contract_ has permission.

3. **Results go to the caller**: `FHE.allow(_a_plus_b, msg.sender)` grants decryption rights to whoever triggers the
   computation.

4. **Ephemeral permissions need persistence**: New ciphertexts from FHE operations get ephemeral permission. Call
   `FHE.allowThis()` to persist them.

5. **Separation of concerns**: The person who sets data, the person who computes, and the person who reads results can
   all be different.

## Troubleshooting

### Bob's decryption fails with "NotAllowed"

**Cause:** `computeAPlusB()` was called by someone else (not Bob), so Bob wasn't granted permission via
`FHE.allow(_a_plus_b, msg.sender)`.

**Solution:** The user who calls `computeAPlusB()` is the one who gets decryption rights. If Bob needs to decrypt, Bob
must call the function.

### `FHE.add()` reverts with permission error

**Cause:** The contract doesn't have permission over `_a` or `_b`. This happens if `FHE.allowThis()` wasn't called in
the setters.

**Solution:** Ensure every setter grants contract permission:

```solidity
function setA(externalEuint8 inputA, bytes calldata inputProof) external {
  _a = FHE.fromExternal(inputA, inputProof);
  FHE.allowThis(_a); // Don't forget this!
}
```

### Alice can't decrypt the result

**Cause:** Only the caller of `computeAPlusB()` gets permission. If Bob called it, Alice has no access.

**Solution:** This is by design. If you want Alice to also decrypt, add another permission grant:

```solidity
function computeAPlusB() external {
  _a_plus_b = FHE.add(_a, _b);
  FHE.allowThis(_a_plus_b);
  FHE.allow(_a_plus_b, msg.sender);
  // Add more users if needed:
  // FHE.allow(_a_plus_b, aliceAddress);
}
```

## Further Reading

- [FHE Counter](./fhe-counter.md) - Basic encryption and permission concepts
- [FHE If-Then-Else](./fheifthenelse.md) - Conditional logic on encrypted values
- [Access Control](./access-control.md) - Advanced permission patterns with capabilities

---
