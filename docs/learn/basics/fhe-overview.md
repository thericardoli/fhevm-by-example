# Encryption Model

This page explains how encryption works in FHEVM at a high level.

## The Big Picture

In traditional smart contracts, all data is public on-chain. With FHEVM:

1. **Users encrypt data** on their device before sending transactions
2. **Contracts compute** on encrypted data without decrypting
3. **Only authorized parties** can decrypt results

```
┌──────────────────────────────────────────────────────────────────┐
│                        FHEVM Data Flow                           │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────┐      ┌──────────────┐      ┌─────────────────┐      │
│  │  User   │ ──── │  Encrypted   │ ──── │   Contract      │      │
│  │ Device  │      │    Input     │      │   (on-chain)    │      │
│  └─────────┘      └──────────────┘      └─────────────────┘      │
│       │                                         │                │
│       │ encrypt                                 │ FHE ops        │
│       ▼                                         ▼                │
│  ┌─────────┐                            ┌─────────────────┐      │
│  │ FHEVM   │                            │   FHE Backend   │      │
│  │   SDK   │                            │   (compute)     │      │
│  └─────────┘                            └─────────────────┘      │
│                                                 │                │
│                                                 │ decrypt        │
│                                                 ▼                │
│                                         ┌─────────────────┐      │
│                                         │  Authorized     │      │
│                                         │    User         │      │
│                                         └─────────────────┘      │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

## What is Fully Homomorphic Encryption?

**Homomorphic encryption** allows computation on encrypted data. The result, when decrypted, matches what you'd get from computing on the plaintext.

```
Encrypt(5) + Encrypt(3) = Encrypt(8)
                            ↓
                         Decrypt
                            ↓
                            8
```

**Fully** homomorphic means you can perform **any** computation, not just specific operations.

{% hint style="info" %}
**Why FHE matters for blockchain:**

- Smart contract data is normally public
- FHE lets you keep data encrypted while still computing on it
- Even validators and node operators can't see the data
{% endhint %}

## Client-Side Encryption

Users encrypt values on their device using the FHEVM SDK:

```typescript
import { fhevm } from "hardhat";

// Create encrypted input bound to contract and user
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, userAddress)
  .add32(secretValue)  // Add a uint32
  .encrypt();

// Send to contract
await contract.myFunction(encrypted.handles[0], encrypted.inputProof);
```

### Why Client-Side?

1. **Privacy**: The plaintext never leaves the user's device
2. **Proof generation**: The SDK creates a proof that the encryption is valid
3. **Binding**: The proof binds the value to a specific contract and user

## On-Chain Computation

Once encrypted values are on-chain, contracts compute using FHE operations:

```solidity
function transfer(address to, externalEuint32 amount, bytes calldata proof) external {
    // Import the encrypted amount
    euint32 encAmount = FHE.fromExternal(amount, proof);
    
    // Compute new balances (all encrypted)
    _balances[msg.sender] = FHE.sub(_balances[msg.sender], encAmount);
    _balances[to] = FHE.add(_balances[to], encAmount);
    
    // Grant permissions
    FHE.allowThis(_balances[msg.sender]);
    FHE.allowThis(_balances[to]);
    FHE.allow(_balances[msg.sender], msg.sender);
    FHE.allow(_balances[to], to);
}
```

{% hint style="warning" %}
**Key insight:**

The contract never sees the actual amounts. It only manipulates encrypted handles. The FHE backend performs the actual encrypted arithmetic.
{% endhint %}

## The FHE Backend

The FHE backend is responsible for:

1. **Storing** encrypted values (indexed by handle)
2. **Computing** FHE operations requested by contracts
3. **Managing** decryption requests

Your contract communicates with the backend through precompiled contracts that are part of the FHEVM protocol.

## Encryption vs. Handles

It's important to understand that `euint32` doesn't contain the encrypted value itself:

| What you might think | What actually happens |
|---------------------|----------------------|
| `euint32` stores encrypted bits | `euint32` stores a 32-byte handle |
| Encrypted data is in contract storage | Encrypted data is in FHE backend |
| Operations happen on-chain | Operations are relayed to FHE backend |

This design enables efficient computation while keeping encrypted data secure.

## Security Considerations

### What is protected:

- **Value privacy**: The actual numbers remain encrypted
- **Computation privacy**: Intermediate values stay encrypted

### What is NOT protected:

- **Access patterns**: Which functions are called is visible
- **Transaction metadata**: Who transacts with whom is public
- **Code**: The contract logic itself is public

{% hint style="danger" %}
**Timing attacks:**

If your code has branches based on encrypted values, an attacker might infer information from gas usage or execution time. Use `FHE.select` instead of `if/else` when possible.
{% endhint %}

## Comparison with Other Privacy Solutions

| Solution | Privacy Model | Computation |
|----------|--------------|-------------|
| **FHEVM** | Encrypted on-chain | Full computation on encrypted data |
| **ZK Rollups** | Validity proofs | Computation off-chain, proofs on-chain |
| **TEEs** | Hardware enclaves | Trust hardware manufacturer |
| **MPC** | Multi-party | Requires multiple parties online |

FHEVM's unique advantage is that encrypted data lives on-chain and computation happens without any trusted party seeing the plaintext.

---

**Next:** [Ciphertext Handles](ciphertext-handles.md)
