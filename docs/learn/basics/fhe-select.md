# FHE Select (Encrypted If-Then-Else)

{% hint style="info" %}
**One concept, one example**: This example demonstrates **encrypted conditional logic** — how to
branch on encrypted conditions without revealing which branch was taken.
{% endhint %}

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example fhe-select
```

Then run it:

```bash
npm run create-example fhe-select ./output/fhe-select
cd ./output/fhe-select
npm install
npm run compile
npm run test
```

{% endhint %}

## Why this matters

In traditional programming, `if-else` statements reveal which branch was executed through timing, gas usage, or state
changes. In privacy-preserving computation, this leaks information.

```solidity
// ❌ WRONG: This reveals which branch was taken
if (a >= b) {
    result = a;  // Observer knows a >= b
} else {
    result = b;  // Observer knows a < b
}
```

FHEVM solves this with `FHE.select` — a function that:

1. Evaluates **both branches**
2. Selects one result based on an **encrypted condition**
3. Never reveals which branch was chosen

## The pattern: Encrypted max

This example computes `max(a, b)` without revealing:

- The values of `a` or `b`
- Whether `a >= b` or `a < b`
- Which value was selected

```solidity
ebool condition = FHE.ge(_a, _b);      // Encrypted: is a >= b?
euint8 result = FHE.select(condition, _a, _b);  // Select without revealing
```

## Code comparison

{% tabs %} {% tab title="PlaintextMax.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

contract PlaintextMax {
  uint8 private _a;
  uint8 private _b;
  uint8 private _max;

  function setA(uint8 value) external {
    _a = value;
  }

  function setB(uint8 value) external {
    _b = value;
  }

  function computeMax() external {
    // This reveals which branch was taken!
    if (_a >= _b) {
      _max = _a;
    } else {
      _max = _b;
    }
  }

  function result() external view returns (uint8) {
    return _max;
  }
}
```

{% endtab %}

