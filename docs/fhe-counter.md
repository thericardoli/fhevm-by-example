# FHE Counter: Building a Confidential Counter with Encrypted State

## Overview

This example demonstrates how to build a **confidential counter** using FHEVM. Unlike a regular Solidity counter where
anyone can read the value on-chain, this counter keeps its state encrypted at all times. The actual count remains hidden
from validators, other contracts, and observers—only authorized users can decrypt and view the value.

The FHE Counter introduces three fundamental FHEVM concepts:

1. **Encrypted state storage** using `euint32` instead of `uint256`
2. **Input handling** with `FHE.fromExternal()` and input proofs
3. **Permission management** with `FHE.allowThis()` and `FHE.allow()`

This is the "Hello World" of FHEVM development. Mastering these patterns is essential before building more complex
confidential applications like private voting, sealed-bid auctions, or encrypted token balances.

{% hint style="info" %}
**What you'll learn:**

- How encrypted types (`euint32`) differ from regular Solidity integers
- How to accept encrypted inputs with cryptographic proofs
- How to perform homomorphic addition and subtraction
- How to manage ciphertext permissions so users can decrypt results
{% endhint %}

## Prerequisites

- Basic Solidity knowledge (state variables, functions, modifiers)
- Hardhat development environment set up
- Understanding of how counters work in regular Solidity

## Quickstart

### 1. Generate a Standalone Repository

From the generator repo root:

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

You should see output like:

```
FHECounter
  ✓ encrypted count should be uninitialized after deployment
  ✓ increment the counter by 1
  ✓ decrement the counter by 1
```

## Contract Walkthrough

### Imports and Configuration

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract FHECounter is ZamaEthereumConfig {
```

| Import               | Purpose                                                            |
| -------------------- | ------------------------------------------------------------------ |
| `FHE`                | Library with homomorphic operations (`add`, `sub`, `fromExternal`) |
| `euint32`            | Encrypted 32-bit unsigned integer (internal type)                  |
| `externalEuint32`    | Encrypted input from client (requires proof verification)          |
| `ZamaEthereumConfig` | Network configuration for the FHEVM coprocessor                    |

The contract inherits from `ZamaEthereumConfig` to connect to the FHE coprocessor on the target network.

### State Variables

```solidity
euint32 private _count;
```

This is the core difference from a regular counter. Instead of `uint256 public count`, we use:

- **`euint32`**: An encrypted 32-bit integer. The actual value is never stored in plaintext on-chain.
- **`private`**: While the ciphertext handle is technically visible, making it private signals intent and follows best
  practices.

{% hint style="info" %}
**Why `euint32` instead of `euint256`?** Smaller encrypted types are more gas-efficient. Use the
smallest type that fits your data range. FHEVM supports `euint8`, `euint16`, `euint32`, `euint64`, `euint128`, and
`euint256`.
{% endhint %}

### getCount()

```solidity
function getCount() external view returns (euint32) {
  return _count;
}
```

This returns the **encrypted handle**, not the plaintext value. The handle is a `bytes32` identifier that points to the
actual ciphertext stored by the FHE coprocessor.

{% hint style="warning" %}
**Common Mistake:** Expecting `getCount()` to return a readable number. It returns an opaque
handle. To see the actual value, users must decrypt it off-chain using the FHEVM SDK.
{% endhint %}

### increment()

```solidity
function increment(externalEuint32 inputEuint32, bytes calldata inputProof) external {
  euint32 encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);

  _count = FHE.add(_count, encryptedEuint32);

  FHE.allowThis(_count);
  FHE.allow(_count, msg.sender);
}
```

This function has four key parts:

#### 1. Input Verification

```solidity
euint32 encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
```

`FHE.fromExternal()` verifies the zero-knowledge proof and converts the external handle to an internal `euint32`. The
proof ensures:

- The ciphertext was encrypted correctly
- The encryption was bound to this specific contract and sender

{% hint style="danger" %}
**Security Note:** Never skip input proof verification. Without it, attackers could submit
malformed ciphertexts that cause undefined behavior.
{% endhint %}

#### 2. Homomorphic Addition

```solidity
_count = FHE.add(_count, encryptedEuint32);
```

`FHE.add()` performs addition on encrypted values without decrypting them. The coprocessor computes the result, and a
new ciphertext is returned. Neither the contract nor the validators ever see the plaintext values.

#### 3. Contract Permission

```solidity
FHE.allowThis(_count);
```

This grants the **contract itself** permission to use `_count` in future operations. Without this, subsequent calls to
`increment()` or `decrement()` would fail because the contract wouldn't have permission to read its own state.

#### 4. User Permission

```solidity
FHE.allow(_count, msg.sender);
```

This grants `msg.sender` permission to decrypt `_count`. Without this, the user could increment the counter but never
see the result.

{% hint style="success" %}
**Best Practice:** Always call both `FHE.allowThis()` and `FHE.allow()` when storing
encrypted state that users need to read.
{% endhint %}

### decrement()

```solidity
function decrement(externalEuint32 inputEuint32, bytes calldata inputProof) external {
  euint32 encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);

  _count = FHE.sub(_count, encryptedEuint32);

  FHE.allowThis(_count);
  FHE.allow(_count, msg.sender);
}
```

This is identical to `increment()` except it uses `FHE.sub()` for subtraction instead of `FHE.add()`.

{% hint style="warning" %}
**Production Note:** This example omits overflow/underflow checks for simplicity. In
production, you should implement range checks to prevent underflow (e.g., decrementing below zero).
{% endhint %}

## Tests Walkthrough

The test suite demonstrates how to interact with encrypted contracts from TypeScript.

### Test Setup

```typescript
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";

