# FHE If-Then-Else: Conditional Logic on Encrypted Values

## Overview

This example demonstrates **conditional selection** on encrypted values—one of the most important and often
misunderstood concepts in FHE programming. It answers a critical question: **"How do I write if/else logic when I can't
see the values?"**

In regular Solidity, you'd write:

```solidity
if (a >= b) {
    max = a;
} else {
    max = b;
}
```

But with encrypted values, **this doesn't work**. You cannot use a standard `if` statement because:

1. The comparison `a >= b` produces an **encrypted boolean** (`ebool`), not a regular `bool`
2. Solidity's `if` statement requires a plaintext `bool` to decide which branch to execute
3. If you could branch based on encrypted data, an observer could learn information from which code path executed

FHEVM solves this with `FHE.select(condition, ifTrue, ifFalse)`—a special operation that evaluates **both branches** and
returns the appropriate result without revealing which was chosen.

{% hint style="danger" %}
**Critical Concept:** You cannot use `if (encryptedBool)` in Solidity. Encrypted booleans are ciphertext handles, not
actual `true`/`false` values. The compiler will reject this, and even if it compiled, it would leak information.
{% endhint %}

{% hint style="info" %}
**What you'll learn:**

- Why regular `if/else` statements don't work with encrypted values
- How `FHE.ge()` produces an encrypted boolean (`ebool`)
- How `FHE.select()` implements branchless conditional logic
- Why both branches are always evaluated (no short-circuiting)
{% endhint %}

## Quickstart

### 1. Generate a Standalone Repository

```bash
npm run create-example basic output/basic
```

### 2. Install, Compile, and Test

```bash
cd output/basic
npm install
npm run compile
npm run test
```

You should see:

```
FHEIfThenElse
  ✓ a >= b ? a : b should succeed
```

## The Problem: Why Regular If/Else Fails

Consider this **broken** code:

```solidity
// THIS DOES NOT WORK!
function computeMax() external {
  if (_a >= _b) {
    // Error: Can't compare encrypted values with >=
    _max = _a;
  } else {
    _max = _b;
  }
}
```

This fails for two reasons:

### Reason 1: Type Mismatch

The `>=` operator in Solidity expects `uint` operands and returns `bool`. But `_a` and `_b` are `euint8` (encrypted
integers). The compiler doesn't know how to compare them.

### Reason 2: Information Leakage

Even if you could somehow get a `bool` result, using it in an `if` statement would leak information. Consider:

```solidity
// Hypothetically broken code
if (someEncryptedCondition) {
    // This branch has different gas costs or side effects
    expensiveOperation();
} else {
    cheapOperation();
}
```

An observer watching gas usage could deduce whether `someEncryptedCondition` was true or false.

{% hint style="warning" %}
**Security Principle:** In FHE, the execution path must not depend on encrypted values. Both branches must always
execute identically from an observer's perspective.
{% endhint %}

## The Solution: FHE.select()

FHEVM provides a branchless conditional operator:

```solidity
euint8 result = FHE.select(eboolCondition, ifTrueValue, ifFalseValue);
```

This is equivalent to the ternary operator `condition ? ifTrue : ifFalse`, but:

- **Both branches are always evaluated** (no short-circuiting)
- **The selection happens inside the ciphertext** (no plaintext decision)
- **Gas cost is constant** regardless of which value is selected

## Contract Walkthrough

### Imports

```solidity
import { FHE, ebool, euint8, externalEuint8 } from "@fhevm/solidity/lib/FHE.sol";
```

Note the addition of `ebool`—the encrypted boolean type. This is returned by comparison operations.

### State Variables

```solidity
contract FHEIfThenElse is ZamaEthereumConfig {
  euint8 private _a;
  euint8 private _b;
  euint8 private _max;
}
```

### setA() and setB()