{% tab title="FHEIfThenElse.sol (Encrypted)" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import { FHE, ebool, euint8, externalEuint8 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract FHEIfThenElse is ZamaEthereumConfig {
  euint8 private _a;
  euint8 private _b;
  euint8 private _max;

  function setA(externalEuint8 inputA, bytes calldata inputProof) external {
    _a = FHE.fromExternal(inputA, inputProof);
    FHE.allowThis(_a);
  }

  function setB(externalEuint8 inputB, bytes calldata inputProof) external {
    _b = FHE.fromExternal(inputB, inputProof);
    FHE.allowThis(_b);
  }

  function computeMax() external {
    ebool aGeB = FHE.ge(_a, _b); // Encrypted comparison
    _max = FHE.select(aGeB, _a, _b); // Encrypted selection
    FHE.allowThis(_max);
    FHE.allow(_max, msg.sender);
  }

  function result() public view returns (euint8) {
    return _max;
  }
}
```

{% endtab %} {% endtabs %}

## Key differences

| Aspect     | Plaintext                  | FHE                              |
| ---------- | -------------------------- | -------------------------------- |
| Comparison | `_a >= _b` returns `bool`  | `FHE.ge(_a, _b)` returns `ebool` |
| Branching  | `if-else` reveals choice   | `FHE.select` hides choice        |
| Evaluation | Short-circuit (one branch) | Both branches evaluated          |
| Privacy    | Leaks comparison result    | Comparison stays encrypted       |

## Code walkthrough

### 1. Encrypted comparison

```solidity
ebool aGeB = FHE.ge(_a, _b);
```

`FHE.ge` (greater-than-or-equal) compares two encrypted values and returns an **encrypted boolean** (`ebool`). The
result is NOT a plaintext `true` or `false` — it's a ciphertext handle representing the comparison result.

Available comparison functions:

| Function       | Description                              |
| -------------- | ---------------------------------------- |
| `FHE.eq(a, b)` | Encrypted equality (a == b)              |
| `FHE.ne(a, b)` | Encrypted inequality (a != b)            |
| `FHE.lt(a, b)` | Encrypted less-than (a < b)              |
| `FHE.le(a, b)` | Encrypted less-than-or-equal (a <= b)    |
| `FHE.gt(a, b)` | Encrypted greater-than (a > b)           |
| `FHE.ge(a, b)` | Encrypted greater-than-or-equal (a >= b) |

### 2. Encrypted selection

```solidity
_max = FHE.select(aGeB, _a, _b);
```

`FHE.select(condition, ifTrue, ifFalse)` works like a ternary operator:

- If `condition` is encrypted `true`, returns `ifTrue`
- If `condition` is encrypted `false`, returns `ifFalse`

**Critical difference from `if-else`**: Both `ifTrue` and `ifFalse` are always evaluated. There's no short-circuit
optimization. This is intentional — it prevents timing attacks that could reveal the condition.

{% hint style="warning" %}
**No short-circuit evaluation**

`FHE.select` always evaluates both branches. If your branches have expensive computations, both will execute regardless
of the condition. Design your code accordingly.
{% endhint %}

### 3. Granting permissions

```solidity
FHE.allowThis(_max);
FHE.allow(_max, msg.sender);
```

Just like other FHE operations, `FHE.select` returns a **new handle**. You must grant permissions:

- `allowThis`: So the contract can use `_max` later
- `allow(msg.sender)`: So the caller can decrypt the result

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags FHESelect

# Interact
npx hardhat --network localhost task:address # Print deployed FHEIfThenElse address
npx hardhat --network localhost task:set-a --value 80 # Encrypt value and set operand A
npx hardhat --network localhost task:set-b --value 123 # Encrypt value and set operand B
npx hardhat --network localhost task:compute # Compute max(a,b) without leaking branch
npx hardhat --network localhost task:decrypt # User-decrypt the result
npx hardhat --network localhost task:set-a --value 200 # Set A again
npx hardhat --network localhost task:set-b --value 50 # Set B again
npx hardhat --network localhost task:compute # Compute again
npx hardhat --network localhost task:decrypt # Decrypt again
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags FHESelect

# Interact
npx hardhat --network sepolia task:address # Print deployed FHEIfThenElse address
npx hardhat --network sepolia task:set-a --value 80 # Encrypt value and set operand A
npx hardhat --network sepolia task:set-b --value 123 # Encrypt value and set operand B
npx hardhat --network sepolia task:compute # Compute max(a,b) without leaking branch
npx hardhat --network sepolia task:decrypt # User-decrypt the result
```

{% hint style="warning" %}
**Sepolia ETH required**: Ensure your wallet has Sepolia ETH for gas fees. Get test ETH from
[Sepolia Faucet](https://sepoliafaucet.com/).
{% endhint %}

{% endtab %} {% endtabs %}

## Common mistakes

{% hint style="danger" %}
**Using Solidity `if` with `ebool`**

```solidity
// ❌ WRONG: ebool cannot be used in Solidity if statements
ebool condition = FHE.ge(_a, _b);
if (condition) {  // COMPILE ERROR: ebool is not bool
    _max = _a;
}
```

`ebool` is an encrypted type (a handle), not a Solidity `bool`. You cannot use it in `if` statements, `require`, or any
construct expecting a plaintext boolean.

**Fix**: Always use `FHE.select` for conditional logic on encrypted values.
{% endhint %}

{% hint style="danger" %}
**Forgetting permissions on the result**

```solidity
function computeMax() external {
  ebool aGeB = FHE.ge(_a, _b);
  _max = FHE.select(aGeB, _a, _b);
  // Missing: FHE.allowThis(_max);
  // Missing: FHE.allow(_max, msg.sender);
}
```

The result `_max` is a new handle. Without permissions:

- The contract can't use `_max` in future calls (missing `allowThis`)
- The caller can't decrypt `_max` (missing `allow`)

**Fix**: Always grant both permissions after `FHE.select`.
{% endhint %}

{% hint style="warning" %}
**Asymmetric branch costs**

```solidity
// Potentially problematic: expensive vs cheap branches
_result = FHE.select(
    condition,
    expensiveComputation(),  // Always runs
    cheapComputation()       // Always runs
);
```

Both branches execute regardless of the condition. If one branch is much more expensive, you still pay for both.

**Mitigation**: Design branches to have similar computational costs when possible.
{% endhint %}

## How it works: No information leakage

```
                         Encrypted Domain
    ┌─────────────────────────────────────────────────────────┐
    │                                                         │
    │   _a = handle(80)      _b = handle(123)                 │
    │        │                     │                          │
    │        └──────────┬──────────┘                          │
    │                   │                                     │
    │            FHE.ge(_a, _b)                               │
    │                   │                                     │
    │                   ▼                                     │
    │         aGeB = handle(false)  ← Still encrypted!        │
    │                   │                                     │
    │    ┌──────────────┼──────────────┐                      │
    │    │              │              │                      │
    │    ▼              ▼              ▼                      │
    │   _a            aGeB            _b                      │
    │    │              │              │                      │
    │    └──────────────┼──────────────┘                      │
    │                   │                                     │
    │         FHE.select(aGeB, _a, _b)                        │
    │                   │                                     │
    │                   ▼                                     │
    │         _max = handle(123)  ← Result encrypted          │
    │                                                         │
    └─────────────────────────────────────────────────────────┘

    Only when user decrypts (with permission) is the value revealed.
```

## Use cases

`FHE.select` enables many privacy-preserving patterns:

- **Auctions**: Select highest bid without revealing individual bids
- **Voting**: Tally votes without revealing individual choices
- **Games**: Make decisions based on hidden game state
- **Finance**: Apply conditional logic to private balances

## Related

- **Prerequisite**: [FHE Counter](fhe-counter.md) — Understand input proofs and permissions first
- **Previous**: [FHE Add](fhe-add.md) — Basic FHE arithmetic operations
- **Advanced**: [Blind Auction](../../advanced/blind-auction.md) — Real-world use of `FHE.select`
- **Reference**: [FHE Operations](../../reference/fhe-operations.md) — Complete operation list

## Files

| File                                         | Description                       |
| -------------------------------------------- | --------------------------------- |
| `contracts/FHEIfThenElse.sol`                | Main contract with encrypted max  |
| `test/FHEIfThenElse.ts`                      | Test suite demonstrating select   |
| `tasks/FHESelect.ts`                         | Hardhat tasks for CLI interaction |
| `deploy/deploy.ts`                           | Deployment script                 |
