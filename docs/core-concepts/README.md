# Core Concepts

This section explains the fundamental concepts of FHEVM. Understanding these concepts is essential for building secure and correct confidential smart contracts.

## Why This Matters

FHEVM is not just "Solidity with encryption." It introduces new paradigms that require understanding:

- **Data never leaves encrypted form** during computation
- **Permissions control access** to encrypted data
- **Proofs verify** the origin of encrypted inputs
- **Handles replace values** in state storage

## Concepts Overview

### [Encryption Model](encryption-model.md)

How FHEVM encryption works at a high level. Covers:
- Client-side encryption
- On-chain computation
- The role of the FHE backend

### [Ciphertext Handles](ciphertext-handles.md)

What `euint32`, `euint64`, `ebool` actually store. Covers:
- Handles as pointers
- Handle lifecycle
- Why handles change after operations

### [Input Proofs](input-proofs.md)

Why encrypted inputs require proof verification. Covers:
- Binding to contract and user
- The `FHE.fromExternal` function
- Attack vectors without proofs

### [Permission System (ACL)](permission-system.md)

How access control works for encrypted data. Covers:
- `FHE.allowThis` - contract permissions
- `FHE.allow` - user permissions
- `FHE.allowTransient` - temporary permissions
- Cross-contract patterns

### [Decryption Mechanisms](decryption.md)

How to reveal encrypted values when needed. Covers:
- User decryption (private reveal)
- Public decryption (on-chain reveal)
- Decryption callbacks

## Quick Reference

| Concept | Key Function | Purpose |
|---------|--------------|---------|
| Import encrypted input | `FHE.fromExternal(handle, proof)` | Verify and import user's encrypted value |
| Grant contract permission | `FHE.allowThis(handle)` | Allow contract to use handle in future txs |
| Grant user permission | `FHE.allow(handle, user)` | Allow user to decrypt the value |
| Temporary permission | `FHE.allowTransient(handle, addr)` | One-transaction permission |
| FHE operations | `FHE.add`, `FHE.sub`, `FHE.mul`, etc. | Compute on encrypted values |

## Mental Model

Think of FHEVM as a system where:

```
┌─────────────────────────────────────────────────────────────────┐
│                         Your Contract                          │
│                                                                 │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐        │
│   │   euint32   │    │   euint32   │    │   euint32   │        │
│   │  (handle A) │ →  │  (handle B) │ →  │  (handle C) │        │
│   └─────────────┘    └─────────────┘    └─────────────┘        │
│         ↑                  ↑                  ↑                 │
│      input              FHE.add            stored               │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                       FHE Backend                               │
│                                                                 │
│   handle A → encrypted value 1                                  │
│   handle B → encrypted value 2                                  │
│   handle C → encrypted value 3                                  │
│                                                                 │
│   (actual encryption/decryption happens here)                   │
└─────────────────────────────────────────────────────────────────┘
```

Your contract only sees **handles**. The actual encrypted data lives in the FHE backend.

---

**Start with:** [Encryption Model](encryption-model.md)
