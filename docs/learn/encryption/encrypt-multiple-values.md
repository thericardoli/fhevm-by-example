# Encrypt Multiple Values

> Import multiple encrypted values with a single input proof — demonstrates batching and positional handle ordering.

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example encrypt-multiple-values
```

Then run it:

```bash
npm run create-example encrypt-multiple-values ./output/encrypt-multiple-values
cd ./output/encrypt-multiple-values
npm install
npm run compile
npm run test
```

{% endhint %}

This page explains how to encrypt multiple values off-chain and import them together with one shared proof. It's
implemented in the generator example `src/encrypt-multiple-values/`.

## Why batch encryption?

Often you need to send multiple encrypted values in a single transaction — for example, a transfer amount and a
recipient address, or multiple auction parameters. Instead of generating separate proofs for each value, FHEVM lets you
batch them:

- **Efficiency**: One proof covers all values, reducing client-side computation
- **Atomicity**: All values are bound together to the same `(contract, sender)` pair
- **Gas savings**: Single proof verification on-chain instead of multiple

{% hint style="info" %}
**How batching works**

Call `add*()` multiple times on the same `EncryptedInput` object. When you call `encrypt()`, you get:

- `handles[]`: An array of ciphertext handles, one per `add*()` call
- `inputProof`: A single proof that covers ALL handles
{% endhint %}

## The batching flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         Off-chain (Client SDK)                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  1. Create encrypted input bound to (contract, sender)                      │
│     └── const input = createEncryptedInput(contractAddress, userAddress)    │
│                                                                             │
│  2. Add values IN ORDER (order matters!)                                    │
│     └── input.addBool(true)                    // handles[0]                │
│     └── input.add32(123456)                    // handles[1]                │
│     └── input.addAddress(0x...)                // handles[2]                │
│                                                                             │
│  3. Encrypt once to get all handles + one proof                             │
│     └── const { handles, inputProof } = await input.encrypt()               │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           On-chain (Contract)                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  4. Contract parameters must match handle order                             │
│     └── function initialize(                                                │
│             externalEbool inputBool,     // must be handles[0]              │
│             externalEuint32 inputUint,   // must be handles[1]              │
│             externalEaddress inputAddr,  // must be handles[2]              │
│             bytes calldata inputProof    // shared proof                    │
│         )                                                                   │
│                                                                             │
│  5. Import each with the SAME proof                                         │
│     └── FHE.fromExternal(inputBool, inputProof)                             │
│     └── FHE.fromExternal(inputUint, inputProof)                             │
│     └── FHE.fromExternal(inputAddr, inputProof)                             │
│                                                                             │
│  6. Grant permissions for EACH handle separately                            │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

{% hint style="danger" %}
**Critical: Order is positional!**

The order of `add*()` calls defines the handle order. If you call `addBool`, then `add32`, then `addAddress`, the
contract must receive them in that exact order. Swapping arguments will cause type mismatches and incorrect decryption.
{% endhint %}

## Code walkthrough

### The contract

{% code title="contracts/EncryptMultipleValues.sol" lineNumbers="true" %}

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

  function initialize(
    externalEbool inputEbool,
    externalEuint32 inputEuint32,
    externalEaddress inputEaddress,
    bytes calldata inputProof
  ) external {
    // Import all three with the SAME proof
    _encryptedEbool = FHE.fromExternal(inputEbool, inputProof);
    _encryptedEuint32 = FHE.fromExternal(inputEuint32, inputProof);
    _encryptedEaddress = FHE.fromExternal(inputEaddress, inputProof);

    // Grant permissions for EACH handle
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

{% endcode %}

Key observations:

| Aspect                     | Detail                                                         |
| -------------------------- | -------------------------------------------------------------- |
| **Same proof**             | All three `FHE.fromExternal` calls use the same `inputProof`   |
| **Parameter order**        | Must match client-side `add*()` order: bool → uint32 → address |
| **Per-handle permissions** | Each stored handle needs its own `allowThis` + `allow` calls   |

### The client (test code)

{% code title="test/EncryptMultipleValues.ts" %}

```typescript
const input = fhevm.createEncryptedInput(contractAddress, signers.alice.address);

// Order matters! This defines handles[0], handles[1], handles[2]
input.addBool(true);
input.add32(123456);
input.addAddress(signers.owner.address);

const enc = await input.encrypt();

// handles are positional
const inputEbool = enc.handles[0]; // from addBool
const inputEuint32 = enc.handles[1]; // from add32
const inputEaddress = enc.handles[2]; // from addAddress
const inputProof = enc.inputProof; // shared proof

