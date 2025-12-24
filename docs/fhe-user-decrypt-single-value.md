# User Decrypt Single Value: Revealing Encrypted Values to Authorized Users

## Overview

This example demonstrates **user decryption** in FHEVM—the process of allowing a specific user to decrypt an encrypted
value that the contract holds. Unlike public decryption (which reveals values on-chain for everyone), user decryption
keeps the plaintext private between the contract and the authorized user.

User decryption is essential for applications where users need to see their own private data:

- A user checking their encrypted token balance
- A bidder revealing their own bid in a sealed auction
- A patient viewing their encrypted medical record

This example also demonstrates a **critical permission pitfall**: forgetting `FHE.allowThis()` prevents user decryption
entirely, even when the user has been granted permission.

{% hint style="info" %} 
**What you'll learn:**
- How user decryption differs from public decryption
- Why BOTH `FHE.allowThis()` AND `FHE.allow(user)` are required for user decryption
- How to use `fhevm.userDecryptEuint()` in tests
- The exact error message when permissions are misconfigured 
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
  UserDecryptSingleValue
    ✓ user decryption should succeed
    ✓ user decryption should fail
```

---

## Contract Walkthrough

### Full Contract

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract UserDecryptSingleValue is ZamaEthereumConfig {
  euint32 private _trivialEuint32;

  function initializeUint32(uint32 value) external {
    _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));

    // ✅ Correct: Grant BOTH permissions
    FHE.allowThis(_trivialEuint32);
    FHE.allow(_trivialEuint32, msg.sender);
  }

  function initializeUint32Wrong(uint32 value) external {
    _trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));

    // ❌ Wrong: Missing FHE.allowThis()
    FHE.allow(_trivialEuint32, msg.sender);
  }

  function encryptedUint32() public view returns (euint32) {
    return _trivialEuint32;
  }
}
```

### Creating Encrypted Values from Plaintext

```solidity
_trivialEuint32 = FHE.add(FHE.asEuint32(value), FHE.asEuint32(1));
```

This line creates an encrypted value through computation:

1. `FHE.asEuint32(value)` converts a plaintext `uint32` to an encrypted `euint32`
2. `FHE.asEuint32(1)` creates an encrypted constant `1`
3. `FHE.add()` performs homomorphic addition

The result (`value + 1`) is stored encrypted in `_trivialEuint32`.

{% hint style="info" %} **Why compute instead of just encrypt?** Using `FHE.asEuint32()` directly creates a "trivial"
encryption that validators can see. Performing an operation like `add` ensures the result is a proper ciphertext. In
real applications, you'd typically receive encrypted inputs from users rather than encrypting plaintext on-chain.
{% endhint %}

### The Correct Permission Pattern

```solidity
FHE.allowThis(_trivialEuint32);           // Contract can use this ciphertext
FHE.allow(_trivialEuint32, msg.sender);   // User can decrypt this ciphertext
```

**Both calls are required for user decryption to work:**

| Permission                    | Purpose                                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `FHE.allowThis()`             | Allows the contract to operate on the ciphertext AND enables user decryption requests through this contract |
| `FHE.allow(ciphertext, user)` | Authorizes the specific user to request decryption                                                          |

### The Incorrect Pattern (Anti-Pattern)

```solidity
// ❌ Missing FHE.allowThis()
FHE.allow(_trivialEuint32, msg.sender);
```

This seems logical—"I'm granting permission to the user, so they should be able to decrypt"—but it fails because:

1. User decryption requests are routed **through the contract**
2. The decryption system checks: "Is the contract authorized to handle this ciphertext?"
3. Without `FHE.allowThis()`, the answer is "No", and decryption fails

{% hint style="danger" %} **Critical Rule:** For user decryption, the contract MUST have permission via
`FHE.allowThis()`. Granting only user permission is insufficient. {% endhint %}

---

## Tests Walkthrough

### Success Case: Both Permissions Granted

```typescript
it("user decryption should succeed", async function () {
  // Initialize with correct permissions
  const tx = await contract.connect(signers.alice).initializeUint32(123456);
  await tx.wait();

  // Get the encrypted handle
  const encryptedUint32 = await contract.encryptedUint32();

  // Perform user decryption
  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

  const clearUint32 = await fhevm.userDecryptEuint(
    FhevmType.euint32, // Specify the encrypted type
    encryptedUint32, // The encrypted handle
    contractAddress, // The contract holding the ciphertext
    signers.alice, // The user requesting decryption
  );

  expect(clearUint32).to.equal(123456 + 1); // value + 1
});
```