```solidity
function setA(externalEuint8 inputA, bytes calldata inputProof) external {
  _a = FHE.fromExternal(inputA, inputProof);
  FHE.allowThis(_a);
}

function setB(externalEuint8 inputB, bytes calldata inputProof) external {
  _b = FHE.fromExternal(inputB, inputProof);
  FHE.allowThis(_b);
}
```

Standard setters that verify input proofs and grant contract permission.

### computeMax() - The Key Function

```solidity
function computeMax() external {
  // Step 1: Encrypted comparison
  ebool _a_ge_b = FHE.ge(_a, _b);

  // Step 2: Branchless selection
  _max = FHE.select(_a_ge_b, _a, _b);

  // Step 3: Grant permissions
  FHE.allowThis(_max);
  FHE.allow(_max, msg.sender);
}
```

Let's break this down:

#### Step 1: Encrypted Comparison

```solidity
ebool _a_ge_b = FHE.ge(_a, _b);
```

`FHE.ge()` (greater-than-or-equal) compares two encrypted values and returns an **encrypted boolean** (`ebool`). The
result is a ciphertext—neither the contract nor validators know if it's "true" or "false".

Available comparison operations:

| Operation | Function       | Returns |
| --------- | -------------- | ------- |
| `a == b`  | `FHE.eq(a, b)` | `ebool` |
| `a != b`  | `FHE.ne(a, b)` | `ebool` |
| `a >= b`  | `FHE.ge(a, b)` | `ebool` |
| `a > b`   | `FHE.gt(a, b)` | `ebool` |
| `a <= b`  | `FHE.le(a, b)` | `ebool` |
| `a < b`   | `FHE.lt(a, b)` | `ebool` |

#### Step 2: Branchless Selection

```solidity
_max = FHE.select(_a_ge_b, _a, _b);
```

This is the FHE equivalent of `_a >= _b ? _a : _b`. The FHE coprocessor:

1. Receives all three ciphertexts (`_a_ge_b`, `_a`, `_b`)
2. Computes the result homomorphically
3. Returns a new ciphertext containing the maximum value

{% hint style="success" %}
**Best Practice:** Think of `FHE.select()` as "choose" rather than "branch". Both options are processed; one is
returned.
{% endhint %}

#### Step 3: Permission Grants

```solidity
FHE.allowThis(_max);
FHE.allow(_max, msg.sender);
```

As with all FHE operations, the result needs permissions. The contract needs to use it in future operations, and
`msg.sender` needs to decrypt it.

## Comparison: FHE vs Plaintext Logic

{% tabs %}

{% tab title="Plaintext (Regular Solidity)" %}

```solidity
function computeMax() external view returns (uint8) {
  // Direct comparison and branching
  if (a >= b) {
    return a;
  } else {
    return b;
  }
}
```

- Comparison returns `bool`
- `if` statement branches based on result
- Only one branch executes
- Observer can potentially see which branch ran {% endtab %}

{% tab title="Encrypted (FHEVM)" %}

```solidity
function computeMax() external {
  // Encrypted comparison
  ebool _a_ge_b = FHE.ge(_a, _b);

  // Branchless selection
  _max = FHE.select(_a_ge_b, _a, _b);

  // Permissions for result
  FHE.allowThis(_max);
  FHE.allow(_max, msg.sender);
}
```

- Comparison returns `ebool` (encrypted)
- `FHE.select()` evaluates both options
- Selection happens inside ciphertext
- Observer learns nothing about which value was chosen {% endtab %}

{% endtabs %}

## Tests Walkthrough

### Success Case: Computing max(80, 123)

```typescript
it("a >= b ? a : b should succeed", async function () {
  const a = 80;
  const b = 123;

  // Alice sets encrypted values
  const inputA = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(a).encrypt();
  await contract.connect(signers.alice).setA(inputA.handles[0], inputA.inputProof);

  const inputB = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(b).encrypt();
  await contract.connect(signers.alice).setB(inputB.handles[0], inputB.inputProof);

  // Bob computes the max
  await contract.connect(bob).computeMax();

  // Bob decrypts and verifies
  const encryptedMax = await contract.result();
  const clearMax = await fhevm.userDecryptEuint(FhevmType.euint8, encryptedMax, contractAddress, bob);

  // max(80, 123) = 123
  expect(clearMax).to.equal(a >= b ? a : b);
});
```

