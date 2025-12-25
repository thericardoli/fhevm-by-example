# FHEVM Examples

Practical examples for building privacy-preserving smart contracts with Fully Homomorphic Encryption.

## What you'll learn

This documentation teaches you how to build confidential smart contracts using FHEVM (Fully Homomorphic Encryption
Virtual Machine). Unlike traditional blockchains where all data is public, FHEVM enables:

- **Encrypted state** - Store values that remain confidential on-chain
- **Encrypted computation** - Perform arithmetic and logic on ciphertexts
- **Selective disclosure** - Reveal data only to authorized parties

{% hint style="info" %}
**New to FHE?** Start with the [FHE Counter](fhe-counter.md) example to understand the basics before diving into
advanced topics.
{% endhint %}

## Learning path

### Beginner: Core concepts

| Example                        | What you'll learn                                  |
| ------------------------------ | -------------------------------------------------- |
| [FHE Counter](fhe-counter.md)  | Encrypted state, basic FHE operations              |
| [FHE Add](fheadd.md)           | Homomorphic arithmetic (`FHE.add`)                 |
| [FHE Select](fheifthenelse.md) | Conditional logic without branching (`FHE.select`) |

### Intermediate: Data flow

| Example                                                             | What you'll learn                    |
| ------------------------------------------------------------------- | ------------------------------------ |
| [Encrypt Single Value](fhe-encrypt-single-value.md)                 | Client-side encryption, input proofs |
| [Encrypt Multiple Values](fhe-encrypt-multiple-values.md)           | Batching encrypted inputs            |
| [User Decrypt Single Value](fhe-user-decrypt-single-value.md)       | Private decryption for users         |
| [User Decrypt Multiple Values](fhe-user-decrypt-multiple-values.md) | Batch decryption                     |

### Advanced: Security patterns

| Example                                  | What you'll learn                                                 |
| ---------------------------------------- | ----------------------------------------------------------------- |
| [Access Control](access-control.md)      | Permission management with `allow`, `allowThis`, `allowTransient` |
| [Input Proofs](input-proof/README.md)    | Why `FHE.fromExternal` requires cryptographic proofs              |
| [Anti-patterns](anti-patterns/README.md) | Common mistakes and how to avoid them                             |

### Advanced: Applications

| Example                          | What you'll learn                                               |
| -------------------------------- | --------------------------------------------------------------- |
| [Blind Auction](blind-auction.md) | Sealed encrypted bids, public winner reveal, encrypted settlement |

## Quick start

Generate and run any example in under 5 minutes:

```bash
# 1. Clone this repository
git clone https://github.com/your-repo/fhevm-examples
cd fhevm-examples

# 2. Install dependencies
npm install

# 3. Generate a standalone example
npm run create-example basic output/basic

# 4. Build and test
cd output/basic
npm install
npm run compile
npm run test
```

## Prerequisites

- **Node.js** >= 20
- **Basic Solidity** - Understanding of smart contract fundamentals
- **Hardhat** - Familiarity with the Hardhat development environment

## Key concepts

Before diving in, understand these FHEVM fundamentals:

| Concept         | Description                                                       |
| --------------- | ----------------------------------------------------------------- |
| **Handle**      | On-chain reference to encrypted data (`euint32`, `ebool`, etc.)   |
| **Ciphertext**  | The actual encrypted value, stored off-chain                      |
| **Input proof** | Cryptographic proof binding encrypted input to (contract, sender) |
| **ACL**         | Access Control List determining who can use a handle              |

## Resources

- [Zama Protocol Documentation](https://docs.zama.ai/fhevm)
- [FHEVM Hardhat Template](https://github.com/zama-ai/fhevm-hardhat-template)
- [Zama Developer Program](https://www.zama.ai/programs/developer-program)
- [Zama Discord](https://discord.com/invite/zama)
