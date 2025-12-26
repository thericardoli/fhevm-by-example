---
description: "Encrypted addition with separate input setters and a compute function."
---

# FHE Addition

This example demonstrates a more complex pattern: setting encrypted values separately, then computing on them.

## What You Will Learn

- Separating input from computation
- Who can compute vs. who can decrypt
- Why `FHE.add` returns a new handle

{% hint style="info" %}
**Prerequisite**: This doc assumes you've read [FHE Counter](fhe-counter.md) and understand handles, input proofs, and `FHE.allowThis`/`FHE.allow`.
{% endhint %}

## The Pattern: Separate Set and Compute

Unlike FHE Counter where everything happens in one function, this pattern:
1. User A sets value `_a`
2. User B sets value `_b`
3. Anyone calls `computeAPlusB()` to get the result

```solidity
contract FHEAdd is ZamaEthereumConfig {
    euint8 private _a;
    euint8 private _b;
    euint8 private _a_plus_b;

    function setA(externalEuint8 inputA, bytes calldata inputProof) external {
        _a = FHE.fromExternal(inputA, inputProof);
        FHE.allowThis(_a);  // Contract needs future access
    }

    function setB(externalEuint8 inputB, bytes calldata inputProof) external {
        _b = FHE.fromExternal(inputB, inputProof);
        FHE.allowThis(_b);
    }

    function computeAPlusB() external {
        // Contract has permission on _a and _b, so it can compute
        _a_plus_b = FHE.add(_a, _b);
        
        // Grant permissions for the result
        FHE.allowThis(_a_plus_b);
        FHE.allow(_a_plus_b, msg.sender);  // Caller can decrypt result
    }

    function result() public view returns (euint8) {
        return _a_plus_b;
    }
}
```

## Key Insight: Who Can Compute?

The **contract** computes, not the user. Look at `computeAPlusB()`:

```solidity
function computeAPlusB() external {
    _a_plus_b = FHE.add(_a, _b);  // Contract performs this
    // ...
}
```

The caller of `computeAPlusB()` doesn't need permission on `_a` or `_b`. Why? Because:
- The **contract** (`address(this)`) holds permission via `FHE.allowThis`
- The contract executes `FHE.add`, not the user

**Analogy**: You ask a bank (contract) to add two account balances. You don't need to see the balances — the bank does the math and tells you the result.

## Why Grant Permissions in `compute`?

Notice we only grant decrypt permission in `computeAPlusB()`:

```solidity
function setA(...) external {
    _a = FHE.fromExternal(inputA, inputProof);
    FHE.allowThis(_a);
    // No FHE.allow(_a, msg.sender) — user A doesn't need to decrypt _a
}

function computeAPlusB() external {
    _a_plus_b = FHE.add(_a, _b);
    FHE.allowThis(_a_plus_b);
    FHE.allow(_a_plus_b, msg.sender);  // Only the result needs decryption
}
```

This is intentional: the person who set `_a` might not be the same person who wants the result. The design separates concerns.

## Quick Start

```bash
npm run create-example basic output/basic
cd output/basic
npm install
npm run compile
npm run test
```

## Common Pitfall: Forgetting `allowThis` in Setters

```solidity
// ❌ Wrong
function setA(externalEuint8 inputA, bytes calldata inputProof) external {
    _a = FHE.fromExternal(inputA, inputProof);
    // Missing allowThis!
}

function computeAPlusB() external {
    _a_plus_b = FHE.add(_a, _b);  // FAILS: contract has no permission on _a
}
```

Even though the contract "owns" the state variable `_a`, it doesn't automatically have FHE permission on the handle stored there.

## Exercises

1. **Add subtraction**: Create `computeAMinusB()` and test it
2. **Multiple callers**: Have Alice set `_a`, Bob set `_b`, and Carol call `compute`. Verify Carol can decrypt
3. **Permission experiment**: Remove `FHE.allowThis` from `setA` and observe the failure

## Next Steps

- [FHE Select](fhe-select.md) — Encrypted conditionals
