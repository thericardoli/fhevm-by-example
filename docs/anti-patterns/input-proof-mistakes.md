# Input Proof Mistakes

Common errors when handling encrypted inputs.

## Mistake 1: Sender Mismatch

{% tabs %}
{% tab title="❌ Wrong" %}
```typescript
// Alice creates the encrypted input
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, alice.address)
  .add32(100)
  .encrypt();

// Bob tries to use it - REVERTS!
await contract.connect(bob).deposit(encrypted.handles[0], encrypted.inputProof);
```
{% endtab %}

{% tab title="✅ Correct" %}
```typescript
// Alice creates the encrypted input
const encrypted = await fhevm
  .createEncryptedInput(contractAddress, alice.address)
  .add32(100)
  .encrypt();

// Alice uses it
await contract.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);
```
{% endtab %}
{% endtabs %}

**Why it fails:** Input proofs are bound to the user address. Only that user can submit the transaction.

## Mistake 2: Contract Address Mismatch

{% tabs %}
{% tab title="❌ Wrong" %}
```typescript
// Encrypted for ContractA
const encrypted = await fhevm
  .createEncryptedInput(contractA.address, alice.address)
  .add32(100)
  .encrypt();

// Used with ContractB - REVERTS!
await contractB.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);
```
{% endtab %}

{% tab title="✅ Correct" %}
```typescript
// Encrypted for ContractB
const encrypted = await fhevm
  .createEncryptedInput(contractB.address, alice.address)
  .add32(100)
  .encrypt();

// Used with ContractB
await contractB.connect(alice).deposit(encrypted.handles[0], encrypted.inputProof);
```
{% endtab %}
{% endtabs %}

**Why it fails:** Input proofs are bound to the contract address. You need a new encrypted input for each contract.

---

**Next:** [View Function Mistakes](view-function-mistakes.md)
