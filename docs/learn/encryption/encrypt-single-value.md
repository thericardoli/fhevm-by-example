# Encrypt Single Value

> Import a single encrypted `uint32` on-chain via `FHE.fromExternal` + input proof — the minimal encryption example.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example encrypt-single-value
```

Then run it:

```bash
npm run create-example encrypt-single-value ./output/encrypt-single-value
cd ./output/encrypt-single-value
npm install
npm run compile
npm run test
```

{% endhint %}

This page explains how to encrypt a value off-chain and safely import it into a smart contract. It's implemented in the
generator example `src/encrypt-single-value/`.

## Why this matters

In FHEVM, sensitive values must be encrypted **before** reaching the blockchain. The on-chain contract never sees
plaintext — it only stores and computes on **ciphertext handles** (32-byte identifiers pointing to encrypted data in the
FHE backend).

The key challenge is: how do you prove that the encrypted input was created by the legitimate sender and intended for
this specific contract? That's where **input proofs** come in.

{% hint style="info" %}
**What is a ciphertext handle?**

`euint32` doesn't store the actual encrypted bytes. It stores a 32-byte **handle** that references encrypted data
managed by the FHE co-processor. Think of it like a pointer or file descriptor. {% endhint %}

## The encryption flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         Off-chain (Client SDK)                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  1. Create encrypted input bound to (contract, sender)                      │
│     └── createEncryptedInput(contractAddress, userAddress)                  │
│                                                                             │
│  2. Add the value to encrypt                                                │
│     └── input.add32(42)                                                     │
│                                                                             │
│  3. Encrypt and get results                                                 │
│     └── const { handles, inputProof } = await input.encrypt()               │
│         └── handles[0]: the ciphertext handle (bytes32)                     │
│         └── inputProof: coprocessor-signed proof binding to (contract, sender, chain) │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           On-chain (Contract)                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  4. Import and verify the encrypted input                                   │
│     └── euint32 value = FHE.fromExternal(handle, inputProof)                │
│         └── Verifies: msg.sender matches proof binding                      │
│         └── Verifies: address(this) matches proof binding                   │
│         └── Returns: internal euint32 handle for computation                │
│                                                                             │
│  5. Grant permissions for future access                                     │
│     └── FHE.allowThis(value)  // contract can use it later                  │
│     └── FHE.allow(value, msg.sender)  // sender can decrypt it              │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Code walkthrough

### The contract

{% code title="contracts/EncryptSingleValue.sol" lineNumbers="true" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, externalEuint32, euint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract EncryptSingleValue is ZamaEthereumConfig {
  euint32 private _encryptedEuint32;

  function initialize(externalEuint32 inputEuint32, bytes calldata inputProof) external {
    // Import and verify the encrypted input
    _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);

    // Grant permissions for future access
    FHE.allowThis(_encryptedEuint32);
    FHE.allow(_encryptedEuint32, msg.sender);
  }

  function encryptedUint32() public view returns (euint32) {
    return _encryptedEuint32;
  }
}
```

{% endcode %}

Let's break down the key parts:

| Line | Code                                | Purpose                                                                 |
| ---- | ----------------------------------- | ----------------------------------------------------------------------- |
| 8    | `euint32 private _encryptedEuint32` | State variable storing the ciphertext handle                            |
| 10   | `externalEuint32 inputEuint32`      | External handle type for incoming encrypted input                       |
| 10   | `bytes calldata inputProof`         | Coprocessor-signed proof binding the input to (contract, sender, chain) |
| 12   | `FHE.fromExternal(...)`             | Verifies the proof and returns an internal `euint32` handle             |
| 15   | `FHE.allowThis(...)`                | Grants the contract persistent permission on the handle                 |
| 16   | `FHE.allow(..., msg.sender)`        | Grants the sender permission to decrypt the value                       |

{% hint style="warning" %}
**Why two permission calls?**

