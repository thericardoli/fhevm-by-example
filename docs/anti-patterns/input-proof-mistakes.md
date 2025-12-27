# Input Proof Mistakes

{% hint style="info" %} **Why input proofs exist**

Input proofs prevent a critical attack: without them, a malicious user could intercept someone else's encrypted input
from the mempool and submit it as their own. The proof cryptographically binds the encrypted value to a specific
`(contractAddress, userAddress)` pair. {% endhint %}

## Understanding Input Proofs

When a user wants to send an encrypted value to a contract, they:

1. **Create an encrypted input** using the fhevm SDK
2. **Obtain an input proof** (coprocessor-signed) that binds it to `(contractAddress, userAddress, chainId)`
3. **Submit both** to the contract in a transaction
4. **Contract verifies** using `FHE.fromExternal(handle, proof)`

```
┌─────────────────────────────────────────────────────────────────┐
│                    Input Proof Flow                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Client-side (Alice):                                           │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │ const encrypted = await fhevm.createEncryptedInput(     │    │
│  │     contractAddress,  // Bound to this contract         │    │
│  │     alice.address     // Bound to Alice                 │    │
│  │ ).add32(100).encrypt();                                 │    │
│  │                                                         │    │
│  │ // encrypted.handles[0] = ciphertext handle             │    │
│  │ // encrypted.inputProof = coprocessor-signed proof blob │    │
│  └─────────────────────────────────────────────────────────┘    │
│                              │                                  │
│                              ▼                                  │
│  Contract-side:                                                 │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │ function deposit(externalEuint32 input, bytes proof) {  │    │
│  │     // Verifies: proof matches (address(this), sender)  │    │
│  │     euint32 value = FHE.fromExternal(input, proof);     │    │
│  │ }                                                       │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Mistake 1: Sender Mismatch

The most common input proof error occurs when the person who creates the encrypted input is different from the person
who sends the transaction.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```typescript
// Alice creates the encrypted input
const encrypted = await fhevm.createEncryptedInput(contractAddress, alice.address).add32(100).encrypt();

// Bob tries to submit Alice's encrypted input
// This will REVERT because the proof is bound to Alice, not Bob
await contract.connect(bob).deposit(encrypted.handles[0], encrypted.inputProof);
```

{% endtab %}

{% tab title="✅ Correct" %}

```typescript
// Alice creates the encrypted input
const encrypted = await fhevm.createEncryptedInput(contractAddress, alice.address).add32(100).encrypt();

// Alice submits her own encrypted input
await contract.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);
```

{% endtab %} {% endtabs %}

### Why It Fails

The input proof encodes the **intended sender address** (Alice) and **intended contract address**, and
`FHE.fromExternal` checks that the current `msg.sender` and `address(this)` match those bindings.

Important: the proof is **not** Alice's signature. It is a bundle of coprocessor (EIP-712) signatures attesting to the
ciphertext handles and their intended context.

When `FHE.fromExternal` is called, it checks that `msg.sender` matches the user address in the proof. If they don't
match, the call reverts.

{% hint style="danger" %} **Security Implication**

This is not just a usability issue—it's a critical security feature. Without this check, an attacker could:

1. Watch the mempool for encrypted inputs
2. Front-run the transaction with their own
3. Steal the encrypted value for themselves {% endhint %}

### Common Scenarios Where This Happens

1. **Relay/meta-transactions**: A relayer cannot submit encrypted inputs on behalf of users
2. **Multi-sig wallets**: The encrypted input must be created by the multi-sig address, not individual signers
3. **Testing mistakes**: Using the wrong signer in test code

## Mistake 2: Contract Address Mismatch

Each encrypted input is bound to a specific contract. You cannot reuse an encrypted input with a different contract.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```typescript
// Encrypted for ContractA
const encrypted = await fhevm.createEncryptedInput(contractA.address, alice.address).add32(100).encrypt();

// Trying to use with ContractB - REVERTS!
await contractB.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);
```

{% endtab %}

{% tab title="✅ Correct" %}

```typescript
// Create separate encrypted inputs for each contract
const encryptedA = await fhevm.createEncryptedInput(contractA.address, alice.address).add32(100).encrypt();

const encryptedB = await fhevm.createEncryptedInput(contractB.address, alice.address).add32(100).encrypt();

// Use each with its corresponding contract
await contractA.connect(alice).deposit(encryptedA.handles[0], encryptedA.inputProof);
await contractB.connect(alice).deposit(encryptedB.handles[0], encryptedB.inputProof);
```

{% endtab %} {% endtabs %}

### Why It Fails

The contract address is part of the proof signature. `FHE.fromExternal` verifies that `address(this)` matches the
contract address in the proof.

### Common Scenarios Where This Happens

1. **Proxy contracts**: Encrypted inputs for proxy must use the proxy address, not implementation
2. **Contract upgrades**: After upgrading to a new address, old encrypted inputs won't work
3. **Cross-contract calls**: Contract A cannot forward an encrypted input to Contract B

## Mistake 3: Attempting to Reuse Input Proofs

Input proofs bind ciphertexts to a context, but they do **not** guarantee “one-time use” within the same
`(contract, sender, chain)` tuple. Reusing the same `(handle, inputProof)` may succeed and can lead to unexpected or
unsafe behavior if your contract assumes freshness.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```typescript
const encrypted = await fhevm.createEncryptedInput(contract.address, alice.address).add32(100).encrypt();

