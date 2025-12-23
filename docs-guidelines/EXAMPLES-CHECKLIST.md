# Examples Documentation Checklist

This document tracks the documentation status for each example and defines specific requirements.

## Status Legend

| Symbol | Meaning                     |
| ------ | --------------------------- |
| ✅     | Complete                    |
| 🟡     | Partial (needs improvement) |
| ❌     | Missing                     |
| N/A    | Not applicable              |

## Quick Status Overview

| Example                          | Status      | Priority | Notes                         |
| -------------------------------- | ----------- | -------- | ----------------------------- |
| `fhe-counter`                    | ✅ Complete | Done     | Full rewrite completed        |
| `fheadd`                         | ✅ Complete | Done     | Full rewrite completed        |
| `fheifthenelse`                  | ✅ Complete | Done     | Full rewrite completed        |
| `encrypt-single-value`           | ✅ Complete | Done     | Full rewrite completed        |
| `encrypt-multiple-values`        | ✅ Complete | Done     | Full rewrite completed        |
| `user-decrypt-single-value`      | ✅ Complete | Done     | Full rewrite completed        |
| `user-decrypt-multiple-values`   | ✅ Complete | Done     | Full rewrite completed        |
| `public-decrypt-single-value`    | ✅ Complete | Done     | Full rewrite completed        |
| `public-decrypt-multiple-values` | ✅ Complete | Done     | Full rewrite completed        |
| `access-control`                 | ✅ Complete | Low      | Good example to follow        |
| `input-proofs`                   | ✅ Complete | Low      | Best example, use as template |
| `anti-patterns`                  | ✅ Complete | Done     | Full rewrite completed        |

---

## Detailed Per-Example Requirements

### 1. FHE Counter (`basic/fhe-counter`)

**Current State:** Code-only with GitBook tabs. No explanation.

**File:** `docs/fhe-counter.md`

**Required Sections:**

| Section              | Status | Notes                                                                        |
| -------------------- | ------ | ---------------------------------------------------------------------------- |
| Title + one-liner    | ❌     | Add: "FHE Counter: Building a confidential counter with encrypted state"     |
| Overview             | ❌     | Explain: What is a confidential counter? Why encrypt the count?              |
| Learning goals       | ❌     | Add 3-4 goals about FHE basics                                               |
| Prerequisites        | ❌     | Basic Solidity, Hardhat                                                      |
| Where code lives     | ❌     | Add file table                                                               |
| Quickstart           | ❌     | Add generate + compile + test commands                                       |
| Contract walkthrough | ❌     | Explain each function, especially `FHE.fromExternal`, `FHE.add`, `allowThis` |
| Tests walkthrough    | ❌     | Explain the 3 test cases                                                     |
| Tasks reference      | ❌     | Add if tasks exist                                                           |
| Key takeaways        | ❌     | Summarize FHE basics                                                         |
| Troubleshooting      | ❌     | Common FHE counter issues                                                    |

**Specific Content Requirements:**

- Compare with regular Counter (show both side-by-side like official docs)
- Explain `euint32` vs `uint32`
- Explain `externalEuint32` vs `euint32` (input vs internal)
- Explain why `bytes32(0)` means uninitialized
- Explain the encryption flow in tests

---

### 2. FHE Add (`basic/fheadd`)

**Current State:** Code-only. Good code comments but no doc structure.

**File:** `docs/fheadd.md`

**Required Sections:**

| Section              | Status | Notes                                                |
| -------------------- | ------ | ---------------------------------------------------- |
| Title + one-liner    | ❌     | "FHE Add: Performing arithmetic on encrypted values" |
| Overview             | ❌     | Explain homomorphic addition                         |
| Learning goals       | ❌     | FHE.add, permission model                            |
| Prerequisites        | ❌     | Should understand fhe-counter first                  |
| Where code lives     | ❌     | Add file table                                       |
| Quickstart           | ❌     | Add commands                                         |
| Contract walkthrough | ❌     | Explain setA, setB, computeAPlusB                    |
| Tests walkthrough    | ❌     | Explain the test                                     |
| Key takeaways        | ❌     | Permission model when different users set values     |
| Troubleshooting      | ❌     | Add common issues                                    |

**Specific Content Requirements:**

- Explain why Bob can compute even though Alice set the values
- Explain ephemeral vs persistent permissions (from code comments)
- Explain `euint8` for smaller values

