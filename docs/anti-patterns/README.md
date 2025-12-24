# FHEVM Anti-Patterns: Common Mistakes and How to Avoid Them

## Overview

This chapter is a **"deliberately broken" teaching example**: through **reproducible mistakes + corresponding tests**,
you'll quickly understand which intuitions are wrong in FHEVM, why they're wrong, and what the correct approach is.

Learning from mistakes is often more effective than learning from success. Each anti-pattern in this guide:

1. Shows code that **looks correct** but has subtle flaws
2. Provides **tests that prove** the code is broken
3. Explains **why** it fails and **how** to fix it

The code comes from the `anti-patterns` example (`BadPractices.sol` contract + `BadPractices.ts` tests + Hardhat tasks).

{% hint style="info" %}
**What you'll learn:**

- What `view` functions actually return: **ciphertext handles (references)**, not plaintext
- Why ACL mistakes cause "transaction succeeds but decryption fails"
- Why you can't reuse encrypted inputs across different users
- Why marking encrypted state as `public` increases your attack surface
- Two critical pitfalls with public decryption: proof verification and information leakage
{% endhint %}

## Prerequisites

- Completed the basic FHEVM examples (encrypt, decrypt)
- Understanding of FHE permissions (`allowThis`, `allow`)
- Familiarity with Hardhat testing

## Where the Code Lives

| File                         | Description                             |
| ---------------------------- | --------------------------------------- |
| `contracts/BadPractices.sol` | Contract with intentional anti-patterns |
| `test/BadPractices.ts`       | Tests proving each anti-pattern fails   |
| `tasks/AntiPatterns.ts`      | Hardhat tasks for interactive demos     |

## Quickstart

### 1. Generate a Standalone Repository

From the generator repo root:

```bash
npm run create-example anti-patterns output/anti-patterns
```

### 2. Install, Compile, and Test

```bash
cd output/anti-patterns
npm install
npm run compile
npm run test
```

Expected output:

```text
  BadPractices (anti-patterns)
    ✓ badView: view returns a ciphertext handle (only authorized user can decrypt)
    ✓ bad_missingAllowThisOnOutput: tx succeeds but userDecrypt must fail
    ✓ bad_missingAllowUserOnOutput: tx succeeds but userDecrypt must fail
    ✓ crossUserDecrypt: using Alice's (handle, proof) from Bob should revert
    ✓ public encrypted state: everyone can read the handle; only allowed user can decrypt
    ✓ unverified public decrypt: forged clear value should succeed (bad) but revert when verified (good)
    ✓ loop depending on revealed value: the plaintext drives the loop (leak)
```

---

## Table of Contents

| Chapter                                                             | Anti-Pattern                      | Key Lesson                                 |
| ------------------------------------------------------------------- | --------------------------------- | ------------------------------------------ |
| [1. Ciphertext Handles in Views](01-ciphertext-handles-in-views.md) | Expecting plaintext from `view`   | Views return handles, not plaintext        |
| [2. ACL Permission Mistakes](02-acl-mistakes.md)                    | Forgetting `allowThis` or `allow` | Both permissions required for user decrypt |
| [3. Cross-User Proof Binding](03-cross-user-proof-binding.md)       | Reusing another user's proof      | Proofs are bound to `msg.sender`           |
| [4. Public Encrypted State](04-public-state-and-surface-area.md)    | `public` encrypted variables      | Expands attack surface unnecessarily       |
| [5. Public Decrypt Pitfalls](05-public-decrypt-pitfalls.md)         | Skipping proof verification       | Allows forged results; leaks via branching |
| [6. Running Tests & Tasks](06-how-to-run-tests-and-tasks.md)        | CLI guide                         | How to reproduce each anti-pattern         |
| [7. Security Checklist](07-checklist.md)                            | Self-review checklist             | Minimum checks before deploying            |

---

## Key Takeaways

1. **Views don't decrypt**—they return ciphertext handles; decryption requires explicit permission and off-chain
   coordination

2. **ACL is your security boundary**—forgetting either `allowThis()` or `allow(user)` silently breaks user decryption

3. **Proofs are user-bound**—you cannot replay someone else's encrypted input; the proof binds to `msg.sender`

4. **Minimize exposure**—use `private` for encrypted state; only expose handles through controlled interfaces

5. **Always verify public decrypt proofs**—never trust `abiEncodedClearValues` without calling `FHE.checkSignatures()`

6. **Avoid plaintext-dependent control flow**—branching or looping based on decrypted values leaks information
