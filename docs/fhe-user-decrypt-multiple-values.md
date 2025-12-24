# User Decrypt Multiple Values: Batch Decryption with EIP-712 Signatures

## Overview

This example extends [User Decrypt Single Value](fhe-user-decrypt-single-value.md) to show how to decrypt **multiple
encrypted values in a single operation**. Rather than making separate decryption requests for each value, you can batch
them together for efficiency.

This example also introduces the **full user decryption protocol** using EIP-712 signatures, which is how decryption
works in production environments. The previous example used a simplified helper function; this one shows the complete
flow.

Batch decryption is important for applications that store multiple related encrypted values:

- A user's encrypted profile (name, age, address)
- An order's encrypted details (price, quantity, recipient)
- A game character's encrypted stats (health, mana, inventory)

{% hint style="info" %} 
**What you'll learn:**
- How to decrypt multiple values of different types in one request
- How EIP-712 signatures authorize decryption requests
- How to generate keypairs for user decryption
- How decryption results are returned as a mapping from handle to plaintext 
{% endhint %}

## Quickstart

### 1. Generate a Standalone Repository

From the generator repo root:

```bash
npm run create-example decrypt output/decrypt
```

### 2. Install, Compile, and Test

```bash
cd output/decrypt
npm install
npm run compile
npm run test
```

Expected output:

```text
  UserDecryptMultipleValues
    ✓ user decryption should succeed
```

---

## Contract Walkthrough

### Full Contract

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, ebool, euint32, euint64 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract UserDecryptMultipleValues is ZamaEthereumConfig {
  ebool private _encryptedBool;
  euint32 private _encryptedUint32;
  euint64 private _encryptedUint64;

  function initialize(bool a, uint32 b, uint64 c) external {
    // Compute encrypted values
    _encryptedBool = FHE.xor(FHE.asEbool(a), FHE.asEbool(false));
    _encryptedUint32 = FHE.add(FHE.asEuint32(b), FHE.asEuint32(1));
    _encryptedUint64 = FHE.add(FHE.asEuint64(c), FHE.asEuint64(1));

    // Grant contract permissions (required for user decryption)
    FHE.allowThis(_encryptedBool);
    FHE.allowThis(_encryptedUint32);
    FHE.allowThis(_encryptedUint64);

    // Grant user permissions
    FHE.allow(_encryptedBool, msg.sender);
    FHE.allow(_encryptedUint32, msg.sender);
    FHE.allow(_encryptedUint64, msg.sender);
  }

  function encryptedBool() public view returns (ebool) {
    return _encryptedBool;
  }

  function encryptedUint32() public view returns (euint32) {
    return _encryptedUint32;
  }

  function encryptedUint64() public view returns (euint64) {
    return _encryptedUint64;
  }
}
```

### Multiple Encrypted Types

This contract demonstrates three different encrypted types:

| Type      | Operation                           | Result  |
| --------- | ----------------------------------- | ------- |
| `ebool`   | `FHE.xor(a, false)` → same as input | `a`     |
| `euint32` | `FHE.add(b, 1)`                     | `b + 1` |
| `euint64` | `FHE.add(c, 1)`                     | `c + 1` |

### Permission Pattern for Multiple Values

Each encrypted value needs both permissions:

```solidity
// Contract permissions (required for user decryption to work)
FHE.allowThis(_encryptedBool);
FHE.allowThis(_encryptedUint32);
FHE.allowThis(_encryptedUint64);