async function deployFixture() {
  const factory = await ethers.getContractFactory("FHECounter");
  const fheCounterContract = await factory.deploy();
  const fheCounterContractAddress = await fheCounterContract.getAddress();
  return { fheCounterContract, fheCounterContractAddress };
}
```

The `fhevm` object from the Hardhat plugin provides encryption and decryption utilities.

### Success Cases

#### ✅ Initial State is Uninitialized

```typescript
it("encrypted count should be uninitialized after deployment", async function () {
  const encryptedCount = await fheCounterContract.getCount();
  expect(encryptedCount).to.eq(ethers.ZeroHash);
});
```

Before any increments, `_count` returns `bytes32(0)` because no ciphertext has been stored yet. This is the "zero value"
for encrypted types.

#### ✅ Increment the Counter

```typescript
it("increment the counter by 1", async function () {
  // Step 1: Encrypt the value "1"
  const encryptedOne = await fhevm
    .createEncryptedInput(fheCounterContractAddress, signers.alice.address)
    .add32(1)
    .encrypt();

  // Step 2: Call increment with the encrypted input and proof
  await fheCounterContract.connect(signers.alice).increment(encryptedOne.handles[0], encryptedOne.inputProof);

  // Step 3: Decrypt and verify
  const encryptedCount = await fheCounterContract.getCount();
  const clearCount = await fhevm.userDecryptEuint(
    FhevmType.euint32,
    encryptedCount,
    fheCounterContractAddress,
    signers.alice,
  );

  expect(clearCount).to.eq(1);
});
```

This test shows the complete flow:

1. **Client-side encryption**: `fhevm.createEncryptedInput()` encrypts the value and generates a proof
2. **Contract call**: Pass the handle and proof to the contract
3. **User decryption**: `fhevm.userDecryptEuint()` decrypts the result (only works because `FHE.allow()` was called)

{% hint style="info" %}
**Why `createEncryptedInput()` needs both addresses:** The proof is bound to a specific
`(contract, sender)` pair to prevent replay attacks where someone reuses your encrypted input in a different context.
{% endhint %}

#### ✅ Decrement the Counter

```typescript
it("decrement the counter by 1", async function () {
  // First increment to 1
  await fheCounterContract.connect(signers.alice).increment(encryptedOne.handles[0], encryptedOne.inputProof);

  // Then decrement back to 0
  await fheCounterContract.connect(signers.alice).decrement(encryptedOne.handles[0], encryptedOne.inputProof);

  const clearCount = await fhevm.userDecryptEuint(/* ... */);
  expect(clearCount).to.eq(0);
});
```

This test verifies that `FHE.sub()` correctly subtracts encrypted values.

## Key Takeaways

1. **Encrypted state uses handles, not values**: `euint32` stores a reference to ciphertext, not the number itself.

2. **Input proofs prevent cheating**: `FHE.fromExternal()` verifies that encrypted inputs were created honestly and for
   this specific context.

3. **Permissions are mandatory**: Without `FHE.allowThis()`, the contract can't use its own encrypted state. Without
   `FHE.allow()`, users can't decrypt results.

4. **Operations happen on ciphertexts**: `FHE.add()` and `FHE.sub()` compute on encrypted data without revealing the
   plaintext.

5. **Decryption is off-chain**: The contract never sees plaintext. Users decrypt locally using the FHEVM SDK.

## Troubleshooting

### "Invalid proof" error when calling increment

**Cause:** The input proof doesn't match the `(contractAddress, senderAddress)` pair.

**Solution:** Ensure `createEncryptedInput()` uses the exact contract address and the address of the account that will
send the transaction:

```typescript
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, signers.alice.address) // Must match tx sender
  .add32(value)
  .encrypt();
```

### User cannot decrypt the counter value

**Cause:** The contract didn't call `FHE.allow(_count, msg.sender)` to grant decryption permission.

**Solution:** Ensure every function that modifies encrypted state grants permission to the user:

```solidity
FHE.allowThis(_count);        // Contract can use it
FHE.allow(_count, msg.sender); // User can decrypt it
```

### `getCount()` returns `0x000...000` after incrementing

**Cause:** This is expected if you're looking at the raw return value. Encrypted handles look like zero-padded bytes32.

**Solution:** This isn't an error. Use `fhevm.userDecryptEuint()` to see the actual value.

## Further Reading

- [FHE Add](./fheadd.md) - Adding two encrypted values with multi-user permissions
- [FHE If-Then-Else](./fheifthenelse.md) - Conditional logic with encrypted comparisons
- [Access Control](./access-control.md) - Advanced permission patterns
- [Input Proofs Deep Dive](./input-proof/README.md) - Understanding proof verification

---
