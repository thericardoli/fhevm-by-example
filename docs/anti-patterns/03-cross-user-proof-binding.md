# 3. Cross-User Proof Binding: Why You Can't Reuse Someone Else's Input

## The Misconception

A common misunderstanding when building multi-user FHE applications:

> "Alice generated an encrypted input. I can just pass her `(handle, proof)` to Bob's transaction."

**This will fail. Input proofs are cryptographically bound to a specific sender.**

## How Input Proofs Work

When you call `fhevm.createEncryptedInput(contractAddress, userAddress)`, the resulting proof binds at least two things:

1. **`address(this)`** — which contract the ciphertext is meant for
2. **`msg.sender`** — which user is authorized to submit this ciphertext

This binding is verified inside `FHE.fromExternal()`. If the actual `msg.sender` doesn't match the address in the proof,
the transaction reverts.

## The Anti-Pattern Code

```solidity
function crossUserDecrypt(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
  euint32 a = FHE.fromExternal(inputEncrypted, inputProof);
  euint32 out = FHE.add(a, FHE.asEuint32(1));
  FHE.allowThis(out);
  FHE.allow(out, msg.sender);
  _secretOf[msg.sender] = out;
}
```

Notice there's no explicit `require(msg.sender == ...)` check. The function **looks** like it accepts anyone's input.
But `FHE.fromExternal()` enforces the binding internally.

## Test: Proving Cross-User Submission Fails

```typescript
it("crossUserDecrypt: using Alice's (handle, proof) from Bob should revert", async function () {
  const { contract, contractAddress } = await deployFixture();
  const clear = 9;

  // Alice generates the encrypted input
  const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();

  // Bob tries to use Alice's (handle, proof)
  await expect(contract.connect(signers.bob).crossUserDecrypt(enc.handles[0], enc.inputProof)).to.be.reverted;
});
```

### What Happens

1. Alice creates an encrypted input with `createEncryptedInput(contract, alice)`
2. The proof contains a commitment to `alice.address`
3. Bob calls `crossUserDecrypt()` with Alice's `(handle, proof)`
4. Inside `FHE.fromExternal()`, the system checks: "Is `msg.sender` (Bob) equal to the address in the proof (Alice)?"
5. **No** → Transaction reverts

## Why This Binding Exists

Without sender binding, malicious actors could:

1. **Replay attacks**: Capture Alice's encrypted input from a mempool and replay it in a different context
2. **Front-running**: Submit Alice's input before her, potentially in a manipulated state
3. **Input substitution**: Use their own transaction to submit someone else's secret

The proof binding ensures: **Only the intended user can submit their own encrypted data.**

## The Fix: Always Use the Correct Context

When generating encrypted inputs, ensure the user address matches the actual transaction sender:

```typescript
// ✅ Correct: Alice generates and Alice submits
const enc = await fhevm.createEncryptedInput(contractAddress, alice.address).add32(value).encrypt();
await contract.connect(alice).submitValue(enc.handles[0], enc.inputProof);

// ❌ Wrong: Alice generates but Bob submits
const enc = await fhevm.createEncryptedInput(contractAddress, alice.address).add32(value).encrypt();
await contract.connect(bob).submitValue(enc.handles[0], enc.inputProof); // REVERTS
```

## What If You Need Delegation?

If your application requires "submit on behalf of" functionality, you need explicit authorization design:

```solidity
// Option 1: Meta-transaction with signature verification
function submitWithSignature(
  externalEuint32 input,
  bytes calldata proof,
  bytes calldata userSignature
) external {
  // Verify the actual owner signed off on this submission
  address owner = recoverSigner(userSignature, keccak256(abi.encode(input, proof)));
  // The proof must be generated for `owner`, and signature proves consent
  // ...
}

// Option 2: Pre-approved operators
mapping(address => mapping(address => bool)) public operators;

function submitAsOperator(
  address owner,
  externalEuint32 input,
  bytes calldata proof
) external {
  require(operators[owner][msg.sender], "Not authorized operator");
  // The proof must still be generated for `owner`
  // ...
}
```

These patterns require careful design—simply passing around `(handle, proof)` won't work.

## Key Points

| Assumption                                   | Reality                                                |
| -------------------------------------------- | ------------------------------------------------------ |
| `(handle, proof)` is a reusable "encryption" | Proof is bound to a specific `(contract, sender)` pair |
| Anyone can submit any encrypted input        | Only the bound sender can submit                       |
| No explicit check needed                     | `FHE.fromExternal()` enforces binding automatically    |

{% hint style="warning" %}
**Next:** Another subtle exposure risk is declaring encrypted state as `public`. See
[Chapter 4: Public State and Surface Area](04-public-state-and-surface-area.md).
{% endhint %}
