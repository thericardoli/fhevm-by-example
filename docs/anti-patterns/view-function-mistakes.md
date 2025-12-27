# View Function Mistakes

{% hint style="info" %}
**Why view functions behave differently**

In traditional Solidity, view functions return plaintext values directly. In FHEVM, view functions can only return
**ciphertext handles**—decryption is a separate process that requires permissions and (for public decryption) proof
verification.
{% endhint %}

## Understanding View Functions in FHEVM

View functions in FHEVM return encrypted handles, not decrypted values. This is because:

1. **Decryption requires the FHE backend** — it's not a local computation
2. **Decryption requires permission** — only authorized users can decrypt
3. **View functions are read-only** — they cannot trigger the decryption process

```
┌─────────────────────────────────────────────────────────────────┐
│            View Function vs Decryption                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Traditional Solidity:                                          │
│  ┌───────────────────────────────────────────┐                  │
│  │ function getBalance() view returns(uint)  │                  │
│  │     → returns 100 (plaintext)             │                  │
│  └───────────────────────────────────────────┘                  │
│                                                                 │
│  FHEVM:                                                         │
│  ┌───────────────────────────────────────────┐                  │
│  │ function getBalance() view returns(euint) │                  │
│  │     → returns 0xabc123... (handle)        │                  │
│  └───────────────────────────────────────────┘                  │
│                      │                                          │
│                      ▼                                          │
│  ┌───────────────────────────────────────────┐                  │
│  │ User Decryption (separate step):          │                  │
│  │ fhevm.userDecryptEuint(handle, ...)       │                  │
│  │     → returns 100n (plaintext BigInt)     │                  │
│  └───────────────────────────────────────────┘                  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Mistake 1: Expecting Decryption in View Functions

The most common misconception is thinking that calling a view function will give you the decrypted value.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong Expectation" %}

```solidity
// Contract
function getBalance() external view returns (euint32) {
  return _balances[msg.sender];
}
```

```typescript
// Client-side: WRONG expectation
const balance = await contract.getBalance();
console.log(balance); // "0xabc123def456..." (a handle, NOT 100)

// This will NOT work:
console.log(Number(balance)); // NaN or wrong value
```

{% endtab %}

{% tab title="✅ Correct Usage" %}

```solidity
// Contract (same as before)
function getBalance() external view returns (euint32) {
  return _balances[msg.sender];
}
```

```typescript
// Client-side: CORRECT process
// Step 1: Get the handle
const handle = await contract.getBalance();

// Step 2: Decrypt using the fhevm SDK
const balance = await fhevm.userDecryptEuint(FhevmType.euint32, handle, contractAddress, signer);
console.log(balance); // 100n (BigInt)
```

{% endtab %} {% endtabs %}

### Why This Is Confusing

In traditional Solidity, `returns (uint32)` means you get a number. In FHEVM, `returns (euint32)` returns a `bytes32`
handle that **represents** an encrypted number but is not the number itself.

{% hint style="warning" %}
**Mental Model**

Think of a `euint32` handle like a safe deposit box key. The view function gives you the key (handle), but you still
need to go to the bank (FHE backend) and prove you're authorized (permissions) to open the box and see what's inside.
{% endhint %}

## Mistake 2: Trying to Decrypt Inside a View Function

Some developers try to add decryption logic inside view functions. This is impossible by design.

### What Goes Wrong

```solidity
// ❌ This is NOT possible in FHEVM!
function getDecryptedBalance() external view returns (uint32) {
    // There is no way to decrypt here
    // Decryption is not a pure computation
    // It requires:
    // 1. Interaction with the FHE backend
    // 2. Permission verification
    // 3. State changes (for public decryption)

    return ???; // Cannot decrypt in a view function
}
```

### Why It's Impossible

Decryption requires:

1. **FHE Backend Communication**: The actual decryption happens off-chain in the FHE coprocessor
2. **Permission Checks**: The ACL must verify the requester has permission
3. **For Public Decryption**: An explicit on-chain “reveal” transaction that verifies relayer/coproc signatures
   (`FHE.checkSignatures`) and then uses the clear value (e.g., emit/store/trigger logic)

None of these are compatible with the read-only nature of view functions.

### Two Types of Decryption

| Type                  | How It Works                                                                                          | When to Use                         |
| --------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **User Decryption**   | Client-side SDK call, requires user permission                                                        | User wants to see their own data    |
| **Public Decryption** | Two-step pull: relayer request off-chain, then submit `(clearValue, proof)` on-chain for verification | Data should be revealed to everyone |

## Mistake 3: Returning Raw Handles Without Permission Checks

While view functions can return handles, the caller still needs permission to do anything useful with them.

### What Goes Wrong

{% tabs %} {% tab title="Problematic Pattern" %}

```solidity
// Contract returns handle to anyone
function getAnyUserBalance(address user) external view returns (euint32) {
  return _balances[user];
}
```

```typescript
// Eve can get Alice's handle...
const aliceHandle = await contract.getAnyUserBalance(alice.address);

// ...but cannot decrypt without permission
try {
  await fhevm.userDecryptEuint(
    FhevmType.euint32,
    aliceHandle,
    contractAddress,
    eve, // Eve doesn't have permission
  );
} catch (e) {
  console.log("Permission denied - as expected");
}
```

{% endtab %}

{% tab title="Better Pattern" %}

```solidity
// Only return handle to authorized users
function getMyBalance() external view returns (euint32) {
  return _balances[msg.sender]; // Caller can only get their own
}