- `FHE.allowThis()` allows the contract to use this handle in future transactions
- `FHE.allow(handle, msg.sender)` allows the sender to request decryption via `userDecrypt`

Without both, either the contract loses access after the transaction, or the user cannot decrypt. {% endhint %}

### The client (test code)

{% code title="test/EncryptSingleValue.ts" %}

```typescript
// Create encrypted input bound to (contract, sender)
const input = fhevm.createEncryptedInput(contractAddress, signers.alice.address);

// Add the value to encrypt
input.add32(123456);

// Encrypt and get results
const enc = await input.encrypt();

const inputEuint32 = enc.handles[0]; // The ciphertext handle
const inputProof = enc.inputProof; // The binding proof

// Send the transaction (sender must be signers.alice!)
const tx = await contract.connect(signers.alice).initialize(inputEuint32, inputProof);
await tx.wait();
```

{% endcode %}

{% hint style="danger" %}
**Critical: Sender must match!**

If you encrypt for Alice but send from Bob's wallet, `FHE.fromExternal` will revert because the proof encodes the
intended sender address and `FHE.fromExternal` checks it against `msg.sender`.

Note: `inputProof` is not signed by Alice — it is a bundle of coprocessor EIP-712 signatures that bind the ciphertext
handles to `(contract, sender, chain)` (and optional extra data). {% endhint %}

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags EncryptSingleValue

# Interact
npx hardhat --network localhost task:address
npx hardhat --network localhost task:initialize --value 42
npx hardhat --network localhost task:decrypt
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags EncryptSingleValue

# Interact
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:initialize --value 42
npx hardhat --network sepolia task:decrypt
```

{% endtab %} {% endtabs %}

{% hint style="warning" %}
**Sepolia ETH required**

Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from [Sepolia Faucet](https://sepoliafaucet.com/).
{% endhint %}

## Available Tasks

| Task              | Parameters         | Description                               |
| ----------------- | ------------------ | ----------------------------------------- |
| `task:address`    | —                  | Print deployed contract address           |
| `task:initialize` | `--value <uint32>` | Encrypt a uint32 and store it on-chain    |
| `task:decrypt`    | —                  | User-decrypt and display the stored value |

## Common mistakes

### Wrong sender (most common)

```typescript
// ❌ WRONG: Encrypt for Alice, but send from owner
const input = fhevm.createEncryptedInput(contractAddress, signers.alice.address);
const enc = await input.add32(123456).encrypt();
await contract.initialize(enc.handles[0], enc.inputProof); // Reverts!

// ✅ CORRECT: Encrypt for Alice, send from Alice
await contract.connect(signers.alice).initialize(enc.handles[0], enc.inputProof);
```

### Wrong contract address

```typescript
// ❌ WRONG: Encrypt for a different contract
const input = fhevm.createEncryptedInput(otherContractAddress, caller.address);
const enc = await input.add32(123456).encrypt();
await contract.initialize(enc.handles[0], enc.inputProof); // Reverts!
```

### Forgetting permissions

```solidity
// ❌ WRONG: No permissions granted
function initialize(externalEuint32 input, bytes calldata proof) external {
  _encryptedEuint32 = FHE.fromExternal(input, proof);
  // Missing: FHE.allowThis and FHE.allow
  // Result: Cannot access the handle in future transactions
}
```

## Related pages

- [Input Proofs](input-proofs.md) — Deep dive into why input proofs exist
- [Encrypt Multiple Values](encrypt-multiple-values.md) — Batch multiple values in one proof
- [Input Proof Mistakes](../../anti-patterns/input-proof-mistakes.md) — Common anti-patterns to avoid
- [Permission System](../permissions/README.md) — Understanding `allowThis` vs `allow`

## Source files

- Generator: `src/encrypt-single-value/`
- Contract: `src/encrypt-single-value/contracts/EncryptSingleValue.sol`
- Tests: `src/encrypt-single-value/test/EncryptSingleValue.ts`
- Tasks: `src/encrypt-single-value/tasks/EncryptSingleValue.ts`
