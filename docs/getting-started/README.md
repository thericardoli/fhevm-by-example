# Getting Started

Welcome to the FHEVM Examples documentation. This guide will help you learn how to build privacy-preserving smart
contracts using Fully Homomorphic Encryption (FHE) on Ethereum.

## What is FHEVM?

FHEVM (Fully Homomorphic Encryption Virtual Machine) is a protocol by [Zama](https://zama.ai) that enables
**confidential smart contracts** on Ethereum. With FHEVM, you can:

- Store encrypted data on-chain that remains private
- Perform computations on encrypted data without decrypting it
- Control who can decrypt results through a permission system

{% hint style="info" %}
**New to FHE?** Fully Homomorphic Encryption allows computations on encrypted data. The result,
when decrypted, matches the result of performing the same operations on the plaintext. This enables privacy-preserving
computation where even the compute node never sees the actual data.
{% endhint %}

## Quick Start

Get up and running in 3 minutes:

```bash
# If you already have this repo checked out locally, you can skip cloning.
git clone --recurse-submodules https://github.com/thericardoli/fhevm-by-example.git
cd fhevm-by-example

# If you cloned without submodules earlier, run:
# git submodule update --init --recursive

# Install generator dependencies
npm install

# Generate a standalone example repository
npm run create-example fhe-counter ./my-first-fhevm

# Navigate and run
cd my-first-fhevm
npm install
npm run compile
npm run test
```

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
OpenZeppelin Confidential Contracts / Advanced Applications
  ↓
Reference & Troubleshooting (when you get stuck)
```

---

**Next:** [Prerequisites](prerequisites.md)
