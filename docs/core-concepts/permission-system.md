# Permission System (ACL)

This page explains how FHEVM controls access to encrypted data through its permission system.

## Why Permissions?

In FHEVM, encrypted values are stored in the FHE backend, indexed by handles. But who can:

- **Use** a handle in computations?
- **Decrypt** the value behind a handle?

The **Access Control List (ACL)** system answers these questions by tracking permissions for each handle.

## Types of Permissions

### 1. Contract Permission (`FHE.allowThis`)

Allows the contract itself to use the handle in future transactions.

```solidity
euint32 result = FHE.add(a, b);
FHE.allowThis(result);  // Contract can use `result` later
```

{% hint style="danger" %}
**Without `allowThis`:**

New handles only have **ephemeral** permission - they're valid during the current transaction but become inaccessible afterward. If you store a handle without calling `allowThis`, future operations on it will fail.
{% endhint %}

### 2. User Permission (`FHE.allow`)

Allows a specific address to decrypt the handle's value.

```solidity
FHE.allow(result, msg.sender);  // msg.sender can decrypt `result`
```

### 3. Transient Permission (`FHE.allowTransient`)

Grants temporary permission that lasts only for the current transaction. Useful for cross-contract calls.

```solidity
FHE.allowTransient(handle, otherContract);  // Valid only this tx
```

## The Golden Rule

{% hint style="success" %}
**After every FHE operation that modifies state:**

```solidity
_balance = FHE.add(_balance, amount);
FHE.allowThis(_balance);           // Contract permission
FHE.allow(_balance, msg.sender);   // User permission
```

Always grant both permissions when storing new handles.
{% endhint %}

## Why Every Operation Needs Permissions

Every FHE operation creates a **completely new handle**:

```solidity
euint32 a = ...;  // Handle: 0xaaa... (has permissions)
euint32 b = ...;  // Handle: 0xbbb... (has permissions)

euint32 c = FHE.add(a, b);  // Handle: 0xccc... (NEW - no permissions!)
```

The new handle `c` starts with zero permissions. You must explicitly grant them.

## Common Patterns

### Pattern 1: Update Balance

```solidity
function deposit(externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    
    // Create new balance handle
    _balances[msg.sender] = FHE.add(_balances[msg.sender], value);
    
    // Grant permissions on new handle
    FHE.allowThis(_balances[msg.sender]);
    FHE.allow(_balances[msg.sender], msg.sender);
}
```

### Pattern 2: Transfer Between Users

```solidity
function transfer(address to, externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    
    // Update sender balance
    _balances[msg.sender] = FHE.sub(_balances[msg.sender], value);
    FHE.allowThis(_balances[msg.sender]);
    FHE.allow(_balances[msg.sender], msg.sender);
    
    // Update receiver balance
    _balances[to] = FHE.add(_balances[to], value);
    FHE.allowThis(_balances[to]);
    FHE.allow(_balances[to], to);  // Receiver can decrypt their balance
}
```

### Pattern 3: Cross-Contract Calls

When passing encrypted values to another contract:

```solidity
contract Vault {
    function operateOnExternal(
        euint32 value, 
        address operator
    ) external returns (euint32) {
        // Grant transient permission to operator
        FHE.allowTransient(value, operator);
        
        // Call operator contract
        euint32 result = IOperator(operator).compute(value);
        
        // Store result with proper permissions
        FHE.allowThis(result);
        FHE.allow(result, msg.sender);
        
        return result;
    }
}

contract Operator {
    function compute(euint32 value) external returns (euint32) {
        // Can use `value` because we have transient permission
        euint32 result = FHE.add(value, FHE.asEuint32(1));
        
        // Grant permission back to caller
        FHE.allowTransient(result, msg.sender);
        
        return result;
    }
}
```

## Permission Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                     Permission Flow                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   1. User sends encrypted input                                 │
│      └─► FHE.fromExternal() creates handle with ephemeral perm  │
│                                                                 │
│   2. Contract performs FHE operation                            │
│      └─► New handle created with ephemeral perm only            │
│                                                                 │
│   3. Contract grants permissions                                │
│      ├─► FHE.allowThis() → contract can use later               │
│      └─► FHE.allow(user) → user can decrypt                     │
│                                                                 │
│   4. Handle stored in contract state                            │
│      └─► Ready for future use                                   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Common Mistakes

### Mistake 1: Forgetting `allowThis`

```solidity
// ❌ WRONG
function deposit(externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    _balance = FHE.add(_balance, value);
    // Missing FHE.allowThis(_balance)!
    // Next transaction using _balance will fail
}
```

### Mistake 2: Granting Permission to Wrong Address

```solidity
// ❌ WRONG - receiver can't decrypt
function transfer(address to, externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    _balances[to] = FHE.add(_balances[to], value);
    FHE.allowThis(_balances[to]);
    FHE.allow(_balances[to], msg.sender);  // Wrong! Should be `to`
}
```

### Mistake 3: Not Granting Permissions After Every Operation

```solidity
// ❌ WRONG - missing permissions for intermediate result
function complexOperation(euint32 a, euint32 b, euint32 c) external {
    euint32 temp = FHE.add(a, b);
    // If temp is stored, it needs permissions!
    
    euint32 result = FHE.mul(temp, c);
    FHE.allowThis(result);
    FHE.allow(result, msg.sender);
}
```

## Checking Permissions

You can check if an address has permission for a handle:

```solidity
function canDecrypt(euint32 handle, address user) external view returns (bool) {
    return FHE.isAllowed(handle, user);
}
```

## Permission Inheritance

Permissions are **not inherited**. When you create a new handle from existing ones:

```solidity
euint32 a = ...;  // Has permissions
euint32 b = ...;  // Has permissions
euint32 c = FHE.add(a, b);  // No permissions!
```

`c` needs its own permissions, regardless of what `a` and `b` had.

---

**Next:** [Decryption Mechanisms](decryption.md)
