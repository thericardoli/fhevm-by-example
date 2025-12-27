# Learn by Example

This section teaches FHEVM concepts through practical, runnable examples. Each concept is paired with working code that
you can deploy and experiment with.

## Learning Path

We recommend following this order:

```
FHE Basics → Ciphertext Handles → Input & Encryption → Permissions → Decryption
```

## Sections

### [FHE Basics](basics/README.md)

Start here! Learn the fundamental building blocks of FHEVM:

- How encrypted types work (`euint32`, `ebool`, etc.)
- Basic FHE operations (add, compare, select)
- The encryption model and why it matters

**Examples**: FHE Counter, FHE Add, FHE Select

### [Ciphertext Handles](handles/README.md)

Understand what `euint32` actually stores:

- Handles vs actual encrypted values
- How the FHE backend manages ciphertexts
- Handle lifecycle and garbage collection

### [Input & Encryption](encryption/README.md)

Learn how to accept encrypted inputs from users:

- Why input proofs are required
- How proofs bind to `(contract, sender)` pairs
- Single and multiple value encryption patterns

**Examples**: Encrypt Single Value, Encrypt Multiple Values

### [Permission System (ACL)](permissions/README.md)

Master the access control layer:

- `FHE.allowThis()` vs `FHE.allow()` vs `FHE.allowTransient()`
- Why every FHE operation needs fresh permissions
- Cross-contract permission patterns

**Examples**: Capability Vault

### [Decryption](decryption/README.md)

Learn how to reveal encrypted values:

- User decryption (private, off-chain)
- Public decryption (on-chain reveal)
- When to use which mechanism

**Examples**: User Decrypt (Single/Multiple), Public Decrypt (Single/Multiple)

## Quick Reference

| Concept            | Key Question                           | Example                                               |
| ------------------ | -------------------------------------- | ----------------------------------------------------- |
| Encryption Model   | How does FHE work on-chain?            | [FHE Counter](basics/fhe-counter.md)                  |
| Ciphertext Handles | What does `euint32` store?             | [Handles](handles/README.md)                          |
| Input Proofs       | Why can't I just pass encrypted bytes? | [Encrypt Single](encryption/encrypt-single-value.md)  |
| Permissions        | Why did my transaction revert?         | [Capability Vault](permissions/capability-vault.md)   |
| User Decryption    | How do I read my balance?              | [User Decrypt](decryption/user-decrypt-single.md)     |
| Public Decryption  | How do I reveal auction results?       | [Public Decrypt](decryption/public-decrypt-single.md) |

## Next Steps

After completing this section:

- Review [Anti-Patterns](../anti-patterns/README.md) to avoid common mistakes
- Explore [OpenZeppelin Confidential Contracts](../confidential-contracts/README.md) for token standards
- Build real applications with [Advanced Examples](../advanced/README.md)
