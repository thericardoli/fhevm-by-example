# Input & Encryption

This section covers how to accept encrypted inputs from users and why input proofs are essential for security.

## The Challenge

In traditional smart contracts, users send plaintext values:

```solidity
function transfer(address to, uint256 amount) external {
  // amount is visible to everyone
}
```

In FHEVM, we want to accept **encrypted** values. But how do we ensure:

1. The encrypted value was actually created by the sender?
2. The value wasn't copied from another transaction (replay attack)?
3. The encryption was done correctly?

## The Solution: Input Proofs

FHEVM uses **input proofs** to bind encrypted values to a specific `(contract, sender)` pair.

{% hint style="warning" %} **Critical Security Concept**

Without input proofs, an attacker could copy your encrypted bid from one auction and submit it to another. Input proofs
make this impossible. {% endhint %}

### How It Works

```
┌─────────────────────────────────────────────────────────────┐
│                     Client Side                              │
├─────────────────────────────────────────────────────────────┤
│  1. User creates encrypted input:                           │
│     createEncryptedInput(contractAddress, userAddress)      │
│                                                             │
│  2. Add values to encrypt:                                  │
│     input.add32(amount)                                     │
│                                                             │
│  3. Encrypt and get proof:                                  │
│     const { handles, inputProof } = await input.encrypt()   │
│                                                             │
│  4. Send transaction with handles + proof                   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Contract Side                             │
├─────────────────────────────────────────────────────────────┤
│  function deposit(externalEuint32 amount, bytes proof) {    │
│      // Verify proof and get usable handle                  │
│      euint32 value = FHE.fromExternal(amount, proof);       │
│                                                             │
│      // Now safe to use in FHE operations                   │
│      _balance = FHE.add(_balance, value);                   │
│  }                                                          │
└─────────────────────────────────────────────────────────────┘
```

For the complete explanation, see [Input Proofs](input-proofs.md).

## Examples in This Section

### [Encrypt Single Value](encrypt-single-value.md)

The simplest case: accepting one encrypted value.

- Creating encrypted inputs in TypeScript
- Verifying with `FHE.fromExternal()`
- Complete client + contract code

### [Encrypt Multiple Values](encrypt-multiple-values.md)

Handling multiple encrypted values in one transaction.

- Batching multiple values efficiently
- Unpacking handles on the contract side
- Gas optimization considerations

## Key Patterns

### Client-Side Encryption

```typescript
// Create input builder bound to contract and sender
const input = await fhevm.createEncryptedInput(contractAddress, signerAddress);

// Add value(s) to encrypt
input.add32(amount); // for euint32

// Encrypt and get proof
const { handles, inputProof } = await input.encrypt();

// Send transaction
await contract.deposit(handles[0], inputProof);
```

### Contract-Side Verification

```solidity
function deposit(externalEuint32 encryptedAmount, bytes calldata inputProof) external {
  // This verifies the proof and returns a usable handle
  euint32 amount = FHE.fromExternal(encryptedAmount, inputProof);

  // Safe to use in computations
  _balance = FHE.add(_balance, amount);

  // Don't forget permissions!
  FHE.allowThis(_balance);
  FHE.allow(_balance, msg.sender);
}
```

## Common Mistakes

{% hint style="danger" %} **Wrong Sender**

If Alice creates the encrypted input but Bob sends the transaction, `FHE.fromExternal` will revert. The proof is bound
to the sender's address. {% endhint %}

{% hint style="danger" %} **Wrong Contract**

If you create a proof for Contract A but send it to Contract B, verification will fail. The proof is bound to the
contract address. {% endhint %}

See [Input Proof Mistakes](../../anti-patterns/input-proof-mistakes.md) for more examples.

## Next Steps

After understanding input handling:

1. Learn how the [Permission System](../permissions/README.md) controls access to encrypted data
2. Explore [Decryption](../decryption/README.md) to understand how to reveal values
3. Review [Input Proof Mistakes](../../anti-patterns/input-proof-mistakes.md) to avoid common errors
