# FHE Counter

{% hint style="info" %} **Your first FHEVM contract**: This is the "Hello World" of FHEVM — an encrypted counter that
introduces the three foundational concepts: **input proofs**, **ciphertext handles**, and the **permission system**.
{% endhint %}

{% hint style="info" %} Generate a standalone repo with:

```bash
npm run create-example fhe-counter
```

Then run it:

```bash
npm run create-example fhe-counter ./output/fhe-counter
cd ./output/fhe-counter
npm install
npm run compile
npm run test
```

{% endhint %}

## Why start here?

Before building complex privacy-preserving applications, you need to understand how data flows in FHEVM:

1. **How do users submit encrypted data?** (Input proofs)
2. **What are contracts actually storing?** (Ciphertext handles)
3. **Who can access encrypted values?** (Permission system)

This counter example answers all three questions with minimal code.

## The three core concepts

### 1. Input proofs: Binding encrypted inputs to senders

When a user wants to send encrypted data to a contract, they can't just send raw ciphertext — the contract needs proof
that the ciphertext is valid and was created by the actual sender.

```
User encrypts value → (ciphertext handle, input proof) → Contract validates with FHE.fromExternal
```

The input proof is bound to a specific `(contractAddress, userAddress)` pair. If a different user tries to submit the
same proof, `FHE.fromExternal` will revert.

### 2. Ciphertext handles: What `euint32` actually stores

A common misconception: `euint32` does NOT store an encrypted 32-bit integer directly.

Instead, `euint32` stores a **32-byte handle** — a pointer to encrypted data managed by the FHE backend. Think of it
like a file descriptor: the handle identifies the data, but the actual encrypted value lives elsewhere.

```solidity
euint32 private _count;  // Stores a handle (bytes32), not encrypted bytes
```

### 3. Permission system: Who can use which handles

Every ciphertext handle has an Access Control List (ACL). Only addresses with permission can:

- Use the handle in FHE operations (contracts)
- Decrypt the handle (users, via user decryption)

Two key functions:

- `FHE.allowThis(handle)` — Grant the contract persistent permission
- `FHE.allow(handle, user)` — Grant a user permission to decrypt

## Code comparison

