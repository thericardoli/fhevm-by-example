# Permission Mistakes

{% hint style="info" %}
**Why permissions matter**

In FHEVM, every ciphertext handle has an Access Control List (ACL) that determines who can use it. Unlike traditional
smart contracts where state is either public or private, encrypted data requires explicit permission grants to access.
{% endhint %}

## Understanding the Permission Model

Before diving into mistakes, let's understand how permissions work:

1. **Ephemeral Permission (transaction-scoped)**: When an FHE operation creates a new handle, it only has temporary
   permission that expires when the transaction ends.
2. **Persistent Contract Permission**: `FHE.allowThis(handle)` grants the contract permanent access to use the handle in
   future transactions.
3. **User Permission**: `FHE.allow(handle, userAddress)` grants a specific user the ability to decrypt the handle.

```
┌─────────────────────────────────────────────────────────────────┐
│                    Permission Lifecycle                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. FHE.add(a, b) creates handle `c`                            │
│     └── `c` has ephemeral permission only                       │
│                                                                 │
│  2. FHE.allowThis(c)                                            │
│     └── Contract can use `c` in future functions                │
│                                                                 │
│  3. FHE.allow(c, alice)                                         │
│     └── Alice can request decryption of `c`                     │
│                                                                 │
│  4. Transaction ends                                            │
│     └── Ephemeral permission expires                            │
│     └── Persistent permissions (allowThis/allow) remain         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

{% hint style="info" %}
**Account Abstraction / bundling note**

Ephemeral permissions are kept in transient storage and are cleared at the end of the transaction. If you bundle
multiple UserOps that touch the FHEVM executor in the same transaction, you may need to clear transient state between
UserOps using `FHE.cleanTransientStorage()` (see `@fhevm/solidity/lib/FHE.sol`).
{% endhint %}

## Mistake 1: Forgetting `FHE.allowThis`

This is the **most common mistake** in FHEVM development. Your transaction succeeds, but subsequent operations on the
stored handle fail mysteriously.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```solidity
function deposit(externalEuint32 amount, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(amount, proof);
  _balance = FHE.add(_balance, value);
  // Missing FHE.allowThis(_balance)!
  // The new handle is stored, but contract loses access after tx ends
}

function withdraw() external {
  // This will FAIL - contract has no permission on _balance
  euint32 newBalance = FHE.sub(_balance, FHE.asEuint32(1));
}
```

{% endtab %}

{% tab title="✅ Correct" %}

```solidity
function deposit(externalEuint32 amount, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(amount, proof);
  _balance = FHE.add(_balance, value);
  FHE.allowThis(_balance); // Contract retains access
  FHE.allow(_balance, msg.sender); // User can decrypt
}

