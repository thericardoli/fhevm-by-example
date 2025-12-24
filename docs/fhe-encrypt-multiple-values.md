# Encrypt Multiple Values: Batching Encrypted Inputs

## Overview

This example extends [Encrypt Single Value](fhe-encrypt-single-value.md) to show how to encrypt **multiple values in a
single transaction**. Rather than creating separate encrypted inputs for each value, you can batch multiple values into
one encryption session, producing multiple handles but only one proof.

Batching encrypted inputs is important for:

1. **Gas efficiency**—one proof covers all values, reducing verification overhead
2. **Atomic operations**—all values are bound together and submitted in one transaction
3. **Type diversity**—you can mix different encrypted types (`ebool`, `euint32`, `eaddress`, etc.)

This pattern is common in real applications: a private order might include an encrypted price, quantity, and recipient
address all submitted together.

{% hint style="info" %} 
**What you'll learn:**
- How to add multiple values of different types to one encrypted input
- How handle ordering corresponds to the order of `.add*()` calls
- How a single `inputProof` covers all handles in a session
- How to verify each encrypted value independently 
{% endhint %}

## Quickstart

### 1. Generate a Standalone Repository

From the generator repo root:

```bash
npm run create-example encrypt output/encrypt
```

### 2. Install, Compile, and Test

```bash
cd output/encrypt
npm install
npm run compile
npm run test
```

Expected output:

```text
  EncryptMultipleValues
    ✓ encryption should succeed
```

---

## Contract Walkthrough

