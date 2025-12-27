# Getting Started

This section will guide you through setting up your development environment and building your first FHEVM smart
contract.

## What You'll Learn

By the end of this section, you will:

1. Have a working FHEVM development environment
2. Understand the basic project structure
3. Deploy and interact with your first encrypted smart contract

## Sections

### [Prerequisites](prerequisites.md)

System requirements and tools you need before starting.

### [Installation](installation.md)

Step-by-step setup instructions for your development environment.

### [Your First Contract](your-first-contract.md)

Build, test, and deploy an encrypted counter contract.

## Quick Overview

{% hint style="info" %}
**Already familiar with Hardhat?**

If you've worked with Hardhat before, FHEVM development will feel familiar. The main differences are:

- Use `@fhevm/solidity` for encrypted types and operations
- Use `@fhevm/hardhat-plugin` for testing with encrypted values
- Handle input proofs when accepting encrypted inputs
- Manage permissions with `FHE.allow` / `FHE.allowThis`
{% endhint %}

## Recommended Learning Path

```
Prerequisites → Installation → Your First Contract
      ↓
Core Concepts (understand the "why")
      ↓
Examples (see patterns in action)
      ↓
Build your own confidential dApp!
```

---

**Next:** [Prerequisites](prerequisites.md)
