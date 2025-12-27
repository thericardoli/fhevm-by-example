# Ciphertext Handles

{% hint style="info" %} **What is a handle?**

In FHEVM, encrypted types like `euint32` and `ebool` do not store actual encrypted bytes. Instead, they store a
**handle**—a 32-byte identifier that references ciphertext data managed by the FHE backend. {% endhint %}

## Why handles instead of encrypted bytes?

Storing raw ciphertext on-chain would be prohibitively expensive. A single FHE ciphertext can be thousands of bytes.
Instead, FHEVM uses a more efficient approach:

1. The FHE backend stores the actual ciphertext off-chain
2. Contracts store only a 32-byte handle that points to this ciphertext
3. When you perform FHE operations, the backend looks up the ciphertexts by their handles, computes the result, and
   returns a new handle

This design keeps gas costs manageable while enabling fully homomorphic encryption on Ethereum.

## Handles vs plaintext values

| Aspect            | Plaintext (`uint32`) | Encrypted (`euint32`)              |
| ----------------- | -------------------- | ---------------------------------- |
| Stored value      | The actual number    | A 32-byte handle (reference)       |
| Size on-chain     | 32 bytes             | 32 bytes                           |
| Direct arithmetic | `a + b`              | Not possible                       |
| FHE operations    | Not applicable       | `FHE.add(a, b)` returns new handle |
| Reading value     | Direct access        | Requires decryption + permission   |

## How handles work

### Creating a handle

Handles are created in three ways:

{% tabs %} {% tab title="From user input" %}

```solidity
// User sends encrypted input + proof
function deposit(externalEuint32 amount, bytes calldata proof) external {
  // Verify proof and get handle
  euint32 value = FHE.fromExternal(amount, proof);
  // 'value' is now a handle pointing to the encrypted amount
}
```

{% endtab %}

{% tab title="From plaintext" %}

```solidity
// Encrypt a plaintext value (useful for constants)
euint32 zero = FHE.asEuint32(0);
euint32 maxValue = FHE.asEuint32(1000);
```

{% endtab %}

{% tab title="From FHE operations" %}

```solidity
// Every FHE operation returns a NEW handle
euint32 sum = FHE.add(a, b);      // New handle
euint32 product = FHE.mul(a, b);  // Another new handle
ebool isGreater = FHE.gt(a, b);   // Boolean handle
```

{% endtab %} {% endtabs %}

### Operations produce new handles

{% hint style="warning" %} **Critical concept: Handle immutability**

Every FHE operation creates a **brand-new handle**. The original handles remain unchanged. You must update your state
variables to point to the new handle. {% endhint %}

```solidity
euint32 private _balance;

function addToBalance(euint32 amount) internal {
    // ❌ Wrong mental model: "_balance += amount"
    // ✅ Correct: FHE.add returns a NEW handle, we store that new handle
    _balance = FHE.add(_balance, amount);

    // The old handle is now orphaned
    // The new handle in _balance needs permissions
    FHE.allowThis(_balance);
}
```

### Handles and permissions

A handle alone is not enough—you also need **permission** to use it:

```
┌─────────────────────────────────────────────────────────────────┐
│                    Handle Lifecycle                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. Handle created (from input, constant, or operation)         │
│     └── New handle has only ephemeral (temporary) permission    │
│                                                                 │
│  2. Grant persistent permission to contract                     │
│     └── FHE.allowThis(handle)                                   │
│     └── Contract can use handle in future transactions          │
│                                                                 │
│  3. Grant permission to user (optional)                         │
│     └── FHE.allow(handle, userAddress)                          │
│     └── User can request decryption of this handle              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Common mistakes

{% hint style="danger" %} **Mistake 1: Treating handles as values**

```solidity
// ❌ Wrong: Comparing handles directly
if (_balance == otherBalance) { ... }

// ✅ Correct: Use FHE comparison (returns ebool handle)
ebool isEqual = FHE.eq(_balance, otherBalance);
```

{% endhint %}

{% hint style="danger" %} **Mistake 2: Forgetting to update permissions after operations**

```solidity
// ❌ Wrong: New handle has no persistent permission
_balance = FHE.add(_balance, amount);

// ✅ Correct: Grant permission on the NEW handle
_balance = FHE.add(_balance, amount);
FHE.allowThis(_balance);
```

{% endhint %}

{% hint style="danger" %} **Mistake 3: Trusting off-chain "decrypted" values**

```solidity
// ❌ Wrong: Never trust client-provided plaintext
function unsafeWithdraw(uint256 claimedBalance) external {
  // Attacker can claim any balance!
  payable(msg.sender).transfer(claimedBalance);
}

// ✅ Correct: Use proper decryption with permission verification
// See: User Decrypt or Public Decrypt examples
```

{% endhint %}

## Zero handles

A handle with value `0` (all zero bytes) represents an uninitialized encrypted value. FHEVM treats this specially:

```solidity
euint32 private _counter; // Initialized to zero handle

function increment(euint32 value) external {
    // FHE.add handles zero-handle gracefully
    // If _counter is zero-handle, result equals 'value'
    _counter = FHE.add(_counter, value);
    FHE.allowThis(_counter);
}
```

{% hint style="info" %} You don't need to explicitly initialize `euint32` state variables. The zero handle works as a
neutral element for addition. {% endhint %}

## Available encrypted types

| Type        | Description               | Use case                 |
| ----------- | ------------------------- | ------------------------ |
| `ebool`     | Encrypted boolean         | Conditions, flags        |
| `euint4`    | 4-bit encrypted integer   | Small enums              |
| `euint8`    | 8-bit encrypted integer   | Small values             |
| `euint16`   | 16-bit encrypted integer  | Medium values            |
| `euint32`   | 32-bit encrypted integer  | Most common              |
| `euint64`   | 64-bit encrypted integer  | Large values, timestamps |
| `euint128`  | 128-bit encrypted integer | Very large values        |
| `euint256`  | 256-bit encrypted integer | Hashes, large numbers    |
| `eaddress`  | Encrypted address         | Private recipients       |
| `ebytes64`  | 64 encrypted bytes        | Short data               |
| `ebytes128` | 128 encrypted bytes       | Medium data              |
| `ebytes256` | 256 encrypted bytes       | Longer data              |

See [Encrypted Types](../../reference/encrypted-types.md) for the complete reference.

## See also

- [FHE Basics](../basics/README.md) — Start here if you're new to FHEVM
- [Permission System](../permissions/README.md) — How to manage handle permissions
- [Input Proofs](../encryption/input-proofs.md) — How encrypted inputs create handles
- [Decryption](../decryption/README.md) — How to read plaintext from handles