The test verifies that:

1. `FHE.ge(80, 123)` correctly produces an encrypted "false" (80 is not >= 123)
2. `FHE.select(false, 80, 123)` correctly returns 123
3. Bob can decrypt the result because he called `computeMax()`

{% hint style="info" %}
**Try changing the values:** Set `a = 200` and `b = 123` to verify the other branch works correctly.
{% endhint %}

## Common Patterns

### Min/Max Functions

```solidity
function min(euint8 a, euint8 b) internal returns (euint8) {
  ebool aLessOrEqual = FHE.le(a, b);
  return FHE.select(aLessOrEqual, a, b);
}

function max(euint8 a, euint8 b) internal returns (euint8) {
  ebool aGreaterOrEqual = FHE.ge(a, b);
  return FHE.select(aGreaterOrEqual, a, b);
}
```

### Clamping to a Range

```solidity
function clamp(euint8 value, euint8 minVal, euint8 maxVal) internal returns (euint8) {
  // First, ensure value >= minVal
  ebool belowMin = FHE.lt(value, minVal);
  euint8 clampedLow = FHE.select(belowMin, minVal, value);

  // Then, ensure result <= maxVal
  ebool aboveMax = FHE.gt(clampedLow, maxVal);
  return FHE.select(aboveMax, maxVal, clampedLow);
}
```

### Conditional Assignment

```solidity
function updateIfPositive(euint8 newValue, euint8 threshold) internal {
  ebool isPositive = FHE.gt(newValue, threshold);
  _value = FHE.select(isPositive, newValue, _value);
  FHE.allowThis(_value);
}
```

## Key Takeaways

1. **No `if` on encrypted values**: Solidity's control flow cannot depend on encrypted data. Use `FHE.select()` instead.

2. **Comparisons return `ebool`**: `FHE.ge()`, `FHE.gt()`, etc. return encrypted booleans, not plaintext `bool`.

3. **Both branches always evaluate**: `FHE.select()` computes both options and chooses one—there's no short-circuit
   optimization.

4. **Constant-time execution**: The gas cost and execution trace are identical regardless of which value is selected,
   preventing timing attacks.

5. **Chain selections for complex logic**: You can nest or chain `FHE.select()` calls for multi-way conditionals.

## Troubleshooting

### "Type error: Operator >= not compatible with types euint8 and euint8"

**Cause:** You're trying to use Solidity's built-in comparison operators on encrypted types.

**Solution:** Use FHE comparison functions:

```solidity
// Wrong
if (_a >= _b) { ... }

// Right
ebool isGreaterOrEqual = FHE.ge(_a, _b);
```

### "Type error: If condition must be bool, got ebool"

**Cause:** You're trying to use an encrypted boolean in a Solidity `if` statement.

**Solution:** Use `FHE.select()` for conditional logic:

```solidity
// Wrong
if (encryptedCondition) {
    result = valueA;
} else {
    result = valueB;
}

// Right
result = FHE.select(encryptedCondition, valueA, valueB);
```

### Gas costs seem high for simple comparisons

**Cause:** FHE operations are computationally expensive. Each `FHE.ge()` and `FHE.select()` involves homomorphic
computation.

**Solution:** This is expected. Minimize the number of FHE operations where possible, but don't sacrifice security for
gas savings.

## Further Reading

- [FHE Counter](./fhe-counter.md) - Basic encrypted state and permissions
- [FHE Add](./fheadd.md) - Multi-user computation patterns
- [Access Control](./access-control.md) - Advanced permission management
- [Anti-Patterns](./anti-patterns/README.md) - Common mistakes to avoid

---