// Send to contract (order must match!)
await contract.connect(signers.alice).initialize(
  inputEbool, // corresponds to externalEbool
  inputEuint32, // corresponds to externalEuint32
  inputEaddress, // corresponds to externalEaddress
  inputProof,
);
```

{% endcode %}

## Comparison: Single vs Multiple

{% tabs %} {% tab title="Single Value" %}

```typescript
// Client
const input = fhevm.createEncryptedInput(contract, user);
input.add32(42);
const { handles, inputProof } = await input.encrypt();

// Contract
function init(externalEuint32 val, bytes calldata proof) {
    _val = FHE.fromExternal(val, proof);
}
```

{% endtab %}

{% tab title="Multiple Values" %}

```typescript
// Client
const input = fhevm.createEncryptedInput(contract, user);
input.addBool(true);     // handles[0]
input.add32(42);         // handles[1]
input.addAddress(addr);  // handles[2]
const { handles, inputProof } = await input.encrypt();

// Contract
function init(
    externalEbool a,      // handles[0]
    externalEuint32 b,    // handles[1]
    externalEaddress c,   // handles[2]
    bytes calldata proof  // same for all
) {
    _a = FHE.fromExternal(a, proof);
    _b = FHE.fromExternal(b, proof);
    _c = FHE.fromExternal(c, proof);
}
```

{% endtab %} {% endtabs %}

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags EncryptMultipleValues

# Interact
npx hardhat --network localhost task:address
npx hardhat --network localhost task:initialize --a true --b 123456 --c 0x0000000000000000000000000000000000000001
npx hardhat --network localhost task:decrypt
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags EncryptMultipleValues

# Interact
npx hardhat --network sepolia task:address
npx hardhat --network sepolia task:initialize --a true --b 123456 --c 0x0000000000000000000000000000000000000001
npx hardhat --network sepolia task:decrypt
```

{% endtab %} {% endtabs %}

{% hint style="warning" %}
**Sepolia ETH required**

Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from [Sepolia Faucet](https://sepoliafaucet.com/).
{% endhint %}

## Available Tasks

| Task              | Parameters                              | Description                             |
| ----------------- | --------------------------------------- | --------------------------------------- |
| `task:address`    | —                                       | Print deployed contract address         |
| `task:initialize` | `--a <bool> --b <uint32> --c <address>` | Encrypt three values and store on-chain |
| `task:decrypt`    | —                                       | User-decrypt and display all values     |

## Common mistakes

### Mismatched order (silent bug!)

```typescript
// Client: addBool, add32, addAddress
input.addBool(true);
input.add32(123456);
input.addAddress(addr);

// ❌ WRONG: Contract expects different order
function init(
    externalEuint32 b,    // Oops! This receives the bool handle
    externalEbool a,      // This receives the uint32 handle
    externalEaddress c,
    bytes calldata proof
)
```

{% hint style="danger" %}
**This compiles and runs, but decrypts garbage!**

The contract will accept the wrong-typed handles and store them. When you decrypt, you'll get nonsensical values because
the handle metadata doesn't match the expected type.
{% endhint %}

### Forgetting permissions for one handle

```solidity
// ❌ WRONG: Only granted permissions for two handles
FHE.allowThis(_encryptedEbool);
FHE.allow(_encryptedEbool, msg.sender);

FHE.allowThis(_encryptedEuint32);
FHE.allow(_encryptedEuint32, msg.sender);

// Missing: permissions for _encryptedEaddress!
// Result: task:decrypt will fail for the address value
```

### Wrong sender (same as single value)

```typescript
// Encrypt for Alice
const input = fhevm.createEncryptedInput(contractAddress, signers.alice.address);
// ...
const enc = await input.encrypt();

// ❌ WRONG: Send from owner instead of Alice
await contract.initialize(enc.handles[0], enc.handles[1], enc.handles[2], enc.inputProof);
// Reverts because msg.sender (owner) doesn't match proof binding (alice)
```

## Related pages

- [Input Proofs](input-proofs.md) — Why input proofs exist and how they work
- [Encrypt Single Value](encrypt-single-value.md) — Simpler single-value example
- [Input Proof Mistakes](../../anti-patterns/input-proof-mistakes.md) — Common anti-patterns to avoid
- [Permission System](../permissions/README.md) — Understanding `allowThis` vs `allow`

## Source files

- Generator: `src/encrypt-multiple-values/`
- Contract: `src/encrypt-multiple-values/contracts/EncryptMultipleValues.sol`
- Tests: `src/encrypt-multiple-values/test/EncryptMultipleValues.ts`
- Tasks: `src/encrypt-multiple-values/tasks/EncryptMultipleValues.ts`
