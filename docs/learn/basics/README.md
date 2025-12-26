# FHE Basics

This section introduces the fundamental concepts of FHEVM through simple, practical examples.

## What You'll Learn

- How encrypted types (`euint32`, `ebool`) differ from regular Solidity types
- Basic FHE operations: arithmetic, comparison, and conditional selection
- The pattern of input verification → computation → permission granting

## The Encryption Model

Before diving into examples, understand the core idea:

{% hint style="info" %} **FHEVM encrypts data, not computation.**

Your Solidity code runs on validators who never see the actual values. They operate on encrypted data using homomorphic
operations provided by the FHE backend. {% endhint %}

For a deep dive, see [Encryption Model](encryption-model.md).

## Examples in This Section

### [FHE Counter](fhe-counter.md)

The "Hello World" of FHEVM. A simple counter that:

- Stores an encrypted count (`euint32`)
- Accepts encrypted increments with input proofs
- Demonstrates the permission model

**Start here** if you're new to FHEVM.

### [FHE Add](fhe-add.md)

Demonstrates encrypted arithmetic:

- Adding two encrypted values
- Adding encrypted + plaintext values
- Understanding overflow behavior

### [FHE Select](fhe-select.md)

Conditional logic on encrypted data:

- Using `FHE.select(condition, ifTrue, ifFalse)`
- Why you can't use `if` statements with encrypted conditions
- Building complex logic from select operations

## Key Patterns

Every FHEVM function typically follows this pattern:

```solidity
function doSomething(externalEuint32 input, bytes calldata proof) external {
  // 1. Verify and import the encrypted input
  euint32 value = FHE.fromExternal(input, proof);

  // 2. Perform FHE operations
  _state = FHE.add(_state, value);

  // 3. Grant permissions for the new handle
  FHE.allowThis(_state); // Contract can use it later
  FHE.allow(_state, msg.sender); // User can decrypt it
}
```

## Common Questions

**Q: Why can't I just pass `bytes` for encrypted data?**

A: Input proofs prevent replay attacks and ensure the encrypted value was created by the transaction sender. See
[Input Proofs](../encryption/input-proofs.md).

**Q: Why do I need `FHE.allowThis()` after every operation?**

A: Each FHE operation creates a NEW handle with only temporary permissions. Without `allowThis()`, the contract loses
access when the function ends. See [Permission System](../permissions/README.md).

**Q: Can I read encrypted values in a `view` function?**

A: No. Encrypted values can only be decrypted through the decryption mechanisms. See
[Decryption](../decryption/README.md) and [View Function Mistakes](../../anti-patterns/view-function-mistakes.md).

## Next Steps

After completing these basics:

1. Learn about [Ciphertext Handles](../handles/README.md) to understand what `euint32` really stores
2. Explore [Input & Encryption](../encryption/README.md) for handling user inputs
3. Master the [Permission System](../permissions/README.md) to avoid common errors
