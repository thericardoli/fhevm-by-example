# Getting Started

This section is a quick orientation for this documentation set: what it covers, where to start, and how to progress
through the topics.

## What You'll Learn

By the end of this section, you will:

1. Know the minimum prerequisites to follow and run the examples
2. Understand how the docs are organized (concepts, examples, deployment, reference)
3. Have a clear learning path through the rest of the docs

## Sections

### [Prerequisites](prerequisites.md)

System requirements and tools you need before starting.

### Next: Learn by Example

Once your environment is ready, jump straight into the concept pages and example-driven explanations under
[Learn by Example](../learn/README.md).

## How These Docs Are Organized

{% hint style="info" %}
**Already familiar with Hardhat?** FHEVM development will feel familiar. The “new” parts mostly come from:

- Encrypted types and operations (`@fhevm/solidity`, `FHE.*`)
- Encrypted inputs + proof verification (`FHE.fromExternal` and input proofs)
- Permission management for ciphertext handles (`FHE.allowThis`, `FHE.allow`)
{% endhint %}

## Recommended Learning Path

```
Prerequisites
  ↓
Learn by Example (start here)
  - FHE Basics (overview → counter → add/select)
  - Input & Encryption (input proofs, encrypt single/multiple)
  - Permission System (ACL patterns)
  - Decryption (user vs public)
  ↓
Anti-Patterns (common mistakes to avoid)
  ↓
Deployment (localhost → Sepolia)
  ↓
OpenZeppelin Confidential Contracts / Advanced Applications
  ↓
Reference & Troubleshooting (when you get stuck)
```

---

**Next:** [Prerequisites](prerequisites.md)