function withdraw() external {
  // This works - contract has persistent permission
  euint32 newBalance = FHE.sub(_balance, FHE.asEuint32(1));
  FHE.allowThis(newBalance);
  FHE.allow(newBalance, msg.sender);
  _balance = newBalance;
}
```

{% endtab %} {% endtabs %}

### Why It Fails

Every FHE operation (`add`, `sub`, `mul`, `select`, `fromExternal`, etc.) creates a **brand new handle**. This new
handle:

- Is different from any input handles
- Has only ephemeral (temporary) permission
- Loses ephemeral permission when the transaction ends

Without `allowThis`, the contract cannot perform any FHE operations on that handle in future transactions.

{% hint style="danger" %}
**The handle is stored, but unusable!**

The confusing part is that `_balance` does contain a valid handle bytes32 value. But when you try to use it in the next
transaction, the ACL check fails because the contract was never granted persistent permission.
{% endhint %}

### How to Detect This Bug

- Transaction succeeds but next FHE operation on the stored value reverts
- Error message mentions permission or ACL failure
- The handle exists in storage but cannot be used

## Mistake 2: Granting Permission to Wrong Address

When transferring encrypted values between users, you must grant permission to the **recipient**, not the sender.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```solidity
function transfer(address to, euint32 amount) external {
  // Deduct from sender
  _balances[msg.sender] = FHE.sub(_balances[msg.sender], amount);
  FHE.allowThis(_balances[msg.sender]);
  FHE.allow(_balances[msg.sender], msg.sender);

  // Add to receiver
  _balances[to] = FHE.add(_balances[to], amount);
  FHE.allowThis(_balances[to]);
  FHE.allow(_balances[to], msg.sender); // ❌ Wrong! Sender can decrypt receiver's balance
}
```

{% endtab %}

{% tab title="✅ Correct" %}

```solidity
function transfer(address to, euint32 amount) external {
  // Deduct from sender
  _balances[msg.sender] = FHE.sub(_balances[msg.sender], amount);
  FHE.allowThis(_balances[msg.sender]);
  FHE.allow(_balances[msg.sender], msg.sender);

  // Add to receiver
  _balances[to] = FHE.add(_balances[to], amount);
  FHE.allowThis(_balances[to]);
  FHE.allow(_balances[to], to); // ✅ Correct! Receiver can decrypt their balance
}
```

{% endtab %} {% endtabs %}

### Why It Matters

- **Privacy violation**: The sender shouldn't be able to decrypt the receiver's new balance
- **Functionality broken**: The receiver cannot decrypt their own balance
- **Silent failure**: This doesn't cause a revert—it's a logic bug

## Mistake 3: Not Updating Permissions After Every Operation

A common misconception is that calling `allowThis` once is enough. In reality, you need to call it **after every FHE
operation** that produces a new handle you want to keep.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```solidity
function complexOperation(externalEuint32 input, bytes calldata proof) external {
  euint32 a = FHE.fromExternal(input, proof);
  euint32 b = FHE.add(a, FHE.asEuint32(10));
  euint32 c = FHE.mul(b, FHE.asEuint32(2));
  euint32 d = FHE.sub(c, FHE.asEuint32(5));

  _result = d;
  FHE.allowThis(d); // Only the final result has permission
  // But what if you also want to use b or c later?
}
```

{% endtab %}

{% tab title="✅ Correct" %}

```solidity
function complexOperation(externalEuint32 input, bytes calldata proof) external {
  euint32 a = FHE.fromExternal(input, proof);
  euint32 b = FHE.add(a, FHE.asEuint32(10));
  euint32 c = FHE.mul(b, FHE.asEuint32(2));
  euint32 d = FHE.sub(c, FHE.asEuint32(5));

  // Grant permissions for all handles you need to keep
  _intermediate = b;
  FHE.allowThis(b);

  _result = d;
  FHE.allowThis(d);
  FHE.allow(d, msg.sender);
}
```

{% endtab %} {% endtabs %}

{% hint style="info" %}
**Best Practice: Permission Pattern**

After any FHE operation whose result you store, always call:

1. `FHE.allowThis(handle)` — so the contract can use it later
2. `FHE.allow(handle, user)` — if any user should be able to decrypt it
{% endhint %}

## Mistake 4: Using `allowTransient` When You Need Persistent Access

`FHE.allowTransient` grants permission only for the current transaction. Don't use it for values you're storing.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```solidity
function store(externalEuint32 input, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(input, proof);
  FHE.allowTransient(value, address(this)); // ❌ Permission expires!
  _stored = value;
}
```

{% endtab %}

{% tab title="✅ Correct" %}

```solidity
function store(externalEuint32 input, bytes calldata proof) external {
  euint32 value = FHE.fromExternal(input, proof);
  FHE.allowThis(value); // ✅ Persistent permission
  _stored = value;
}
```

{% endtab %} {% endtabs %}

### When to Use `allowTransient`

`allowTransient` is useful for cross-contract calls within the same transaction:

```solidity
function callOtherContract(euint32 value, address otherContract) external {
  // Grant temporary permission to other contract for this tx only
  FHE.allowTransient(value, otherContract);
  IOtherContract(otherContract).process(value);
}
```

## Demonstrating Permission Mistakes

The anti-patterns example includes tasks that demonstrate these failures:

```bash
# Generate and deploy the example
npm run create-example anti-patterns ./output/anti-patterns
cd ./output/anti-patterns
npm install && npm run compile

# Start local node (Terminal 1)
npm run chain

# Deploy (Terminal 2)
npx hardhat --network localhost deploy

# Demonstrate missing allowThis
npx hardhat --network localhost antipatterns:bad-missing-allow-this --value 77
# → Stores the handle, but subsequent operations will fail

# Demonstrate missing user permission
npx hardhat --network localhost antipatterns:bad-missing-allow-user --value 77
# → Contract can use it, but user cannot decrypt
```

## Summary Checklist

Before finishing any function that handles encrypted values:

- [ ] Did I call `FHE.allowThis(handle)` for every new handle I'm storing?
- [ ] Did I call `FHE.allow(handle, correctUser)` for handles users need to decrypt?
- [ ] Am I granting permission to the **recipient**, not the sender?
- [ ] Am I using `allowThis` (persistent) instead of `allowTransient` (temporary) for stored values?

---

**Next:** [Input Proof Mistakes](input-proof-mistakes.md)
