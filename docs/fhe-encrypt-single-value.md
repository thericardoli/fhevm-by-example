# Encrypt Single Value: Client-Side Encryption for FHEVM

## Overview

This example demonstrates **client-side encryption** in FHEVM—the process of encrypting a value locally before sending
it to a smart contract. Unlike regular Solidity where you send plaintext values directly, FHEVM requires values to be
encrypted on the client and accompanied by a cryptographic proof that binds the encrypted value to a specific
contract-user pair.

Client-side encryption is fundamental to FHEVM because:

1. **Values never travel in plaintext**—the network only sees ciphertext
2. **Binding prevents replay attacks**—encrypted values can only be used by the intended contract and user
3. **Proofs ensure authenticity**—the contract can verify the encryption was done correctly

This example also demonstrates a **critical security pitfall**: what happens when the wrong user tries to submit an
encrypted value that was bound to someone else.

{% hint style="info" %} 
**What you'll learn:**
- How to create encrypted inputs using `fhevm.createEncryptedInput()`
- How encryption binding works with `(contractAddress, userAddress)` pairs
- How to convert external handles to internal encrypted values with `FHE.fromExternal()`
- Why transaction signing must match the bound user address 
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
  EncryptSingleValue
    ✓ encryption should succeed
    ✓ encryption should fail
```

---

## Contract Walkthrough

### Full Contract

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, externalEuint32, euint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract EncryptSingleValue is ZamaEthereumConfig {
  euint32 private _encryptedEuint32;

  constructor() {}

  function initialize(externalEuint32 inputEuint32, bytes calldata inputProof) external {
    _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);

    FHE.allowThis(_encryptedEuint32);
    FHE.allow(_encryptedEuint32, msg.sender);
  }

  function encryptedUint32() public view returns (euint32) {
    return _encryptedEuint32;
  }
}
```

### Understanding `externalEuint32` vs `euint32`

FHEVM distinguishes between two types of encrypted values:

| Type              | Meaning                            | Where it comes from                              |
| ----------------- | ---------------------------------- | ------------------------------------------------ |
| `externalEuint32` | A handle from client-side input    | Passed as function argument                      |
| `euint32`         | A verified, usable encrypted value | Result of `FHE.fromExternal()` or FHE operations |

The `external` prefix indicates the value hasn't been verified yet. You **must** call `FHE.fromExternal()` before using
it in any FHE operations.

### The `initialize` Function

```solidity
function initialize(externalEuint32 inputEuint32, bytes calldata inputProof) external {
    _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
```

This function:

1. **Receives the encrypted handle** (`inputEuint32`)—a 32-byte reference to the ciphertext
2. **Receives the proof** (`inputProof`)—cryptographic proof that the encryption is valid and bound correctly
3. **Verifies and converts** via `FHE.fromExternal()`—checks the proof and returns a usable `euint32`

{% hint style="warning" %} **Critical:** `FHE.fromExternal()` will revert if:

- The proof is invalid
- The handle wasn't bound to this contract address
- The handle wasn't bound to `msg.sender` {% endhint %}

### Permission Setup

```solidity
FHE.allowThis(_encryptedEuint32);
FHE.allow(_encryptedEuint32, msg.sender);
```

After verifying the input, we grant permissions:

- `FHE.allowThis()` allows the contract to use this ciphertext in future operations
- `FHE.allow(ciphertext, msg.sender)` allows the sender to decrypt the value later

---

## Tests Walkthrough

### Test Setup

```typescript
type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
};

before(async function () {
  const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
  signers = { owner: ethSigners[0], alice: ethSigners[1] };
});
```

We use two signers to demonstrate the binding requirement:

- `owner` (index 0)—the default signer
- `alice` (index 1)—the user who will encrypt and submit values

### Success Case: Correct User Submits

```typescript
it("encryption should succeed", async function () {
  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

  // Step 1: Create an encrypted input bound to (contract, alice)
  const input = fhevm.createEncryptedInput(contractAddress, signers.alice.address);

  // Step 2: Add the value to encrypt
  input.add32(123456);

  // Step 3: Perform local encryption
  const enc = await input.encrypt();

  // Step 4: Extract the handle and proof
  const inputEuint32 = enc.handles[0];
  const inputProof = enc.inputProof;

  // Step 5: Alice submits the transaction (matches the binding)
  const tx = await contract.connect(signers.alice).initialize(inputEuint32, inputProof);
  await tx.wait();

  // Step 6: Verify by decrypting
  const encryptedUint32 = await contract.encryptedUint32();
  const clearUint32 = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedUint32, contractAddress, signers.alice);

  expect(clearUint32).to.equal(123456);
});
```