### Full Contract

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {
  FHE,
  externalEbool,
  externalEuint32,
  externalEaddress,
  ebool,
  euint32,
  eaddress
} from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract EncryptMultipleValues is ZamaEthereumConfig {
  ebool private _encryptedEbool;
  euint32 private _encryptedEuint32;
  eaddress private _encryptedEaddress;

  constructor() {}

  function initialize(
    externalEbool inputEbool,
    externalEuint32 inputEuint32,
    externalEaddress inputEaddress,
    bytes calldata inputProof
  ) external {
    _encryptedEbool = FHE.fromExternal(inputEbool, inputProof);
    _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
    _encryptedEaddress = FHE.fromExternal(inputEaddress, inputProof);

    FHE.allowThis(_encryptedEbool);
    FHE.allow(_encryptedEbool, msg.sender);

    FHE.allowThis(_encryptedEuint32);
    FHE.allow(_encryptedEuint32, msg.sender);

    FHE.allowThis(_encryptedEaddress);
    FHE.allow(_encryptedEaddress, msg.sender);
  }

  function encryptedBool() public view returns (ebool) {
    return _encryptedEbool;
  }

  function encryptedUint32() public view returns (euint32) {
    return _encryptedEuint32;
  }

  function encryptedAddress() public view returns (eaddress) {
    return _encryptedEaddress;
  }
}
```

### Multiple External Types

Notice the imports include multiple external and internal types:

```solidity
import {
  FHE,
  externalEbool, // Input handle for encrypted boolean
  externalEuint32, // Input handle for encrypted uint32
  externalEaddress, // Input handle for encrypted address
  ebool, // Internal encrypted boolean
  euint32, // Internal encrypted uint32
  eaddress // Internal encrypted address
} from "@fhevm/solidity/lib/FHE.sol";
```

Each encrypted type has a corresponding `external*` variant for function parameters.

### The `initialize` Function

```solidity
function initialize(
    externalEbool inputEbool,
    externalEuint32 inputEuint32,
    externalEaddress inputEaddress,
    bytes calldata inputProof        // Single proof for all handles
) external {
```

Key observation: **one `inputProof` covers all three handles**. This works because all handles were created in the same
encryption session on the client.

### Converting Each Handle

```solidity
_encryptedEbool = FHE.fromExternal(inputEbool, inputProof);
_encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
_encryptedEaddress = FHE.fromExternal(inputEaddress, inputProof);
```

Each `FHE.fromExternal()` call verifies that:

1. The specific handle is included in the proof
2. The handle is bound to this contract
3. The handle is bound to `msg.sender`

### Permission Setup for Multiple Values

```solidity
// Each encrypted value needs its own permissions
FHE.allowThis(_encryptedEbool);
FHE.allow(_encryptedEbool, msg.sender);

FHE.allowThis(_encryptedEuint32);
FHE.allow(_encryptedEuint32, msg.sender);

FHE.allowThis(_encryptedEaddress);
FHE.allow(_encryptedEaddress, msg.sender);
```

{% hint style="warning" %} **Each ciphertext needs its own permissions.** There's no way to grant permissions to
multiple values at once—you must call `allowThis()` and `allow()` for each encrypted value individually. {% endhint %}

---

## Tests Walkthrough

### Creating a Batch Encrypted Input

```typescript
it("encryption should succeed", async function () {
  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

  // Step 1: Create encrypted input bound to (contract, alice)
  const input = fhevm.createEncryptedInput(contractAddress, signers.alice.address);

  // Step 2: Add multiple values of different types
  input.addBool(true);                      // → handles[0]
  input.add32(123456);                      // → handles[1]
  input.addAddress(signers.owner.address);  // → handles[2]

  // Step 3: Encrypt all values together
  const enc = await input.encrypt();
```

**Critical: Handle ordering matches add order:**

| Method Called                     | Handle Index |
| --------------------------------- | ------------ |
| `input.addBool(true)`             | `handles[0]` |
| `input.add32(123456)`             | `handles[1]` |
| `input.addAddress(owner.address)` | `handles[2]` |

### Extracting Handles and Proof

```typescript
const inputEbool = enc.handles[0]; // Encrypted boolean
const inputEuint32 = enc.handles[1]; // Encrypted uint32
const inputEaddress = enc.handles[2]; // Encrypted address
const inputProof = enc.inputProof; // Single proof for all
```

### Submitting to the Contract

```typescript
// Don't forget .connect(signers.alice) - must match the bound user
const tx = await contract.connect(signers.alice).initialize(inputEbool, inputEuint32, inputEaddress, inputProof);
await tx.wait();
```

### Verifying Each Value

```typescript
  // Retrieve encrypted values
  const encryptedBool = await contract.encryptedBool();
  const encryptedUint32 = await contract.encryptedUint32();
  const encryptedAddress = await contract.encryptedAddress();

  // Decrypt each value using type-specific methods
  const clearBool = await fhevm.userDecryptEbool(
    encryptedBool,
    contractAddress,
    signers.alice,
  );

  const clearUint32 = await fhevm.userDecryptEuint(
    FhevmType.euint32,
    encryptedUint32,
    contractAddress,
    signers.alice,
  );

  const clearAddress = await fhevm.userDecryptEaddress(
    encryptedAddress,
    contractAddress,
    signers.alice,
  );

  // Verify values
  expect(clearBool).to.equal(true);
  expect(clearUint32).to.equal(123456);
  expect(clearAddress).to.equal(signers.owner.address);
});
```

{% hint style="info" %} **Different decrypt methods for different types:**

- `userDecryptEbool()` for encrypted booleans
- `userDecryptEuint()` for encrypted integers (requires specifying `FhevmType`)
- `userDecryptEaddress()` for encrypted addresses {% endhint %}

---

## Available Encrypted Types

FHEVM supports encrypting various types. Here are the common ones:

| Add Method      | External Type       | Internal Type | Description               |
| --------------- | ------------------- | ------------- | ------------------------- |
| `addBool()`     | `externalEbool`     | `ebool`       | Encrypted boolean         |
| `add4()`        | `externalEuint4`    | `euint4`      | Encrypted 4-bit integer   |
| `add8()`        | `externalEuint8`    | `euint8`      | Encrypted 8-bit integer   |
| `add16()`       | `externalEuint16`   | `euint16`     | Encrypted 16-bit integer  |
| `add32()`       | `externalEuint32`   | `euint32`     | Encrypted 32-bit integer  |
| `add64()`       | `externalEuint64`   | `euint64`     | Encrypted 64-bit integer  |
| `add128()`      | `externalEuint128`  | `euint128`    | Encrypted 128-bit integer |
| `add256()`      | `externalEuint256`  | `euint256`    | Encrypted 256-bit integer |
| `addAddress()`  | `externalEaddress`  | `eaddress`    | Encrypted address         |
| `addBytes64()`  | `externalEbytes64`  | `ebytes64`    | Encrypted 64-byte array   |
| `addBytes128()` | `externalEbytes128` | `ebytes128`   | Encrypted 128-byte array  |
| `addBytes256()` | `externalEbytes256` | `ebytes256`   | Encrypted 256-byte array  |

---

## Key Takeaways

1. **One proof, multiple handles**—batching values in a single `createEncryptedInput()` session produces one proof that
   covers all handles, saving gas on verification

2. **Handle order is deterministic**—`handles[0]` corresponds to the first `.add*()` call, `handles[1]` to the second,
   and so on; never assume otherwise

3. **Each value needs separate permissions**—there's no batch permission API; you must call `allowThis()` and `allow()`
   for each encrypted value

4. **Type-specific decryption**—use `userDecryptEbool()`, `userDecryptEuint()`, or `userDecryptEaddress()` depending on
   the encrypted type

5. **Same binding rules apply**—all handles in a batch are bound to the same `(contract, user)` pair; the correct user
   must sign the transaction

---

## Troubleshooting

### Handle indices are wrong / values are swapped

**Cause:** The order of handles in `enc.handles[]` depends on the order you called `.add*()` methods.

**Solution:** Double-check the add order matches your expected handle order:

```typescript
// Order of add calls:
input.addBool(true); // → handles[0]
input.add32(123456); // → handles[1]
input.addAddress(addr); // → handles[2]

// Must match contract parameter order:
contract.initialize(
  enc.handles[0], // externalEbool
  enc.handles[1], // externalEuint32
  enc.handles[2], // externalEaddress
  enc.inputProof,
);
```

### "Invalid proof" when verifying one of multiple handles

**Cause:** You may have created handles in separate `createEncryptedInput()` sessions but used the wrong proof.

**Solution:** All handles that share a proof must come from the same encryption session:

```typescript
// ❌ Wrong - two sessions, two proofs
const input1 = fhevm.createEncryptedInput(addr, user);
input1.add32(100);
const enc1 = await input1.encrypt();

const input2 = fhevm.createEncryptedInput(addr, user);
input2.add32(200);
const enc2 = await input2.encrypt();

// Can't mix enc1.handles with enc2.inputProof!

// ✅ Correct - one session, one proof
const input = fhevm.createEncryptedInput(addr, user);
input.add32(100);
input.add32(200);
const enc = await input.encrypt();
// enc.handles[0] and enc.handles[1] share enc.inputProof
```

### Forgot to grant permissions for one value

**Cause:** If you only call `allowThis()` and `allow()` for some values, others won't be usable.

**Solution:** Grant permissions for every encrypted value you store:

```solidity
// Don't forget any value!
FHE.allowThis(_encryptedEbool);
FHE.allow(_encryptedEbool, msg.sender);

FHE.allowThis(_encryptedEuint32);
FHE.allow(_encryptedEuint32, msg.sender);

FHE.allowThis(_encryptedEaddress);
FHE.allow(_encryptedEaddress, msg.sender);  // Easy to forget the last one!
```

### Using wrong decrypt method for type

**Cause:** Each encrypted type has its own decrypt method.

**Solution:** Match the decrypt method to the encrypted type:

```typescript
// ❌ Wrong - using euint method for ebool
const value = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedBool, ...);

// ✅ Correct - use type-specific method
const boolValue = await fhevm.userDecryptEbool(encryptedBool, ...);
const uintValue = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedUint32, ...);
const addrValue = await fhevm.userDecryptEaddress(encryptedAddress, ...);
```
