# FHEVM Examples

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

Get up and running in 5 minutes:

```bash
# Clone the examples generator
git clone https://github.com/zama-ai/fhevm-examples.git
cd fhevm-examples

# Install generator dependencies
npm install

# Generate a standalone example repository
npm run create-example fhe-counter ./my-first-fhevm

# Navigate and run
cd my-first-fhevm
npm install
npm run compile
npm test
```

See [Prerequisites](getting-started/prerequisites.md) if you need to verify your environment first.

## Documentation Structure

### [Getting Started](getting-started/README.md)

Prerequisites and a recommended learning path through the docs.

### [Learn by Example](learn/README.md)

Master FHEVM concepts through practical examples:

| Topic                                                | Key Concept                      | Examples                |
| ---------------------------------------------------- | -------------------------------- | ----------------------- |
| **[FHE Basics](learn/basics/README.md)**             | Encryption model, FHE operations | Counter, Add, Select    |
| **[Ciphertext Handles](learn/handles/README.md)**    | What `euint32` really stores     | —                       |
| **[Input & Encryption](learn/encryption/README.md)** | Input proofs, encrypted inputs   | Single, Multiple values |
| **[Permission System](learn/permissions/README.md)** | ACL and access control           | Capability Vault        |
| **[Decryption](learn/decryption/README.md)**         | User vs Public decryption        | User/Public Decrypt     |

### [Anti-Patterns](anti-patterns/README.md)

Common mistakes and how to avoid them.

### [OpenZeppelin Confidential Contracts](confidential-contracts/README.md)

Confidential tokens and DeFi primitives:

- ERC7984 (Confidential Token Standard)
- Token wrapping and swaps
- Vesting schedules

### [Advanced Applications](advanced/README.md)

Real-world use cases: Blind Auction, Dutch Auction, Confidential Voting.

### [Deployment](deployment/README.md)

Deploy to localhost and Sepolia testnet.

### [Reference](reference/README.md)

API reference and troubleshooting guides.

## Key Concepts at a Glance

{% tabs %} {% tab title="Encrypted Types" %}

```solidity
// Instead of plain integers...
uint32 balance;

// Use encrypted types
euint32 encryptedBalance;
```

`euint32` stores a **handle** (32 bytes) pointing to the encrypted value in the FHE backend. {% endtab %}

{% tab title="Input Proofs" %}

```solidity
function deposit(externalEuint32 amount, bytes calldata proof) external {
  // Verify the encrypted input comes from the correct sender
  euint32 value = FHE.fromExternal(amount, proof);
  // ...
}
```

Input proofs bind encrypted values to a specific `(contract, sender)` pair. {% endtab %}

{% tab title="Permissions" %}

```solidity
// After any FHE operation, grant permissions
_balance = FHE.add(_balance, amount);

FHE.allowThis(_balance);           // Contract can use it later
FHE.allow(_balance, msg.sender);   // User can decrypt it
```

Every FHE operation creates a NEW handle that needs fresh permissions. {% endtab %} {% endtabs %}

## Resources

- [Zama FHEVM Documentation](https://docs.zama.ai/protocol)
- [FHEVM Hardhat Template](https://github.com/zama-ai/fhevm-hardhat-template)
- [OpenZeppelin Confidential Contracts](https://github.com/OpenZeppelin/openzeppelin-confidential-contracts)
- [Zama Discord](https://discord.gg/zama)

---

**Ready to start?** Head to [Getting Started](getting-started/README.md) to set up your development environment.