**The encryption flow:**

```text
┌─────────────────────────────────────────────────────────────────┐
│ Client (Browser/Script)                                         │
│                                                                 │
│  1. createEncryptedInput(contractAddress, aliceAddress)         │
│  2. input.add32(123456)                                         │
│  3. enc = await input.encrypt()                                 │
│     ├── handles[0] = 0x... (32-byte reference)                  │
│     └── inputProof = 0x... (ZK proof of binding)                │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ Blockchain Transaction (signed by Alice)                        │
│                                                                 │
│  contract.initialize(handles[0], inputProof)                    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ Smart Contract                                                  │
│                                                                 │
│  FHE.fromExternal(inputEuint32, inputProof)                     │
│    ├── Verify: proof is valid ✓                                 │
│    ├── Verify: bound to this contract ✓                         │
│    ├── Verify: bound to msg.sender (Alice) ✓                    │
│    └── Return: euint32 (ready to use)                           │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Failure Case: Wrong User Submits

```typescript
it("encryption should fail", async function () {
  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

  // Encrypt bound to Alice's address
  const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(123456).encrypt();

  const inputEuint32 = enc.handles[0];
  const inputProof = enc.inputProof;

  try {
    // BUG: Owner submits instead of Alice!
    const tx = await contract.initialize(inputEuint32, inputProof);
    await tx.wait();
  } catch {
    // Transaction reverts because msg.sender != bound user
  }
});
```

{% hint style="danger" %} **Common Pitfall:** Forgetting `.connect(signers.alice)` causes the transaction to be signed
by the default signer (`owner`). Since the encryption was bound to `alice`, the proof verification fails.

The binding verification in `FHE.fromExternal()` checks:

- Is this contract allowed? → **Yes** (bound to `contractAddress`)
- Is `msg.sender` allowed? → **No** (bound to `alice`, but `owner` is sending)

Result: Transaction reverts. {% endhint %}

---

## Key Takeaways

1. **Client-side encryption is mandatory**—you cannot send plaintext values to FHEVM contracts; all sensitive data must
   be encrypted locally before submission

2. **Encryption binding is a security feature**—when you call `createEncryptedInput(contract, user)`, the resulting
   ciphertext can ONLY be used by that specific contract when called by that specific user

3. **`externalEuint32` ≠ `euint32`**—external handles are unverified inputs; always convert them with
   `FHE.fromExternal()` before use

4. **Transaction signer must match**—if you encrypt for Alice, Alice must sign the transaction; using `.connect(alice)`
   is essential

5. **One proof covers one encryption session**—the `inputProof` proves all handles created in the same
   `createEncryptedInput()` session are valid

---

## Troubleshooting

### "Proof verification failed" or transaction reverts silently

**Cause:** The `msg.sender` doesn't match the user address used in `createEncryptedInput()`.

**Solution:** Ensure you use `.connect(correctSigner)` when calling the contract:

```typescript
// ❌ Wrong - uses default signer
await contract.initialize(handle, proof);

// ✅ Correct - uses the bound signer
await contract.connect(signers.alice).initialize(handle, proof);
```

### Handle is `bytes32(0)` or empty

**Cause:** You're trying to use the handle before calling `encrypt()`.

**Solution:** Always `await` the encryption:

```typescript
// ❌ Wrong
const input = fhevm.createEncryptedInput(addr, user);
input.add32(123);
const handle = input.handles[0]; // undefined!

// ✅ Correct
const input = fhevm.createEncryptedInput(addr, user);
input.add32(123);
const enc = await input.encrypt();
const handle = enc.handles[0];
```

### Cannot decrypt the stored value

**Cause:** Missing `FHE.allow()` call for the user trying to decrypt.

**Solution:** Grant permission in the contract:

```solidity
FHE.allowThis(_encryptedEuint32);           // Contract can use it
FHE.allow(_encryptedEuint32, msg.sender);   // Sender can decrypt it
```

### "This hardhat test suite cannot run on Sepolia Testnet"

**Cause:** The test file includes a mock-only check and you're running against a real network.

**Solution:** This test is designed for local testing only. For testnet deployment, use the corresponding task files or
create a separate test file without the `isMock` check.
