# FHE Add

{% hint style="info" %}
**One concept, one example**: This example focuses on a single key insight — every FHE operation
produces a **new ciphertext handle**, not an in-place update.
{% endhint %}

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example fhe-add
```

Then run it:

```bash
npm run create-example fhe-add ./output/fhe-add
cd ./output/fhe-add
npm install
npm run compile
npm run test
```

{% endhint %}

## Why this matters

In traditional Solidity, arithmetic operations modify values in place:

```solidity
_balance += amount;  // _balance is updated directly
```

In FHEVM, **every FHE operation creates a brand-new handle**. The original handles remain unchanged. This has critical
implications for permission management:

1. **New handle = new permissions needed**: The result handle starts with only ephemeral (transient) permission
2. **Contract must re-grant permissions**: Call `allowThis` to persist contract access
3. **User must be re-granted access**: Call `allow(user)` if the user needs to decrypt the result

## Code comparison

{% tabs %} {% tab title="PlaintextAdd.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

contract PlaintextAdd {
  uint8 private _a;
  uint8 private _b;
  uint8 private _result;

  function setA(uint8 value) external {
    _a = value;
  }

  function setB(uint8 value) external {
    _b = value;
  }

  function compute() external {
    _result = _a + _b; // Simple addition, value stored directly
  }

  function result() external view returns (uint8) {
    return _result; // Anyone can read the result
  }
}
```

{% endtab %}

