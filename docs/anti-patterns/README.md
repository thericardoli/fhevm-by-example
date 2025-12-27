# Anti-Patterns

{% hint style="danger" %}
**Learn from others' mistakes!**

These anti-patterns are collected from real-world issues encountered when developing with FHEVM. Understanding them will
save you hours of debugging time and help you write secure, correct confidential smart contracts.
{% endhint %}

{% hint style="info" %}
Generate a standalone repo with:

```bash
npm run create-example anti-patterns
```

Then run it:

```bash
npm run create-example anti-patterns ./output/anti-patterns
cd ./output/anti-patterns
npm install
npm run compile
npm run test
```

{% endhint %}

## Why This Section Matters

FHEVM introduces new concepts that don't exist in traditional Solidity development:

- **Ciphertext handles** instead of plaintext values
- **Permission systems (ACL)** that control who can access encrypted data
- **Input proofs** that bind encrypted inputs to specific users
- **Asynchronous decryption** that requires special handling

Each of these concepts has common pitfalls that can cause subtle bugs—your transaction succeeds, but decryption fails
later, or worse, security is compromised.

## Anti-Pattern Categories

| Category                                            | What Goes Wrong                                                                          |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [Permission Mistakes](permission-mistakes.md)       | Missing `allowThis`, wrong recipient for `allow`, stale permissions after FHE operations |
| [Input Proof Mistakes](input-proof-mistakes.md)     | Sender mismatch, contract address mismatch, proof reuse attempts                         |
| [View Function Mistakes](view-function-mistakes.md) | Expecting plaintext from views, trying to decrypt in views                               |

## The Top 5 Mistakes

{% hint style="warning" %}
If you only read one section, make sure you understand these five critical mistakes:
{% endhint %}

### 1. Forgetting `FHE.allowThis` After FHE Operations

Every FHE operation (`add`, `sub`, `mul`, `select`, etc.) creates a **new handle** with only temporary permission. If
you store this handle without calling `allowThis`, your contract loses access to it after the transaction ends.

```solidity
// ❌ Wrong: handle becomes inaccessible
_balance = FHE.add(_balance, amount);

// ✅ Correct: grant persistent permission to contract
_balance = FHE.add(_balance, amount);
FHE.allowThis(_balance);
```

### 2. Missing `FHE.allow` for User Decryption

Even if the contract can access a handle, users need explicit permission to decrypt it. Without
`FHE.allow(handle, userAddress)`, user decryption requests will fail.

```solidity
// ❌ Wrong: user cannot decrypt their own balance
_balances[msg.sender] = newBalance;
FHE.allowThis(newBalance);

// ✅ Correct: user can decrypt
_balances[msg.sender] = newBalance;
FHE.allowThis(newBalance);
FHE.allow(newBalance, msg.sender);
```

### 3. Wrong Sender in Input Proof

Input proofs are cryptographically bound to the `(contractAddress, userAddress)` pair. If Alice creates an encrypted
input but Bob sends the transaction, `FHE.fromExternal` will revert.

```typescript
// ❌ Wrong: Alice creates, Bob submits
const encrypted = await fhevm.createEncryptedInput(contract, alice.address);
await contract.connect(bob).deposit(encrypted.handles[0], encrypted.inputProof);

// ✅ Correct: Alice creates and submits
const encrypted = await fhevm.createEncryptedInput(contract, alice.address);
await contract.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);
```

### 4. Expecting Plaintext from View Functions

View functions return **ciphertext handles**, not decrypted values. Decryption is a separate process that requires
permission and (for public decryption) proof verification.

```typescript
// ❌ Wrong expectation
const balance = await contract.getBalance(); // Returns 0xabc123... (a handle)

// ✅ Correct: decrypt separately
const handle = await contract.getBalance();
const balance = await fhevm.userDecryptEuint(FhevmType.euint32, handle, contract, signer);
```

### 5. Using Decrypted Values for Control Flow

When you branch or loop based on a decrypted value, you leak information through gas consumption and execution traces.
This is a fundamental side-channel vulnerability.