// User permissions (authorizes this specific user)
FHE.allow(_encryptedBool, msg.sender);
FHE.allow(_encryptedUint32, msg.sender);
FHE.allow(_encryptedUint64, msg.sender);
```

{% hint style="warning" %} **Don't forget any value!** If you grant permissions for only some values, the user won't be
able to decrypt the others. There's no batch permission API—each value requires individual `allowThis()` and `allow()`
calls. {% endhint %}

---

## Tests Walkthrough

### The Complete User Decryption Protocol

Unlike the simplified `userDecryptEuint()` helper, this test shows the full protocol:

```typescript
it("user decryption should succeed", async function () {
  // Step 1: Initialize encrypted values
  const tx = await contract.connect(signers.alice).initialize(true, 123456, 78901234567);
  await tx.wait();

  // Step 2: Get encrypted handles
  const encryptedBool = await contract.encryptedBool();
  const encryptedUint32 = await contract.encryptedUint32();
  const encryptedUint64 = await contract.encryptedUint64();

  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

  // Step 3: Generate a keypair for decryption
  const aliceKeypair = fhevm.generateKeypair();

  // Step 4: Create EIP-712 signature parameters
  const startTimestamp = fhevm_utils.timestampNow();
  const durationDays = 365;

  // Step 5: Create EIP-712 typed data
  const aliceEip712 = fhevm.createEIP712(
    aliceKeypair.publicKey,
    [contractAddress], // Authorized contracts
    startTimestamp,
    durationDays,
  );

  // Step 6: Sign the EIP-712 message
  const aliceSignature = await signers.alice.signTypedData(
    aliceEip712.domain,
    { UserDecryptRequestVerification: aliceEip712.types.UserDecryptRequestVerification },
    aliceEip712.message,
  );

  // Step 7: Request batch decryption
  const decryptedResults = await fhevm.userDecrypt(
    [
      { handle: encryptedBool, contractAddress: contractAddress },
      { handle: encryptedUint32, contractAddress: contractAddress },
      { handle: encryptedUint64, contractAddress: contractAddress },
    ],
    aliceKeypair.privateKey,
    aliceKeypair.publicKey,
    aliceSignature,
    [contractAddress],
    signers.alice.address,
    startTimestamp,
    durationDays,
  );

  // Step 8: Verify results
  expect(decryptedResults[encryptedBool]).to.equal(true);
  expect(decryptedResults[encryptedUint32]).to.equal(123456 + 1);
  expect(decryptedResults[encryptedUint64]).to.equal(78901234567 + 1);
});
```

### Step-by-Step Breakdown

#### 1. Generate a Keypair

```typescript
const aliceKeypair = fhevm.generateKeypair();
```

The keypair is used to:

- **Public key**: Included in the EIP-712 message to identify the decryption request
- **Private key**: Used to decrypt the response from the FHEVM network

#### 2. Set Validity Period

```typescript
const startTimestamp = fhevm_utils.timestampNow();
const durationDays = 365;
```

The EIP-712 signature has a validity period. This prevents replay attacks—old signatures can't be reused indefinitely.

#### 3. Create EIP-712 Typed Data

```typescript
const aliceEip712 = fhevm.createEIP712(
  aliceKeypair.publicKey,
  [contractAddress], // List of authorized contract addresses
  startTimestamp,
  durationDays,
);
```

EIP-712 structured data includes:

- The user's public key
- Which contracts are authorized for decryption
- Validity time window

#### 4. Sign the Request

```typescript
const aliceSignature = await signers.alice.signTypedData(
  aliceEip712.domain,
  { UserDecryptRequestVerification: aliceEip712.types.UserDecryptRequestVerification },
  aliceEip712.message,
);
```

The user signs the EIP-712 message with their Ethereum wallet. This proves:

- The request comes from the wallet owner
- The user authorizes decryption for the specified contracts
- The request is valid within the time window

#### 5. Batch Decryption Request

```typescript
const decryptedResults = await fhevm.userDecrypt(
  [
    { handle: encryptedBool, contractAddress: contractAddress },
    { handle: encryptedUint32, contractAddress: contractAddress },
    { handle: encryptedUint64, contractAddress: contractAddress },
  ],
  aliceKeypair.privateKey,
  aliceKeypair.publicKey,
  aliceSignature,
  [contractAddress],
  signers.alice.address,
  startTimestamp,
  durationDays,
);
```

The `userDecrypt` function:

1. Sends all handle/contract pairs in one request
2. Verifies the EIP-712 signature
3. Checks permissions for each handle
4. Returns decrypted values

#### 6. Results as a Mapping

```typescript
expect(decryptedResults[encryptedBool]).to.equal(true);
expect(decryptedResults[encryptedUint32]).to.equal(123456 + 1);
expect(decryptedResults[encryptedUint64]).to.equal(78901234567 + 1);
```

Results are returned as an object where keys are the handle hex strings and values are the decrypted plaintexts.

---

## Full Protocol vs Helper Functions

| Aspect             | Full Protocol (`userDecrypt`) | Helper (`userDecryptEuint`) |
| ------------------ | ----------------------------- | --------------------------- |
| Keypair management | Manual                        | Automatic                   |
| EIP-712 signing    | Manual                        | Automatic                   |
| Batch support      | Yes (multiple handles)        | No (one at a time)          |
| Production-ready   | Yes                           | Testing only                |
| Code complexity    | Higher                        | Lower                       |

Use helpers for quick tests; use the full protocol for production applications and when batching is needed.

---

## Key Takeaways

1. **Batch decryption is more efficient**—one EIP-712 signature and one request can decrypt multiple values, reducing
   overhead compared to individual requests

2. **Results are keyed by handle**—the `userDecrypt` function returns an object mapping handle strings to plaintext
   values, making it easy to match results to original values

3. **EIP-712 signatures provide security**—the typed signature proves the user's identity and limits the scope
   (authorized contracts, time window) of the decryption authorization

4. **Each value still needs permissions**—batch decryption doesn't bypass the permission model; each handle must have
   both `allowThis()` and `allow(user)` permissions

5. **Keypairs are ephemeral**—the decryption keypair is generated per session; it's not the same as the Ethereum wallet
   keypair

---

## Troubleshooting

### "dapp contract is not authorized" for some handles but not others

**Cause:** You forgot to call `FHE.allowThis()` for one or more encrypted values.

**Solution:** Ensure every encrypted value has both permissions:

```solidity
// Easy to miss one when you have many values!
FHE.allowThis(_encryptedBool);     // ✓
FHE.allowThis(_encryptedUint32);   // ✓
FHE.allowThis(_encryptedUint64);   // ← Did you forget this one?
```

### EIP-712 signature verification fails

**Cause:** The signer doesn't match the address in the decryption request, or the signature parameters don't match.

**Solution:** Verify all parameters are consistent:

```typescript
// These must all refer to the same user:
await signers.alice.signTypedData(...);     // Alice signs
signers.alice.address,                       // Alice's address in request
await contract.connect(signers.alice)...    // Alice initialized the values
```

### Results object is empty or missing handles

**Cause:** The handles weren't included in the EIP-712 authorized contracts list.

**Solution:** The `[contractAddress]` parameter must include all contracts whose values you want to decrypt:

```typescript
// If handles come from multiple contracts:
const aliceEip712 = fhevm.createEIP712(
  aliceKeypair.publicKey,
  [contract1Address, contract2Address], // Include all relevant contracts
  startTimestamp,
  durationDays,
);
```

### Decryption works in mock but fails on testnet

**Cause:** Mock environments may bypass some checks that real networks enforce.

**Solution:**

1. Ensure you're using the correct network configuration
2. Verify the contract is deployed to the testnet
3. Check that the EIP-712 domain matches the network's chain ID
4. Confirm validity timestamps are in the future, not the past

### Type mismatch in results

**Cause:** JavaScript BigInt vs Number differences for large values.

**Solution:** For `euint64` and larger types, results may be returned as `BigInt`:

```typescript
// For euint64:
expect(decryptedResults[encryptedUint64]).to.equal(78901234567n + 1n); // Note: BigInt literal

// Or convert:
expect(Number(decryptedResults[encryptedUint64])).to.equal(78901234568);
```