// First use - OK
await contract.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);

// Second use - DON'T DO THIS
// Even if it doesn't revert, this is bad practice
await contract.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);
```

{% endtab %}

{% tab title="✅ Correct" %}

```typescript
// Create a new encrypted input for each transaction
const encrypted1 = await fhevm.createEncryptedInput(contract.address, alice.address).add32(100).encrypt();

await contract.connect(alice).deposit(encrypted1.handles[0], encrypted1.inputProof);

// New encrypted input for the second deposit
const encrypted2 = await fhevm.createEncryptedInput(contract.address, alice.address).add32(50).encrypt();

await contract.connect(alice).deposit(encrypted2.handles[0], encrypted2.inputProof);
```

{% endtab %} {% endtabs %}

{% hint style="warning" %} **Best Practice**

Always create a fresh encrypted input for each transaction, and add application-layer replay protection if your protocol
requires it (e.g., nonce/commit checks or idempotent handlers). {% endhint %}

### Application-layer replay protection (one-time semantics)

If your contract must treat an encrypted input as “consumable” (usable at most once), enforce it yourself. A simple
pattern is to mark ciphertext handles (or proof hashes) as used:

```solidity
error CiphertextAlreadyUsed(bytes32 handle);

mapping(bytes32 => bool) private _used;

function deposit(externalEuint32 input, bytes calldata inputProof) external {
  // Key by (sender, handle) to avoid cross-user collisions.
  bytes32 key = keccak256(abi.encodePacked(msg.sender, externalEuint32.unwrap(input)));
  if (_used[key]) revert CiphertextAlreadyUsed(externalEuint32.unwrap(input));
  _used[key] = true;

  euint32 value = FHE.fromExternal(input, inputProof);
  // ... use value once ...
}
```

If you want “exactly-once per proof” instead, key by `keccak256(inputProof)` (but be sure this matches your intended
semantics).

## Mistake 4: Wrong Type in Encrypted Input

The encrypted input type must match what the contract expects. Adding a `uint8` when the contract expects `uint32` will
fail.

### What Goes Wrong

{% tabs %} {% tab title="❌ Wrong" %}

```typescript
// Creating a uint8
const encrypted = await fhevm
    .createEncryptedInput(contract.address, alice.address)
    .add8(100)  // ❌ uint8
    .encrypt();

// Contract expects uint32
await contract.connect(alice).deposit(
    encrypted.handles[0],
    encrypted.inputProof
);

// In contract:
function deposit(externalEuint32 input, bytes calldata proof) external {
    // Type mismatch - unexpected behavior
    euint32 value = FHE.fromExternal(input, proof);
}
```

{% endtab %}

{% tab title="✅ Correct" %}

```typescript
// Match the type to what the contract expects
const encrypted = await fhevm
  .createEncryptedInput(contract.address, alice.address)
  .add32(100) // ✅ uint32 matches contract
  .encrypt();

await contract.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);
```

{% endtab %} {% endtabs %}

### Type Mapping

| Contract Type      | SDK Method           |
| ------------------ | -------------------- |
| `externalEuint8`   | `.add8(value)`       |
| `externalEuint16`  | `.add16(value)`      |
| `externalEuint32`  | `.add32(value)`      |
| `externalEuint64`  | `.add64(value)`      |
| `externalEuint128` | `.add128(value)`     |
| `externalEuint256` | `.add256(value)`     |
| `externalEbool`    | `.addBool(value)`    |
| `externalEaddress` | `.addAddress(value)` |

## Demonstrating Input Proof Mistakes

The anti-patterns example includes a function that demonstrates cross-user proof rejection:

```bash
# In your test or task code
const aliceEncrypted = await fhevm
    .createEncryptedInput(contract.address, alice.address)
    .add32(100)
    .encrypt();

// This demonstrates the attack that input proofs prevent
try {
    // Bob tries to use Alice's encrypted input - should revert
    await contract.connect(bob).crossUserDecrypt(
        aliceEncrypted.handles[0],
        aliceEncrypted.inputProof
    );
} catch (e) {
    console.log("Correctly rejected: sender mismatch");
}
```

## Summary Checklist

Before submitting an encrypted input:

- [ ] Is the encrypted input created with the correct **contract address**?
- [ ] Is the encrypted input created with the **transaction sender's address**?
- [ ] Does the **type** (add8/add32/add64/etc.) match the contract parameter?
- [ ] Am I creating a **fresh encrypted input** for this transaction?
- [ ] For proxy contracts, am I using the **proxy address**, not implementation?

---

**Next:** [View Function Mistakes](view-function-mistakes.md)
