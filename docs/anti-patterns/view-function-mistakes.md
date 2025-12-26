# View Function Mistakes

Common errors when using view functions with encrypted values.

## Mistake 1: Expecting Decryption in View Functions

{% tabs %}
{% tab title="❌ Wrong Expectation" %}
```solidity
// This returns a HANDLE, not a decrypted value!
function getBalance() external view returns (euint32) {
    return _balances[msg.sender];
}
```

```typescript
// This won't give you the plaintext!
const balance = await contract.getBalance();
console.log(balance);  // 0xabc123... (a handle, not a number)
```
{% endtab %}

{% tab title="✅ Correct Usage" %}
```solidity
function getBalance() external view returns (euint32) {
    return _balances[msg.sender];
}
```

```typescript
// Get the handle first
const encryptedBalance = await contract.getBalance();

// Then decrypt off-chain
const balance = await fhevm.userDecryptEuint(
    FhevmType.euint32,
    encryptedBalance,
    contractAddress,
    signer
);
console.log(balance);  // 100n (the actual value)
```
{% endtab %}
{% endtabs %}

**Why it matters:** View functions can only return handles. Decryption requires a separate step.

## Mistake 2: Trying to Decrypt in a View Function

```solidity
// ❌ This is NOT possible!
function getDecryptedBalance() external view returns (uint32) {
    // You CANNOT decrypt inside a view function
    // Decryption requires a transaction or off-chain process
}
```

**Why it fails:** Decryption is not a pure computation - it requires interaction with the FHE backend.

---

**Next:** [Deployment Overview](../deployment/README.md)
