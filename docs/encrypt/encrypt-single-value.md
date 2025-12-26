---
description: "Client-side encryption, input proofs, and why ciphertexts are bound to (contract, sender)."
---

# Encrypt Single Value

This example focuses on the **client-side encryption** + **input proof** mechanism. You'll understand exactly what happens when a user encrypts data off-chain and submits it to a contract.

## What You Will Learn

- How `createEncryptedInput(contractAddress, userAddress)` binds ciphertexts
- What the input proof prevents (forwarding and replay attacks)
- The complete flow from plaintext to on-chain ciphertext

{% hint style="info" %}
**Prerequisite**: You should understand handles and permissions from [FHE Counter](../basic/fhe-counter.md).
{% endhint %}

## The Encryption Flow

```mermaid
sequenceDiagram
    participant User
    participant SDK
    participant Contract
    participant FHEVM

    User->>SDK: createEncryptedInput(contract, user)
    SDK->>SDK: Encrypt value + generate proof
    SDK-->>User: { handles[], inputProof }
    User->>Contract: function(handle, inputProof)
    Contract->>FHEVM: FHE.fromExternal(handle, proof)
    FHEVM->>FHEVM: Verify proof binding
    FHEVM-->>Contract: internal handle
```

## Why Input Proofs Exist

### The Attack Without Proofs

Imagine there were no proofs:

1. Alice encrypts `amount = 1000000` for a transfer contract
2. Bob intercepts Alice's encrypted value
3. Bob calls `transfer(alice_encrypted_amount)` to steal funds

### How Proofs Prevent This

The proof binds the ciphertext to **(contract, sender)**:

```typescript
const encrypted = await fhevm
  .createEncryptedInput(
    contractAddress,  // Bound to THIS contract
    alice.address     // Bound to THIS sender
  )
  .add32(value)
  .encrypt();
```

If Bob tries to use Alice's encrypted value:
- Bob calls contract with `(alice_handle, alice_proof)`
- Contract calls `FHE.fromExternal(alice_handle, alice_proof)`
- FHEVM checks: `msg.sender == alice.address`? **NO (it's Bob)**
- Transaction **reverts**

## Contract Implementation

```solidity
contract EncryptSingleValue is ZamaEthereumConfig {
    euint32 private _encryptedEuint32;

    function initialize(externalEuint32 inputEuint32, bytes calldata inputProof) external {
        // Verify proof and import handle
        _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);

        // Standard permission grants (covered in FHE Counter)
        FHE.allowThis(_encryptedEuint32);
        FHE.allow(_encryptedEuint32, msg.sender);
    }

    function encryptedUint32() public view returns (euint32) {
        return _encryptedEuint32;
    }
}
```

The contract is simple because most complexity is in the client-side SDK.

## Client-Side Encryption (TypeScript)

```typescript
import { createFhevmInstance } from "fhevm";

async function encryptAndSubmit(contract: Contract, signer: Signer, value: number) {
  // 1. Create encryption context bound to (contract, signer)
  const fhevm = await createFhevmInstance();
  const encrypted = await fhevm
    .createEncryptedInput(contract.address, signer.address)
    .add32(value)  // Add a uint32
    .encrypt();

  // 2. Submit to contract
  // encrypted.handles[0] = the ciphertext handle
  // encrypted.inputProof = proof binding (contract, signer)
  const tx = await contract
    .connect(signer)
    .initialize(encrypted.handles[0], encrypted.inputProof);
  
  await tx.wait();
}
```

### Key Points

- **`createEncryptedInput(contract, user)`**: Creates a context bound to both addresses
- **`.add32(value)`**: Adds a uint32 to encrypt (also: `.addBool()`, `.addAddress()`, etc.)
- **`.encrypt()`**: Returns `{ handles: bytes32[], inputProof: bytes }`
- **One proof for all handles**: If you encrypt multiple values in one call, they share one proof

## Quick Start

```bash
npm run create-example encrypt output/encrypt
cd output/encrypt
npm install && npm run compile && npm run test
```

### Deploy and Interact

```bash
# Terminal 1
npx hardhat node

# Terminal 2
npx hardhat deploy --network localhost

# Initialize with encrypted value 42
npx hardhat --network localhost task:initialize --value 42

# Decrypt and view
npx hardhat --network localhost task:decrypt
```

## Common Pitfalls

### Pitfall 1: Wrong Contract Address

```typescript
// ❌ Wrong: encrypted for wrong contract
const encrypted = await fhevm
  .createEncryptedInput(wrongContractAddress, signer.address)
  .add32(42)
  .encrypt();

await correctContract.initialize(encrypted.handles[0], encrypted.inputProof);
// REVERTS: proof doesn't match contract
```

### Pitfall 2: Wrong Sender Address

```typescript
// ❌ Wrong: encrypted for Alice, sent by Bob
const encrypted = await fhevm
  .createEncryptedInput(contract.address, alice.address)
  .add32(42)
  .encrypt();

await contract.connect(bob).initialize(encrypted.handles[0], encrypted.inputProof);
// REVERTS: msg.sender (Bob) != proof.sender (Alice)
```

### Pitfall 3: Reusing Encrypted Values

```typescript
// ❌ Wrong: reusing the same encrypted value twice
const encrypted = await fhevm
  .createEncryptedInput(contract.address, alice.address)
  .add32(42)
  .encrypt();

await contract.connect(alice).initialize(encrypted.handles[0], encrypted.inputProof);
await contract.connect(alice).initialize(encrypted.handles[0], encrypted.inputProof);
// Second call may fail or behave unexpectedly
```

Each encryption should be fresh for each transaction.

## Security Considerations

### What Input Proofs Protect Against

- ✅ Forwarding attacks (using someone else's ciphertext)
- ✅ Contract confusion (submitting to wrong contract)

### What Input Proofs Do NOT Protect Against

- ❌ The user encrypting malicious values (contract must validate)
- ❌ The user calling the function (access control is separate)

## Exercises

1. **Test wrong sender**: Encrypt as Alice, send as Bob, verify revert
2. **Test wrong contract**: Encrypt for contract A, send to contract B
3. **Add validation**: Extend the contract to reject values > 1000

## Next Steps

- [Encrypt Multiple Values](encrypt-multiple-values.md) — Batch encryption with one proof
- [User Decrypt Single Value](../decrypt/user-decrypt-single.md) — Complete the round trip
