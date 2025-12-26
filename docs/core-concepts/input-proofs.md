# Input Proofs

This page explains why encrypted inputs require proof verification and how to use them correctly.

## The Problem

When a user sends an encrypted value to a contract, how does the contract know:

1. The encryption is valid?
2. The value was encrypted for this specific contract?
3. The value was encrypted by the transaction sender?

Without verification, an attacker could:

- **Replay attacks**: Reuse encrypted values from other transactions
- **Contract confusion**: Use values encrypted for different contracts
- **Identity theft**: Use values encrypted by other users

## The Solution: Input Proofs

Every encrypted input comes with a **proof** that binds it to:

- The **contract address** that will receive it
- The **user address** that encrypted it

```
┌─────────────────────────────────────────────────────────────────┐
│                        Input Proof Binding                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   Encrypted Value ◄────────── bound to ──────────► Contract     │
│                                                      Address    │
│         │                                                       │
│         │                                                       │
│         └────────────────── bound to ──────────────► User       │
│                                                      Address    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Creating Encrypted Inputs

On the client side, use the FHEVM SDK to create encrypted inputs:

```typescript
import { fhevm } from "hardhat";

async function encryptValue(
  contractAddress: string,
  userAddress: string,
  value: number
) {
  // Create encrypted input bound to contract AND user
  const encrypted = await fhevm
    .createEncryptedInput(contractAddress, userAddress)
    .add32(value)  // Add a uint32 value
    .encrypt();

  return {
    handle: encrypted.handles[0],
    proof: encrypted.inputProof,
  };
}
```

### Adding Multiple Values

You can encrypt multiple values in one input:

```typescript
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, userAddress)
  .add32(amount)     // First value
  .add64(timestamp)  // Second value
  .addBool(flag)     // Third value
  .encrypt();

// Access each handle
const amountHandle = encrypted.handles[0];
const timestampHandle = encrypted.handles[1];
const flagHandle = encrypted.handles[2];

// All share the same proof
const proof = encrypted.inputProof;
```

## Verifying Input Proofs

In your contract, use `FHE.fromExternal` to verify and import encrypted inputs:

```solidity
function deposit(externalEuint32 amount, bytes calldata inputProof) external {
    // Verify proof and convert to euint32
    euint32 value = FHE.fromExternal(amount, inputProof);
    
    // Now you can use `value` in FHE operations
    _balance = FHE.add(_balance, value);
    
    // Grant permissions
    FHE.allowThis(_balance);
    FHE.allow(_balance, msg.sender);
}
```

### What `FHE.fromExternal` Does

1. **Verifies** the proof is valid
2. **Checks** the proof binds to `address(this)` (the contract)
3. **Checks** the proof binds to `msg.sender` (the caller)
4. **Returns** a usable `euint32` handle

{% hint style="danger" %}
**If verification fails:**

`FHE.fromExternal` will **revert** if:
- The proof is invalid
- The contract address doesn't match
- The sender address doesn't match
{% endhint %}

## Common Mistakes

### Mistake 1: Wrong Sender

```typescript
// Alice creates the encrypted input
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, alice.address)  // Bound to Alice
  .add32(100)
  .encrypt();

// Bob tries to use it - WILL REVERT!
await contract
  .connect(bob)  // Wrong sender!
  .deposit(encrypted.handles[0], encrypted.inputProof);
```

{% hint style="warning" %}
**Fix:** The signer of the transaction must match the address used in `createEncryptedInput`.
{% endhint %}

### Mistake 2: Wrong Contract

```typescript
// Encrypted for ContractA
const encrypted = await fhevm
  .createEncryptedInput(contractA.address, alice.address)
  .add32(100)
  .encrypt();

// Used with ContractB - WILL REVERT!
await contractB
  .connect(alice)
  .deposit(encrypted.handles[0], encrypted.inputProof);
```

{% hint style="warning" %}
**Fix:** Generate new encrypted inputs for each contract you interact with.
{% endhint %}

### Mistake 3: Reusing Proofs

```typescript
// First transaction - works
await contract.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);

// Second transaction with same proof - behavior depends on contract logic
// The proof itself is still valid, but the handle might already be consumed
await contract.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);
```

{% hint style="info" %}
**Note:** While proofs can technically be reused, each encrypted input should typically be used once. Design your contract logic accordingly.
{% endhint %}

## Multiple Inputs in One Transaction

When your function accepts multiple encrypted values:

```solidity
function transfer(
    address to,
    externalEuint32 amount,
    externalEuint64 nonce,
    bytes calldata inputProof  // Single proof for all inputs
) external {
    euint32 amountValue = FHE.fromExternal(amount, inputProof);
    euint64 nonceValue = FHE.fromExternal(nonce, inputProof);
    
    // Use both values...
}
```

```typescript
// Encrypt multiple values
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, alice.address)
  .add32(100)   // amount
  .add64(12345) // nonce
  .encrypt();

await contract.connect(alice).transfer(
  bob.address,
  encrypted.handles[0],  // amount
  encrypted.handles[1],  // nonce
  encrypted.inputProof   // single proof
);
```

## Security Best Practices

### 1. Always Use `FHE.fromExternal`

Never trust raw `externalEuint32` parameters without verification:

```solidity
// ❌ WRONG - no proof verification
function badDeposit(externalEuint32 amount) external {
    // DON'T DO THIS
}

// ✅ CORRECT - always verify
function goodDeposit(externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    // Safe to use
}
```

### 2. Proof Verification is Automatic

You don't need to manually check addresses - `FHE.fromExternal` does it for you. If the function doesn't revert, the proof is valid.

### 3. One Proof Per Transaction

All encrypted inputs in a single function call share one proof. This is efficient and secure.

---

**Next:** [Permission System (ACL)](permission-system.md)