**User decryption flow:**

```text
┌─────────────────────────────────────────────────────────────────┐
│ User (Alice)                                                    │
│                                                                 │
│  1. Call userDecryptEuint(type, handle, contract, signer)       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ FHEVM Runtime                                                   │
│                                                                 │
│  2. Check: Is contract allowed on this handle?                  │
│     → FHE.allowThis() was called? ✓                             │
│                                                                 │
│  3. Check: Is Alice allowed on this handle?                     │
│     → FHE.allow(handle, Alice) was called? ✓                    │
│                                                                 │
│  4. Decrypt and return plaintext to Alice only                  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Failure Case: Missing `allowThis()`

```typescript
it("user decryption should fail", async function () {
  // Initialize with WRONG permissions (missing allowThis)
  const tx = await contract.connect(signers.alice).initializeUint32Wrong(123456);
  await tx.wait();

  const encryptedUint32 = await contract.encryptedUint32();

  // Attempt decryption - should fail
  await expect(
    hre.fhevm.userDecryptEuint(FhevmType.euint32, encryptedUint32, contractAddress, signers.alice),
  ).to.be.rejectedWith(new RegExp("^dapp contract (.+) is not authorized to user decrypt handle (.+)."));
});
```

The error message is explicit:

```text
dapp contract 0x... is not authorized to user decrypt handle 0x...
```

This tells you exactly what's wrong: the **contract** (not the user) lacks authorization. The fix is to add
`FHE.allowThis()`.

---

## User Decryption vs Public Decryption

| Aspect             | User Decryption                        | Public Decryption             |
| ------------------ | -------------------------------------- | ----------------------------- |
| Who sees plaintext | Only the authorized user               | Everyone (stored on-chain)    |
| Permissions needed | `allowThis()` + `allow(user)`          | `allowThis()` only            |
| Use case           | Private data (balances, bids, records) | Game results, auction winners |
| Privacy            | Preserved                              | Destroyed                     |

---

## Key Takeaways

1. **User decryption requires TWO permissions**—`FHE.allowThis()` authorizes the contract to handle decryption requests,
   and `FHE.allow(user)` authorizes the specific user to decrypt

2. **The contract is the gatekeeper**—user decryption requests go through the contract, so the contract must have
   permission even though it's not the one receiving the plaintext

3. **The error message is your friend**—"dapp contract is not authorized" means you forgot `FHE.allowThis()`, not that
   the user lacks permission

4. **User decryption preserves privacy**—only the authorized user sees the plaintext; it never appears on-chain

5. **Plan permissions at design time**—decide upfront which users should be able to decrypt which values, and grant
   permissions in the same transaction that creates the ciphertext

---

## Troubleshooting

### "dapp contract (0x...) is not authorized to user decrypt handle (0x...)"

**Cause:** Missing `FHE.allowThis()` call for the encrypted value.

**Solution:** Add `FHE.allowThis()` when storing the ciphertext:

```solidity
// ❌ Wrong - missing allowThis
FHE.allow(_encryptedValue, msg.sender);

// ✅ Correct - both permissions
FHE.allowThis(_encryptedValue);
FHE.allow(_encryptedValue, msg.sender);
```

### User decryption returns nothing / hangs

**Cause:** The user address doesn't match the signer, or the wrong contract address is passed.

**Solution:** Ensure parameters match exactly:

```typescript
// Check these match:
const clearValue = await fhevm.userDecryptEuint(
  FhevmType.euint32,
  encryptedHandle,
  contractAddress, // Must be the contract that called allowThis()
  signers.alice, // Must be the user passed to FHE.allow()
);
```

### "User is not authorized" (different from contract not authorized)

**Cause:** `FHE.allow(ciphertext, user)` was never called, or was called for a different user.

**Solution:** Verify the user address matches:

```solidity
// In contract - stores the authorized user
FHE.allow(_encryptedValue, msg.sender);  // msg.sender at this moment

// In test - must use the same user
await contract.connect(signers.alice).initialize(...);  // Alice calls
// Later:
await fhevm.userDecryptEuint(..., signers.alice);       // Alice decrypts
```

### Can decrypt in tests but not in production

**Cause:** Test environments may use mock decryption that bypasses real permission checks.

**Solution:** The tests in this example check `hre.fhevm.isMock` and only run against the mock. For production, ensure
your permission logic is correct and test against a real FHEVM testnet.