// Or check ownership
function getBalance(address user) external view returns (euint32) {
  require(msg.sender == user || _isOperator[msg.sender][user], "Not authorized");
  return _balances[user];
}
```

{% endtab %} {% endtabs %}

{% hint style="info" %}
**Security Note**

Returning handles to unauthorized users doesn't directly leak the plaintext value—they still can't decrypt without
permission. However, it may expose metadata (e.g., whether a balance exists, when it was last updated) and is generally
bad practice.
{% endhint %}

## Mistake 4: Confusing Handle Equality with Value Equality

Two different handles can represent the same plaintext value. Comparing handles directly doesn't tell you if the values
are equal.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```solidity
function checkEqual(euint32 a, euint32 b) external view returns (bool) {
  // ❌ This compares HANDLES, not VALUES
  // Two handles for "100" will not be equal
  return euint32.unwrap(a) == euint32.unwrap(b);
}
```

```typescript
// Client-side
const handle1 = await contract.getValue();
const handle2 = await contract.getValue(); // Same value, different call

// These handles are different even if values are the same!
console.log(handle1 === handle2); // false
```

{% endtab %}

{% tab title="✅ Correct" %}

```solidity
// Use FHE.eq for encrypted comparison (returns ebool)
function checkEqual(euint32 a, euint32 b) external returns (ebool) {
  ebool result = FHE.eq(a, b);
  FHE.allowThis(result);
  FHE.allow(result, msg.sender);
  return result;
}
```

```typescript
// Or decrypt both and compare client-side
const value1 = await fhevm.userDecryptEuint(FhevmType.euint32, handle1, contract, signer);
const value2 = await fhevm.userDecryptEuint(FhevmType.euint32, handle2, contract, signer);
console.log(value1 === value2); // true (if values are equal)
```

{% endtab %} {% endtabs %}

## Mistake 5: Using Decrypted Values for Control Flow

Once you decrypt a value, using it for branching or loops leaks information through gas consumption and execution
traces.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```solidity
// This leaks information through gas usage
function riskyProcess(bytes calldata clearValue, bytes calldata proof) external {
  // Verify and decode the decrypted value
  FHE.checkSignatures(cts, clearValue, proof);
  uint32 value = abi.decode(clearValue, (uint32));

  // ❌ Branching on decrypted value leaks information
  if (value > 100) {
    // Expensive operation
    _doExpensiveWork();
  }

  // ❌ Looping on decrypted value leaks the value
  for (uint i = 0; i < value; i++) {
    _doWork(i);
  }
}
```

{% endtab %}

{% tab title="✅ Correct" %}

```solidity
// Use FHE.select for confidential branching
function safeProcess(euint32 a, euint32 b, ebool condition) external {
  // ✅ No information leakage - always same gas regardless of condition
  euint32 result = FHE.select(condition, a, b);
  FHE.allowThis(result);
}

// If you must use decrypted values, accept the privacy tradeoff
function publicProcess(bytes calldata clearValue, bytes calldata proof) external {
  FHE.checkSignatures(cts, clearValue, proof);
  uint32 value = abi.decode(clearValue, (uint32));

  // Document that this value is intentionally public
  // Anyone watching can see the execution path
  emit ValueRevealed(value); // Make the tradeoff explicit
}
```

{% endtab %} {% endtabs %}

{% hint style="danger" %}
**Side-Channel Attacks**

An observer can learn the decrypted value by:

- Measuring gas consumption (more iterations = higher gas)
- Observing which code paths execute
- Timing the transaction execution

If you must reveal a value, make it explicit and document the privacy implications.
{% endhint %}

## Demonstrating View Function Behavior

```bash
# Deploy the anti-patterns example
npm run create-example anti-patterns ./output/anti-patterns
cd ./output/anti-patterns
npm install && npm run compile

# Terminal 1
npm run chain

# Terminal 2
npx hardhat --network localhost deploy

# Set a secret (with proper permissions)
npx hardhat --network localhost antipatterns:set-my-secret --value 123

# Try to read it - demonstrates the two-step process
npx hardhat --network localhost antipatterns:decrypt-my-secret
# This task:
# 1. Calls badView() to get the handle
# 2. Uses fhevm SDK to decrypt
# 3. Shows the plaintext value
```

## Summary: The Decryption Process

```
┌─────────────────────────────────────────────────────────────────┐
│                Complete Decryption Flow                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. Store encrypted value with permissions                      │
│     ├── FHE.allowThis(handle)  → contract can use later         │
│     └── FHE.allow(handle, user) → user can decrypt              │
│                                                                 │
│  2. Read handle from contract (view function)                   │
│     └── const handle = await contract.getBalance()              │
│                                                                 │
│  3a. User Decryption (client-side)                              │
│      └── fhevm.userDecryptEuint(type, handle, contract, signer) │
│                                                                 │
│  3b. Public Decryption (pull flow)                              │
│      ├── Step 1 (tx): FHE.makePubliclyDecryptable(handle)       │
│      ├── Step 2 (off-chain): fhevm.publicDecrypt(...)           │
│      │    └── relayer returns (clearValue, proof)               │
│      └── Step 3 (tx): reveal(clearValue, proof)                 │
│           └── FHE.checkSignatures(cts, clearValue, proof)       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Checklist for Working with View Functions

- [ ] Do I understand that view functions return **handles**, not plaintext?
- [ ] Am I using the fhevm SDK for **user decryption** (not expecting the contract to decrypt)?
- [ ] Have I granted **permissions** before trying to decrypt?
- [ ] Am I avoiding **control flow based on decrypted values**?
- [ ] If I must use decrypted values for branching, have I **documented the privacy implications**?

---

**Related:** [Decryption Concepts](../learn/decryption/README.md) | [Permission System](../learn/permissions/README.md)
