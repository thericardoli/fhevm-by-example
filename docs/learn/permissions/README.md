# Permission System (ACL)

FHEVM uses an **explicit permission system** to control who can operate on or decrypt ciphertext handles. Without proper
permissions, neither contracts nor users can access encrypted data.

## Why permissions matter

In FHEVM, an `euint32` (and other `e*` types) is not a plaintext integer—it is a **ciphertext handle** (a reference to
encrypted data managed by the FHE backend). Two critical implications follow:

1. **Permissions are mandatory.** Without explicit permission, nobody can decrypt or compute on a handle.
2. **Every FHE operation creates a new handle.** That new handle starts with only ephemeral permission and must be
   re-granted if you want to store or reuse it.

{% hint style="info" %} **Ciphertext handles as capabilities**

Think of a ciphertext handle as a _capability token_. When you store it or pass it to another contract, you must also
decide who can use it by controlling permissions. {% endhint %}

## Core permission functions

| Function                              | Scope       | Use case                                            |
| ------------------------------------- | ----------- | --------------------------------------------------- |
| `FHE.allowThis(handle)`               | Persistent  | Contract can use this handle in future transactions |
| `FHE.allow(handle, user)`             | Persistent  | Specific user can decrypt this handle               |
| `FHE.allowTransient(handle, account)` | Transaction | Temporary permission for same-tx call chains        |
| `FHE.isAllowed(handle, address)`      | Read-only   | Check if an address has permission on a handle      |

## Persistent vs transient permissions

### Persistent permissions

Use `FHE.allowThis` and `FHE.allow` when you need to **store** a handle or enable **user decryption**:

```solidity
function deposit(externalEuint32 amount, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(amount, proof);
  _balance = FHE.add(_balance, value);

  // Persistent: contract can use this handle in later transactions
  FHE.allowThis(_balance);
  // Persistent: user can decrypt this handle
  FHE.allow(_balance, msg.sender);
}
```

{% hint style="warning" %} **New handles need new permissions**

Every FHE operation (like `FHE.add`) produces a **new handle**. You must call `allowThis` and `allow` on the new handle,
not the old one. {% endhint %}

### Transient permissions

Use `FHE.allowTransient` for **cross-contract calls** within the same transaction:

```solidity
function computeViaOperator(address operator) external {
  // Grant operator permission for THIS TRANSACTION ONLY
  FHE.allowTransient(_secret, operator);

  // Operator can now use _secret in this call
  euint32 result = IOperator(operator).compute(_secret);

  // Operator should have granted us transient permission on result
  if (!FHE.isAllowed(result, address(this))) revert OutputNotAllowed();

  // Now persist the result
  FHE.allowThis(result);
  FHE.allow(result, msg.sender);
}
```

{% hint style="danger" %} **Transient permissions expire after the transaction**

If you grant `allowTransient` in transaction 1 and try to use it in transaction 2, it will fail. Transient permissions
are designed for same-tx call chains only. {% endhint %}

## Common patterns

### Pattern 1: Store and grant user access

The most common pattern—store an encrypted value and let the user decrypt it:

```solidity
function setMySecret(externalEuint32 input, bytes calldata proof) external {
  euint32 secret = FHE.fromExternal(input, proof);

  FHE.allowThis(secret); // Contract can use it later
  FHE.allow(secret, msg.sender); // User can decrypt it

  _secretOf[msg.sender] = secret;
}
```

### Pattern 2: Transfer encrypted value

When transferring, update permissions for the new owner:

```solidity
function transfer(address to, euint32 amount) external {
  _balances[to] = FHE.add(_balances[to], amount);

  FHE.allowThis(_balances[to]);
  FHE.allow(_balances[to], to); // Receiver can decrypt, not sender
}
```

### Pattern 3: Cross-contract computation (vault + operator)

For complex computations delegated to helper contracts:

```
┌─────────────────────────────────────────────────────────────────┐
│                     Same Transaction                             │
├─────────────────────────────────────────────────────────────────┤
│  1. Vault grants operator transient permission on input          │
│     └── FHE.allowTransient(secret, operator)                     │
│                                                                  │
│  2. Vault calls operator                                         │
│     └── result = Operator.compute(secret)                        │
│                                                                  │
│  3. Operator grants vault transient permission on output         │
│     └── FHE.allowTransient(result, msg.sender)                   │
│                                                                  │
│  4. Vault persists the result                                    │
│     └── FHE.allowThis(result) + FHE.allow(result, user)          │
└─────────────────────────────────────────────────────────────────┘
```

## Common mistakes

{% hint style="danger" %} **Mistake 1: Forgetting `FHE.allowThis`**

```solidity
// ❌ Wrong: handle stored but contract can't use it later
_balance = FHE.add(_balance, value);

// ✅ Correct: grant persistent permission
_balance = FHE.add(_balance, value);
FHE.allowThis(_balance);
```

{% endhint %}

{% hint style="danger" %} **Mistake 2: Granting permission to wrong address**

```solidity
// ❌ Wrong: sender can decrypt, but receiver cannot
FHE.allow(_balances[to], msg.sender);

// ✅ Correct: receiver should be able to decrypt
FHE.allow(_balances[to], to);
```

{% endhint %}

{% hint style="danger" %} **Mistake 3: Expecting transient permissions to persist**

```solidity
// Transaction 1
FHE.allowTransient(secret, operator);
// Transaction ends, transient permission expires

// Transaction 2
Operator(operator).compute(secret); // ❌ Reverts: NotAllowed
```

{% endhint %}

## Example

- [Capability Vault](capability-vault.md) — A practical vault + operator pattern demonstrating all permission types

## See also

- [Permission Mistakes](../../anti-patterns/permission-mistakes.md) — Common errors and how to avoid them
- [Input Proofs](../encryption/input-proofs.md) — How encrypted inputs are bound to (contract, user) pairs
- [Decryption](../decryption/README.md) — How to decrypt ciphertext handles