---

### 3. FHE If-Then-Else (`basic/fheifthenelse`)

**Current State:** Code-only.

**File:** `docs/fheifthenelse.md`

**Required Sections:**

| Section              | Status | Notes                                                    |
| -------------------- | ------ | -------------------------------------------------------- |
| Title + one-liner    | ❌     | "FHE Select: Conditional operations on encrypted values" |
| Overview             | ❌     | Explain why branching is different in FHE                |
| Learning goals       | ❌     | FHE.ge, FHE.select, no branching on encrypted            |
| Prerequisites        | ❌     | Should understand fheadd first                           |
| Where code lives     | ❌     | Add file table                                           |
| Quickstart           | ❌     | Add commands                                             |
| Contract walkthrough | ❌     | Explain computeMax step by step                          |
| Tests walkthrough    | ❌     | Explain the test                                         |
| Key takeaways        | ❌     | Can't use if/else on encrypted, use FHE.select           |
| Troubleshooting      | ❌     | Add common issues                                        |

**Specific Content Requirements:**

- **Critical:** Explain why you can't use regular `if (a > b)` on encrypted values
- Explain `ebool` type
- Explain `FHE.ge()` returns `ebool`, not `bool`
- Explain `FHE.select(condition, ifTrue, ifFalse)` pattern

---

### 4. Encrypt Single Value (`encrypt/encrypt-single-value`)

**Current State:** Has code comments explaining the encryption process, but no doc structure.

**File:** `docs/fhe-encrypt-single-value.md`

**Required Sections:**

| Section              | Status | Notes                                                    |
| -------------------- | ------ | -------------------------------------------------------- |
| Title + one-liner    | ❌     | "Encrypt Single Value: Client-side encryption for FHEVM" |
| Overview             | ❌     | Explain client-side encryption concept                   |
| Learning goals       | ❌     | createEncryptedInput, handles, inputProof                |
| Prerequisites        | ❌     | Basic FHEVM understanding                                |
| Where code lives     | ❌     | Add file table                                           |
| Quickstart           | ❌     | Add commands                                             |
| Contract walkthrough | 🟡     | Code has comments, extract into prose                    |
| Tests walkthrough    | 🟡     | Good success/failure demo, needs explanation             |
| Key takeaways        | ❌     | Binding, proof verification                              |
| Troubleshooting      | ❌     | Wrong signer error                                       |

**Specific Content Requirements:**

- Explain encryption binding: `(contractAddress, userAddress)`
- Explain why wrong signer causes failure
- Step-by-step encryption flow diagram (text-based)

---

### 5. Encrypt Multiple Values (`encrypt/encrypt-multiple-values`)

**Current State:** Code-only.

**File:** `docs/fhe-encrypt-multiple-values.md`

**Required Sections:**

| Section              | Status | Notes                                                |
| -------------------- | ------ | ---------------------------------------------------- |
| Title + one-liner    | ❌     | "Encrypt Multiple Values: Batching encrypted inputs" |
| Overview             | ❌     | Why batch encryption matters                         |
| Learning goals       | ❌     | Multiple add calls, single proof                     |
| Prerequisites        | ❌     | Should understand single value first                 |
| Where code lives     | ❌     | Add file table                                       |
| Quickstart           | ❌     | Add commands                                         |
| Contract walkthrough | ❌     | Explain multi-param function                         |
| Tests walkthrough    | ❌     | Explain tests                                        |
| Key takeaways        | ❌     | One proof for multiple handles                       |
| Troubleshooting      | ❌     | Handle ordering issues                               |

**Specific Content Requirements:**

- Explain `handles[0]`, `handles[1]` ordering matches `.add32()` order
- Explain why one proof covers all handles
- Best practice: encrypt together if same transaction

---

### 6. User Decrypt Single Value (`decrypt/user-decrypt-single-value`)

**Current State:** Good code with error demo, but no doc structure.

**File:** `docs/fhe-user-decrypt-single-value.md`

**Required Sections:**