{% tabs %} {% tab title="Counter.sol (Plaintext)" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

contract Counter {
  uint32 private _count;

  function getCount() external view returns (uint32) {
    return _count; // Anyone can read
  }

  function increment(uint32 value) external {
    _count += value; // Direct addition
  }

  function decrement(uint32 value) external {
    _count -= value; // Direct subtraction
  }
}
```

{% endtab %}

{% tab title="FHECounter.sol (Encrypted)" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract FHECounter is ZamaEthereumConfig {
  euint32 private _count; // Handle, not plaintext

  function getCount() external view returns (euint32) {
    return _count; // Returns handle, not value
  }

  function increment(externalEuint32 input, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(input, proof); // Validate proof
    _count = FHE.add(_count, value); // Homomorphic add
    FHE.allowThis(_count); // Contract permission
    FHE.allow(_count, msg.sender); // User permission
  }

  function decrement(externalEuint32 input, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(input, proof);
    _count = FHE.sub(_count, value);
    FHE.allowThis(_count);
    FHE.allow(_count, msg.sender);
  }
}
```

{% endtab %} {% endtabs %}

## Key differences

| Aspect         | Plaintext Counter | FHE Counter                             |
| -------------- | ----------------- | --------------------------------------- |
| State variable | `uint32 _count`   | `euint32 _count` (handle)               |
| Input type     | `uint32 value`    | `externalEuint32 input` + `bytes proof` |
| Addition       | `_count += value` | `_count = FHE.add(_count, value)`       |
| Reading value  | Direct return     | Returns handle; decrypt off-chain       |
| Access control | None              | `allowThis` + `allow(user)` required    |

## Code walkthrough

### 1. Importing encrypted input

```solidity
function increment(externalEuint32 input, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(input, proof);
  // ...
}
```

**What happens:**

1. User creates encrypted input off-chain: `fhevm.createEncryptedInput(contractAddr, userAddr).add32(5).encrypt()`
2. User submits `(handle, proof)` to the contract
3. `FHE.fromExternal` validates:
   - Is the proof valid?
   - Was the proof created for THIS contract?
   - Was the proof created by THIS sender (`msg.sender`)?
4. If validation passes, returns a usable `euint32` handle

{% hint style="warning" %} **Proof binding is strict**: If Alice creates a proof but Bob sends the transaction,
`FHE.fromExternal` reverts because the proof encodes the intended sender address and is checked against `msg.sender`.

Note: the proof is not signed by Alice. It is a coprocessor-signed (EIP-712) proof blob that binds the ciphertext
handles to an intended `(contract, sender, chain)` context. {% endhint %}

### 2. Homomorphic operation

```solidity
_count = FHE.add(_count, value);
```

`FHE.add` performs addition on encrypted values without decrypting them. The result is a **brand-new handle** — the
original `_count` handle is unchanged.

{% hint style="info" %} **New handle = new permissions needed**: The result of `FHE.add` starts with only ephemeral
(transient) permission. You must explicitly grant persistent permissions. {% endhint %}

### 3. Granting permissions

```solidity
FHE.allowThis(_count);           // Contract can use _count in future calls
FHE.allow(_count, msg.sender);   // Caller can decrypt _count off-chain
```

**Why both?**

- `allowThis`: Without this, the contract loses access to `_count` after the transaction ends. The next call to
  `increment` would fail.
- `allow(msg.sender)`: Without this, the user cannot perform user decryption to see the result.

### 4. Returning the handle

```solidity
function getCount() external view returns (euint32) {
  return _count;
}
```

This returns the **handle**, not the decrypted value. To see the actual count, users must:

1. Have `allow` permission on the handle
2. Perform user decryption off-chain

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags FHECounter

# Interact
npx hardhat --network localhost task:address # Print deployed FHECounter address
npx hardhat --network localhost task:decrypt-count # User-decrypt current count
npx hardhat --network localhost task:increment --value 5 # Increment by encrypted input
npx hardhat --network localhost task:decrypt-count # User-decrypt updated count
npx hardhat --network localhost task:decrement --value 2 # Decrement by encrypted input
npx hardhat --network localhost task:decrypt-count # User-decrypt updated count
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags FHECounter

# Interact
npx hardhat --network sepolia task:address # Print deployed FHECounter address
npx hardhat --network sepolia task:decrypt-count # User-decrypt current count
npx hardhat --network sepolia task:increment --value 5 # Increment by encrypted input
npx hardhat --network sepolia task:decrypt-count # User-decrypt updated count
```

{% hint style="warning" %} **Sepolia ETH required**: Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from
[Sepolia Faucet](https://sepoliafaucet.com/). {% endhint %}

{% endtab %} {% endtabs %}

## Common mistakes

{% hint style="danger" %} **Wrong sender in input proof**

```typescript
// Create encrypted input for Alice...
const encrypted = await fhevm.createEncryptedInput(contractAddr, alice.address).add32(5).encrypt();

// ...but submit from Bob — REVERTS!
await contract.connect(bob).increment(encrypted.handles[0], encrypted.inputProof);
```

The proof is bound to Alice's address (the intended sender). `FHE.fromExternal` checks that this matches `msg.sender`.

**Fix**: Call `createEncryptedInput(contractAddr, txSenderAddress)` with the same address that will send the
transaction. {% endhint %}

{% hint style="danger" %} **Missing `allowThis` after state update**

```solidity
function increment(externalEuint32 input, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(input, proof);
  _count = FHE.add(_count, value);
  // Missing: FHE.allowThis(_count);
  FHE.allow(_count, msg.sender);
}
```

The contract loses permission on `_count` after the transaction ends. The next call to `increment` will fail because the
contract can't access `_count`.

**Fix**: Always call `FHE.allowThis()` when storing a handle for later use. {% endhint %}

{% hint style="danger" %} **Missing `allow(user)` for decryption**

```solidity
function increment(externalEuint32 input, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(input, proof);
  _count = FHE.add(_count, value);
  FHE.allowThis(_count);
  // Missing: FHE.allow(_count, msg.sender);
}
```

The user cannot decrypt `_count` because they were never granted permission.

**Fix**: Call `FHE.allow(handle, user)` if the user needs to decrypt. {% endhint %}

## Data flow diagram

```
                         User (Alice)                              Contract
                              │                                        │
   1. Create encrypted input  │                                        │
      for (contract, alice)   │                                        │
              │               │                                        │
              ▼               │                                        │
      ┌──────────────┐        │                                        │
      │ handle, proof│────────┼───────► increment(handle, proof)       │
      └──────────────┘        │                                        │
                              │        2. FHE.fromExternal             │
                              │           - Validate proof             │
                              │           - Check sender = alice       │
                              │           - Return euint32 handle      │
                              │                                        │
                              │        3. FHE.add(_count, value)       │
                              │           - New handle created         │
                              │                                        │
                              │        4. FHE.allowThis(_count)        │
                              │           - Contract keeps access      │
                              │                                        │
                              │        5. FHE.allow(_count, alice)     │
                              │           - Alice can decrypt          │
                              │                                        │
   6. User decryption         │◄───────────────────────────────────────│
      (off-chain)             │                                        │
              │               │                                        │
              ▼               │                                        │
         Clear value: 5       │                                        │
```

## What's next?

Now that you understand the basics, explore these related examples:

- **[FHE Add](fhe-add.md)** — Deep dive into how FHE operations create new handles
- **[FHE Select](fhe-select.md)** — Conditional operations on encrypted values
- **[Input Proofs](../encryption/input-proofs.md)** — More details on proof binding
- **[Ciphertext Handles](../handles/README.md)** — Understanding what handles really are

## Files

| File                    | Description                           |
| ----------------------- | ------------------------------------- |
| `contracts/FHECounter.sol` | Main contract implementation          |
| `test/FHECounter.ts`      | Test suite demonstrating all concepts |
| `tasks/FHECounter.ts`     | Hardhat tasks for CLI interaction     |
| `deploy/deploy.ts`        | Deployment script                     |
