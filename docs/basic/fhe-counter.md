---
description: "Your first FHEVM contract: encrypted state, encrypted inputs, and the permission system."
---

# FHE Counter

This is the **"Hello World"** of FHEVM development. You'll build a counter that stores its value encrypted on-chain, accepts encrypted inputs, and lets authorized users decrypt the result.

## What You Will Learn

- What encrypted types (`euint32`) actually are (ciphertext handles)
- Why `FHE.fromExternal(...)` requires an **input proof**
- The two permissions required for user decryption: `FHE.allowThis` and `FHE.allow`

## Prerequisites

- Basic Solidity knowledge
- Familiarity with Hardhat

## Core Concepts

### Encrypted Types Are Handles, Not Values

In FHEVM, `euint32` is **not** a 32-bit integer. It's a **handle** — a reference to ciphertext stored by the FHE coprocessor.

```solidity
euint32 private _count;  // This is a handle (bytes32), not an integer
```

**Key insight**: When a function returns `euint32`, it returns a handle. The actual encrypted data lives elsewhere. You cannot "read" the value directly — you need decryption permission.

### Input Proofs: Why They Exist

When users submit encrypted data, how does the contract know it's valid? That's what **input proofs** solve.

```solidity
function increment(externalEuint32 input, bytes calldata inputProof) external {
    euint32 x = FHE.fromExternal(input, inputProof);
    // ...
}
```

The proof binds the ciphertext to:
- **Contract address**: This specific contract
- **Sender address**: This specific user

**Why this matters**: Without proofs, Alice could intercept Bob's encrypted input and submit it as her own. The proof prevents this "forwarding attack."

### The Permission System

FHEVM uses a capability-based permission system. Two functions control who can use a handle:

| Function | Purpose |
|----------|---------|
| `FHE.allowThis(handle)` | Grants the contract persistent permission |
| `FHE.allow(handle, address)` | Grants an address decryption permission |

**Critical rule**: For user decryption to work, BOTH must be called.

## Contract Walkthrough

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract FHECounter is ZamaEthereumConfig {
    euint32 private _count;  // Handle to encrypted count

    function getCount() external view returns (euint32) {
        return _count;  // Returns handle, NOT plaintext
    }

    function increment(externalEuint32 inputEuint32, bytes calldata inputProof) external {
        // 1. Import external ciphertext with proof verification
        euint32 encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);

        // 2. Compute on ciphertexts — no plaintext exposed
        _count = FHE.add(_count, encryptedEuint32);

        // 3. Grant permissions for future use
        FHE.allowThis(_count);           // Contract can use handle in future txs
        FHE.allow(_count, msg.sender);   // Caller can decrypt
    }

    function decrement(externalEuint32 inputEuint32, bytes calldata inputProof) external {
        euint32 encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
        _count = FHE.sub(_count, encryptedEuint32);
        FHE.allowThis(_count);
        FHE.allow(_count, msg.sender);
    }
}
```

### Why Each Line Matters

**Line: `FHE.fromExternal(inputEuint32, inputProof)`**
- Verifies the input proof
- Converts external handle to internal handle
- Reverts if proof is invalid

**Line: `_count = FHE.add(_count, encryptedEuint32)`**
- Returns a **new handle** (not in-place modification)
- The old `_count` handle is still valid but points to old ciphertext

**Line: `FHE.allowThis(_count)`**
- Why needed? `FHE.add` returns a new handle with only transient permission
- Without this, the contract loses access after the transaction ends

**Line: `FHE.allow(_count, msg.sender)`**
- Grants the caller decryption rights
- Without this, the caller sees the handle but cannot decrypt it

## Quick Start

### Generate and Build

```bash
# From generator repo root
npm run create-example basic output/basic

cd output/basic
npm install
npm run compile
npm run test
```

### Deploy to Localhost

```bash
# Terminal 1: Start local node
npx hardhat node

# Terminal 2: Deploy
npx hardhat deploy --network localhost
```

### Deploy to Sepolia

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat deploy --network sepolia
```

### Interact via Tasks

```bash
# View current count (decrypts the value)
npx hardhat --network localhost task:decrypt-count

# Increment by 5
npx hardhat --network localhost task:increment --value 5

# Decrement by 2
npx hardhat --network localhost task:decrement --value 2

# View updated count
npx hardhat --network localhost task:decrypt-count
```

## Common Pitfalls

### Pitfall 1: Forgetting `FHE.allowThis`

**Symptom**: First transaction succeeds, second transaction fails with permission error.

**Why**: New handles only have transient permission within the current transaction.

```solidity
// ❌ Wrong: Missing allowThis
function bad(externalEuint32 input, bytes calldata proof) external {
    euint32 x = FHE.fromExternal(input, proof);
    _count = FHE.add(_count, x);
    FHE.allow(_count, msg.sender);
    // Next tx: contract can't access _count!
}

// ✅ Correct: Include allowThis
function good(externalEuint32 input, bytes calldata proof) external {
    euint32 x = FHE.fromExternal(input, proof);
    _count = FHE.add(_count, x);
    FHE.allowThis(_count);  // Critical!
    FHE.allow(_count, msg.sender);
}
```

### Pitfall 2: Forgetting `FHE.allow`

**Symptom**: Transaction succeeds, but user cannot decrypt the result.

**Why**: The user has no decryption permission on the handle.

### Pitfall 3: Wrong Sender in Input Proof

**Symptom**: `FHE.fromExternal` reverts.

**Why**: The proof was created with a different sender address than `msg.sender`.

```typescript
// ❌ Wrong: Alice creates proof, Bob sends tx
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, alice.address)  // Alice
  .add32(value)
  .encrypt();
await contract.connect(bob).increment(encrypted.handles[0], encrypted.inputProof);  // Bob sends

// ✅ Correct: Same signer throughout
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, bob.address)  // Bob
  .add32(value)
  .encrypt();
await contract.connect(bob).increment(encrypted.handles[0], encrypted.inputProof);  // Bob sends
```

## Security Considerations

### What This Contract Protects

- ✅ Counter value is always encrypted
- ✅ Computation happens on ciphertexts
- ✅ Only authorized addresses can decrypt

### What This Contract Does NOT Protect

- ❌ Transaction existence is public (observers see "something happened")
- ❌ Function calls are visible (observers see `increment` was called)
- ❌ No overflow/underflow protection (add checks for production)

## Exercises

1. **Test the permission pitfall**: Remove `FHE.allowThis` and verify the second transaction fails
2. **Add a reset function**: Implement `reset()` that sets `_count` to encrypted zero
3. **Add access control**: Only allow the contract owner to decrement

## Next Steps

Now that you understand handles, input proofs, and permissions, continue to:
- [FHE Addition](fhe-add.md) — Deeper dive into encrypted arithmetic
- [FHE Select](fhe-select.md) — Encrypted conditionals without branching