| Section              | Status | Notes                                                          |
| -------------------- | ------ | -------------------------------------------------------------- |
| Title + one-liner    | ❌     | "User Decrypt: Revealing encrypted values to authorized users" |
| Overview             | ❌     | Explain user decryption concept                                |
| Learning goals       | ❌     | userDecryptEuint, permission requirements                      |
| Prerequisites        | ❌     | Encryption examples                                            |
| Where code lives     | ❌     | Add file table                                                 |
| Quickstart           | ❌     | Add commands                                                   |
| Contract walkthrough | 🟡     | Good comments, extract into prose                              |
| Tests walkthrough    | 🟡     | Has success/failure, needs explanation                         |
| Key takeaways        | ❌     | Both allowThis AND allow required                              |
| Troubleshooting      | 🟡     | Error is shown but needs more context                          |

**Specific Content Requirements:**

- **Critical:** Explain WHY both `allowThis` AND `allow(user)` are required
- Show the error message when `allowThis` is missing
- Explain the difference between user decrypt and public decrypt

---

### 7. User Decrypt Multiple Values (`decrypt/user-decrypt-multiple-values`)

**Current State:** Code-only.

**File:** `docs/fhe-user-decrypt-multiple-values.md`

**Required Sections:** Same as single value, plus:

**Specific Content Requirements:**

- Multiple handles, each needs permission
- Order of decryption doesn't matter (unlike encryption)

---

### 8. Public Decrypt Single Value (`decrypt/public-decrypt-single-value`)

**Current State:** ❌ Doc file is empty/missing link in SUMMARY.md

**File:** `docs/fhe-public-decrypt-single-value.md` (needs creation)

**Required Sections:** Full template

**Specific Content Requirements:**

- Explain public decrypt vs user decrypt
- Callback/async pattern if applicable
- Security implications: value becomes public on-chain
- When to use public decrypt

---

### 9. Public Decrypt Multiple Values (`decrypt/public-decrypt-multiple-values`)

**Current State:** ❌ Doc file is empty/missing

**File:** `docs/fhe-public-decrypt-multiple-values.md` (needs creation)

**Required Sections:** Full template

---

### 10. Access Control (`access-control`)

**Current State:** ✅ Complete - use as reference

**File:** `docs/access-control.md`

**What makes it good:**

- Clear title and overview
- Explains the capability pattern
- Has Quickstart section
- Contract walkthrough with "why both allowThis and allow?"
- Tests walkthrough with success/failure cases
- Hardhat tasks documented
- Troubleshooting section

**Minor improvements:**

- Could add a sequence diagram for Vault → Operator flow
- Could add more troubleshooting entries

---

### 11. Input Proofs (`input-proofs`)

**Current State:** ✅ Complete - BEST example, use as template

**File:** `docs/input-proof/README.md` + sub-pages

**What makes it good:**

- Multi-page structure for complex topic
- Clear learning progression
- Explains "what" and "why"
- Has conceptual explanation (01-what-is-input-proof.md)
- Has contract walkthrough
- Has tests walkthrough
- Has tasks walkthrough
- Has troubleshooting

**This is the gold standard for documentation.**

---

### 12. Anti-Patterns (`anti-patterns`)

**Current State:** ✅ Complete - full English rewrite

**File:** `docs/anti-patterns/README.md` + sub-pages

**Completed Pages:**

| Page                                  | Status      |
| ------------------------------------- | ----------- |
| `README.md`                           | ✅ Complete |
| `01-ciphertext-handles-in-views.md`   | ✅ Complete |
| `02-acl-mistakes.md`                  | ✅ Complete |
| `03-cross-user-proof-binding.md`      | ✅ Complete |
| `04-public-state-and-surface-area.md` | ✅ Complete |
| `05-public-decrypt-pitfalls.md`       | ✅ Complete |
| `06-how-to-run-tests-and-tasks.md`    | ✅ Complete |
| `07-checklist.md`                     | ✅ Complete |

**What was done:**

- Full translation from Chinese to English
- Restructured with clear explanations
- Added code snippets from source files
- Added test code that proves each anti-pattern
- Added CLI task documentation
- Added security checklist

---

## Priority Order for Documentation Work

All documentation is now complete!

---

## Completion Tracking

Use this section to track progress:

```
[x] fhe-counter - Complete
[x] fheadd - Complete
[x] fheifthenelse - Complete
[x] encrypt-single-value - Complete
[x] encrypt-multiple-values - Complete
[x] user-decrypt-single-value - Complete
[x] user-decrypt-multiple-values - Complete
[x] public-decrypt-single-value - Complete
[x] public-decrypt-multiple-values - Complete
[x] anti-patterns - Complete (full English rewrite)
[x] access-control - Complete
[x] input-proofs - Complete
```