{% tab title="FHEAdd.sol (Encrypted)" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, euint8, externalEuint8 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract FHEAdd is ZamaEthereumConfig {
  euint8 private _a;
  euint8 private _b;
  euint8 private _a_plus_b;

  function setA(externalEuint8 inputA, bytes calldata inputProof) external {
    _a = FHE.fromExternal(inputA, inputProof);
    FHE.allowThis(_a); // Contract retains permission for later use
  }

  function setB(externalEuint8 inputB, bytes calldata inputProof) external {
    _b = FHE.fromExternal(inputB, inputProof);
    FHE.allowThis(_b); // Contract retains permission for later use
  }

  function computeAPlusB() external {
    _a_plus_b = FHE.add(_a, _b); // Creates NEW handle
    FHE.allowThis(_a_plus_b); // Contract permission on result
    FHE.allow(_a_plus_b, msg.sender); // Caller can decrypt
  }

  function result() public view returns (euint8) {
    return _a_plus_b; // Returns handle, not plaintext
  }
}
```

{% endtab %} {% endtabs %}

## Key differences

| Aspect        | Plaintext                | FHE                                       |
| ------------- | ------------------------ | ----------------------------------------- |
| Data type     | `uint8`                  | `euint8` (handle)                         |
| Storage       | Actual value             | 32-byte handle pointing to encrypted data |
| Addition      | `_a + _b` modifies value | `FHE.add(_a, _b)` returns **new handle**  |
| Result access | Anyone can read          | Requires decryption permission            |
| Permission    | None needed              | Must grant `allowThis` + `allow(user)`    |

## Code walkthrough

### 1. Importing encrypted inputs

```solidity
function setA(externalEuint8 inputA, bytes calldata inputProof) external {
  _a = FHE.fromExternal(inputA, inputProof);
  FHE.allowThis(_a);
}
```

- `FHE.fromExternal` validates the input proof and returns a `euint8` handle
- The proof binds the ciphertext to `(contractAddress, msg.sender)` — only the signer who created the proof can submit
  it
- `FHE.allowThis(_a)` grants the contract **persistent** permission on `_a`, so `computeAPlusB()` can use it later

{% hint style="warning" %}
**Why is `allowThis` required in setters?**

Without `allowThis`, the contract only has **transient** permission on `_a`. After `setA` returns, the contract loses
access. Any future function trying to use `_a` (like `computeAPlusB`) will fail.
{% endhint %}

### 2. Computing the sum

```solidity
function computeAPlusB() external {
  _a_plus_b = FHE.add(_a, _b); // (1) New handle created
  FHE.allowThis(_a_plus_b); // (2) Contract permission
  FHE.allow(_a_plus_b, msg.sender); // (3) Caller permission
}
```

**Step-by-step:**

1. **`FHE.add(_a, _b)`**: The contract (not the caller) executes this operation. The contract must have permission on
   both `_a` and `_b` (granted via `allowThis` in the setters). The caller does NOT need permission on the inputs.

2. **`FHE.allowThis(_a_plus_b)`**: The result `_a_plus_b` is a **brand-new handle** with only ephemeral permission.
   Without this call, the contract cannot use `_a_plus_b` in future transactions.

3. **`FHE.allow(_a_plus_b, msg.sender)`**: Grants the caller permission to decrypt the result off-chain via user
   decryption.

{% hint style="info" %}
**Who performs the FHE operation?**

The **contract** executes `FHE.add`, not the caller. This means:

- The contract needs `allowThis` permission on inputs (`_a`, `_b`)
- The caller does NOT need any permission on inputs
- The caller only needs permission on the result (if they want to decrypt it)
{% endhint %}

### 3. Returning the result

```solidity
function result() public view returns (euint8) {
  return _a_plus_b; // This is a handle, NOT the plaintext value
}
```

The view function returns the **handle** (a 32-byte identifier), not the actual encrypted or decrypted value. To get the
plaintext, the caller must:

1. Have been granted `allow` permission on the handle
2. Perform user decryption off-chain using `fhevm.userDecryptEuint()`

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags FHEAdd

# Interact
npx hardhat --network localhost task:address # Print deployed FHEAdd address
npx hardhat --network localhost task:set-a --value 80 # Encrypt value and set operand A
npx hardhat --network localhost task:set-b --value 123 # Encrypt value and set operand B
npx hardhat --network localhost task:compute # Compute A+B (homomorphically)
npx hardhat --network localhost task:decrypt # User-decrypt the result
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags FHEAdd

# Interact
npx hardhat --network sepolia task:address # Print deployed FHEAdd address
npx hardhat --network sepolia task:set-a --value 80 # Encrypt value and set operand A
npx hardhat --network sepolia task:set-b --value 123 # Encrypt value and set operand B
npx hardhat --network sepolia task:compute # Compute A+B (homomorphically)
npx hardhat --network sepolia task:decrypt # User-decrypt the result
```

{% hint style="warning" %}
**Sepolia ETH required**: Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from
[Sepolia Faucet](https://sepoliafaucet.com/).
{% endhint %}
{% endtab %}
{% endtabs %}

## Common mistakes

{% hint style="danger" %}
**Missing `allowThis` in setters**

```solidity
// ❌ WRONG: Contract loses permission after function exits
function setA(externalEuint8 inputA, bytes calldata inputProof) external {
  _a = FHE.fromExternal(inputA, inputProof);
  // Missing: FHE.allowThis(_a);
}

// Later, this will FAIL:
function computeAPlusB() external {
  _a_plus_b = FHE.add(_a, _b); // Reverts! Contract has no permission on _a
}
```

**Fix**: Always call `FHE.allowThis()` when storing a handle for later use.
{% endhint %}

{% hint style="danger" %}
**Missing `allow(msg.sender)` on result**

```solidity
// ❌ WRONG: Caller cannot decrypt the result
function computeAPlusB() external {
  _a_plus_b = FHE.add(_a, _b);
  FHE.allowThis(_a_plus_b);
  // Missing: FHE.allow(_a_plus_b, msg.sender);
}
```

The result is stored correctly, but the caller cannot perform user decryption because they were never granted
permission.

**Fix**: Call `FHE.allow(handle, msg.sender)` if the caller needs to decrypt.
{% endhint %}

## Permission flow diagram

```
                    Alice                          Contract                         Bob
                      │                               │                              │
     setA(80)         │───── externalEuint8 ─────────>│                              │
                      │      + inputProof             │                              │
                      │                               │ _a = FHE.fromExternal(...)   │
                      │                               │ FHE.allowThis(_a)            │
                      │                               │ [Contract has _a permission] │
                      │                               │                              │
     setB(123)        │───── externalEuint8 ─────────>│                              │
                      │      + inputProof             │                              │
                      │                               │ _b = FHE.fromExternal(...)   │
                      │                               │ FHE.allowThis(_b)            │
                      │                               │ [Contract has _b permission] │
                      │                               │                              │
                      │                               │<───── computeAPlusB() ───────│
                      │                               │                              │
                      │                               │ _a_plus_b = FHE.add(_a, _b)  │
                      │                               │ FHE.allowThis(_a_plus_b)     │
                      │                               │ FHE.allow(_a_plus_b, Bob)    │
                      │                               │ [Bob can decrypt result]     │
                      │                               │                              │
                      │                               │<───── userDecrypt ───────────│
                      │                               │                              │
                      │                               │───────── 203 ───────────────>│
```

## Related

- **Prerequisite**: [FHE Counter](fhe-counter.md) — Start here to understand input proofs and basic permissions
- **Next**: [FHE Select](fhe-select.md) — Conditional operations on encrypted values
- **Deep dive**: [Ciphertext Handles](../handles/README.md) — Understanding what `euint*` types actually store
- **Reference**: [FHE Operations](../../reference/fhe-operations.md) — Complete list of FHE operations

## Files

| File                               | Description                              |
| ---------------------------------- | ---------------------------------------- |
| `contracts/FHEAdd.sol`             | Main contract implementation             |
| `test/FHEAdd.ts`                   | Test suite with permission flow examples |
| `tasks/FHEAdd.ts`                  | Hardhat tasks for CLI interaction        |
| `deploy/deploy.ts`                 | Deployment script                        |
