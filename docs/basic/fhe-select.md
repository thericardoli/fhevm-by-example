---
description: "Encrypted conditionals using FHE.select — branching without revealing the condition."
---

# FHE Select (Encrypted If-Then-Else)

Traditional `if/else` reveals which branch was taken. In FHEVM, `FHE.select` computes both branches and picks the result based on an encrypted condition — without revealing which branch was chosen.

## What You Will Learn

- How `FHE.select` enables encrypted conditionals
- Using comparison operations (`FHE.ge`, `FHE.lt`, etc.)
- Building a max function without revealing which input was larger

{% hint style="info" %}
**Prerequisite**: Familiarity with [FHE Counter](fhe-counter.md) concepts (handles, `allowThis`, `allow`).
{% endhint %}

## The Problem with Traditional Branching

```solidity
// ❌ Traditional approach: reveals which value is larger
function max(uint8 a, uint8 b) public pure returns (uint8) {
    if (a >= b) {  // This comparison is public!
        return a;
    } else {
        return b;
    }
}
```

An observer can see which branch executed, leaking information about `a` and `b`.

## The Solution: FHE.select

```solidity
// ✅ FHEVM approach: comparison and selection are encrypted
function computeMax() external {
    ebool _a_ge_b = FHE.ge(_a, _b);           // Encrypted comparison
    _max = FHE.select(_a_ge_b, _a, _b);       // Encrypted selection
    
    FHE.allowThis(_max);
    FHE.allow(_max, msg.sender);
}
```

`FHE.select(condition, ifTrue, ifFalse)` returns:
- `ifTrue` if `condition` is encrypted `true`
- `ifFalse` if `condition` is encrypted `false`

**The result is encrypted**, and no one learns which value was larger.

## Full Contract

```solidity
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
        ebool _a_ge_b = FHE.ge(_a, _b);  // a >= b?
        _max = FHE.select(_a_ge_b, _a, _b);  // max = a >= b ? a : b
        
        FHE.allowThis(_max);
        FHE.allow(_max, msg.sender);
    }

    function result() public view returns (euint8) {
        return _max;
    }
}
```

## Comparison Operations

| Operation | Description | Returns |
|-----------|-------------|---------|
| `FHE.eq(a, b)` | a == b | `ebool` |
| `FHE.ne(a, b)` | a != b | `ebool` |
| `FHE.lt(a, b)` | a < b | `ebool` |
| `FHE.le(a, b)` | a <= b | `ebool` |
| `FHE.gt(a, b)` | a > b | `ebool` |
| `FHE.ge(a, b)` | a >= b | `ebool` |

All return `ebool` — an encrypted boolean that doesn't reveal the comparison result.

## Key Insight: No Short-Circuit Evaluation

In traditional code:
```solidity
if (condition) {
    expensiveOperation();  // Only runs if condition is true
}
```

In FHEVM with `FHE.select`:
```solidity
euint32 result = FHE.select(condition, expensiveA, expensiveB);
// BOTH expensiveA and expensiveB are computed, then one is selected
```

**Why?** To prevent timing attacks. If only one branch ran, observers could infer the condition from execution time.

## Quick Start

```bash
npm run create-example basic output/basic
cd output/basic
npm install && npm run compile && npm run test
```

## Exercises

1. **Build a min function**: Create `computeMin()` using `FHE.lt`
2. **Clamp function**: Implement `clamp(value, min, max)` using nested `FHE.select`
3. **Equality check**: Create a function that returns encrypted `1` if `_a == _b`, else `0`

## Next Steps

You now understand the three pillars of basic FHEVM operations:
- **Arithmetic**: `FHE.add`, `FHE.sub`, `FHE.mul`
- **Comparison**: `FHE.eq`, `FHE.lt`, `FHE.ge`, etc.
- **Selection**: `FHE.select`

Continue to [Encrypt Single Value](../encrypt/encrypt-single-value.md) to learn about client-side encryption and input proofs in depth.
