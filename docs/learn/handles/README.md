# Ciphertext Handles

This page explains what encrypted types like `euint32` actually store and how handles work.

## What is a Handle?

In FHEVM, encrypted types don't store the encrypted data directly. Instead, they store a **handle** - a 32-byte identifier that points to the encrypted value in the FHE backend.

```solidity
euint32 private _balance;  // Stores a handle, not encrypted bytes
```

Think of it like a pointer or reference:

```
┌─────────────────────────────────────────────────────────────────┐
│                       Contract Storage                          │
│                                                                 │
│   _balance = 0xabc123...def456  (32-byte handle)                │
│                    │                                            │
│                    │ points to                                  │
│                    ▼                                            │
└─────────────────────────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                       FHE Backend                               │
│                                                                 │
│   0xabc123...def456 → [encrypted value: ???]                    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Encrypted Types

FHEVM provides encrypted equivalents for common Solidity types:

| Encrypted Type | Plaintext Equivalent | Description |
|----------------|---------------------|-------------|
| `ebool` | `bool` | Encrypted boolean |
| `euint4` | - | Encrypted 4-bit unsigned integer |
| `euint8` | `uint8` | Encrypted 8-bit unsigned integer |
| `euint16` | `uint16` | Encrypted 16-bit unsigned integer |
| `euint32` | `uint32` | Encrypted 32-bit unsigned integer |
| `euint64` | `uint64` | Encrypted 64-bit unsigned integer |
| `euint128` | `uint128` | Encrypted 128-bit unsigned integer |
| `euint256` | `uint256` | Encrypted 256-bit unsigned integer |
| `eaddress` | `address` | Encrypted address |
| `ebytes64` | `bytes8` | Encrypted 64-byte value |
| `ebytes128` | `bytes16` | Encrypted 128-byte value |
| `ebytes256` | `bytes32` | Encrypted 256-byte value |

### External Input Types

For function parameters accepting encrypted inputs:

| External Type | Internal Type | Usage |
|--------------|---------------|-------|
| `externalEuint32` | `euint32` | Function parameter for encrypted input |
| `externalEbool` | `ebool` | Function parameter for encrypted bool |
| ... | ... | Similar pattern for other types |

## Handle Lifecycle

### 1. Creation

Handles are created when:

- A user sends an encrypted input via `FHE.fromExternal`
- An FHE operation produces a result
- A value is encrypted on-chain via `FHE.asEuint32(plainValue)`

```solidity
// From external input
euint32 a = FHE.fromExternal(externalInput, proof);

// From FHE operation
euint32 c = FHE.add(a, b);  // New handle created!

// From plaintext (use sparingly - value is visible in tx)
euint32 x = FHE.asEuint32(100);
```

### 2. Operations Create New Handles

{% hint style="warning" %}
**Critical concept:**

Every FHE operation creates a **completely new handle**. The old handle is not modified.
{% endhint %}

```solidity
euint32 a = ...;  // Handle: 0xaaa...
euint32 b = ...;  // Handle: 0xbbb...

euint32 c = FHE.add(a, b);  // Handle: 0xccc... (NEW!)

// a is still 0xaaa...
// b is still 0xbbb...
// c is 0xccc... (completely new)
```

### 3. Uninitialized Handles

An uninitialized `euint32` has the value `bytes32(0)` (the zero hash):

```solidity
euint32 private _count;

function getCount() external view returns (euint32) {
    return _count;  // Returns bytes32(0) if never set
}
```

```typescript
const count = await contract.getCount();
expect(count).to.equal(ethers.ZeroHash);  // 0x000...000
```

### 4. Checking if Initialized

Use `FHE.isInitialized` to check if a handle has been set:

```solidity
function deposit(externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    
    if (FHE.isInitialized(_balance)) {
        _balance = FHE.add(_balance, value);
    } else {
        _balance = value;
    }
    
    FHE.allowThis(_balance);
    FHE.allow(_balance, msg.sender);
}
```

## Why Handles Instead of Encrypted Bytes?

### 1. Efficiency

Encrypted FHE values are **much larger** than their plaintext equivalents (often 100x-1000x). Storing them directly on-chain would be prohibitively expensive.

### 2. Security

Handles provide an abstraction layer. The contract never directly manipulates encrypted bytes, reducing the risk of implementation errors.

### 3. Backend Flexibility

The FHE backend can optimize storage and computation without changing the contract interface.

## Common Patterns

### Storing Handles

```solidity
mapping(address => euint32) private _balances;

function updateBalance(address user, euint32 newBalance) internal {
    _balances[user] = newBalance;
    FHE.allowThis(newBalance);
    FHE.allow(newBalance, user);
}
```

### Returning Handles

```solidity
function getBalance() external view returns (euint32) {
    return _balances[msg.sender];
}
```

{% hint style="danger" %}
**Cannot decrypt in view functions:**

View functions can return handles, but cannot decrypt values. Decryption requires a transaction.
{% endhint %}

### Comparing Handles

Handles themselves can be compared for equality (same handle = same encrypted value):

```solidity
// Check if two handles point to the same encrypted value
if (handleA == handleB) {
    // Same handle
}
```

But this is different from comparing the **encrypted values** they represent:

```solidity
// Compare encrypted values (returns ebool)
ebool isEqual = FHE.eq(handleA, handleB);
```

---

**Next:** [Input Proofs](input-proofs.md)