```solidity
// ❌ Wrong: leaks the decrypted value via gas/execution
for (uint i = 0; i < decryptedValue; i++) {
    // Each iteration leaks information
}

// ✅ Correct: use FHE.select for confidential branching
euint32 result = FHE.select(condition, valueIfTrue, valueIfFalse);
```

## Try It Yourself

The best way to understand anti-patterns is to experience them firsthand. The generator includes a runnable
anti-patterns example with deliberately broken code.

### Generate the Example

```bash
npm run create-example anti-patterns ./output/anti-patterns
cd ./output/anti-patterns
npm install
npm run compile
npm run test
```

## Deploy & Interact

{% tabs %} {% tab title="Localhost" %}

```bash
# Terminal 1: start a local FHEVM-ready node
npm run chain

# Terminal 2: deploy
npx hardhat --network localhost deploy --tags AntiPatterns

# Interact
npx hardhat --network localhost antipatterns:address # Print deployed BadPractices address
npx hardhat --network localhost antipatterns:set-my-secret --value 123 # Encrypt and store secret
npx hardhat --network localhost antipatterns:decrypt-my-secret # Decrypt secret (good path)
npx hardhat --network localhost antipatterns:bad-missing-allow-this --value 77 # Demonstrate missing allowThis failure
npx hardhat --network localhost antipatterns:bad-missing-allow-user --value 77 # Demonstrate missing allow(user) failure
npx hardhat --network localhost antipatterns:public-decrypt-demo # Public decrypt demo (good vs bad finalize)
npx hardhat --network localhost antipatterns:loop-demo --upper 8 # Loop side-channel demo
```

{% endtab %}

{% tab title="Sepolia" %}

```bash
# One-time setup
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

# Deploy
npx hardhat --network sepolia deploy --tags AntiPatterns

# Interact
npx hardhat --network sepolia antipatterns:address # Print deployed BadPractices address
npx hardhat --network sepolia antipatterns:set-my-secret --value 123 # Encrypt and store secret
npx hardhat --network sepolia antipatterns:decrypt-my-secret # Decrypt secret (good path)
npx hardhat --network sepolia antipatterns:bad-missing-allow-this --value 77 # Demonstrate missing allowThis failure
npx hardhat --network sepolia antipatterns:bad-missing-allow-user --value 77 # Demonstrate missing allow(user) failure
npx hardhat --network sepolia antipatterns:public-decrypt-demo # Public decrypt demo (good vs bad finalize)
npx hardhat --network sepolia antipatterns:loop-demo --upper 8 # Loop side-channel demo
```

{% endtab %} {% endtabs %}

## Quick Reference Table

| Symptom                              | Likely Cause             | Solution                                     |
| ------------------------------------ | ------------------------ | -------------------------------------------- |
| "Permission denied" on stored handle | Missing `allowThis`      | Add `FHE.allowThis(handle)` after FHE ops    |
| User decryption fails                | Missing `allow` for user | Add `FHE.allow(handle, userAddress)`         |
| `FHE.fromExternal` reverts           | Sender mismatch          | Ensure proof creator sends the transaction   |
| `FHE.fromExternal` reverts           | Wrong contract           | Create proof for the target contract address |
| View returns bytes32, not number     | Normal behavior          | Decrypt separately using fhevm SDK           |
| Gas varies with secret value         | Control flow leak        | Use `FHE.select` instead of if/for           |

## Related Concepts

Understanding these anti-patterns requires familiarity with FHEVM's core concepts:

- [Ciphertext Handles](../learn/handles/README.md) — What `euint32` actually stores
- [Permission System (ACL)](../learn/permissions/README.md) — How `allowThis` and `allow` work
- [Input Proofs](../learn/encryption/input-proofs.md) — Why proofs are bound to users
- [Decryption](../learn/decryption/README.md) — User decryption vs public decryption

---

**Start with:** [Permission Mistakes](permission-mistakes.md) — the most common source of bugs.
