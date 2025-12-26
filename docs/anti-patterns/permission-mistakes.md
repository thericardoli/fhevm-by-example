# Permission Mistakes

Common errors related to FHEVM's permission system.

## Mistake 1: Forgetting `FHE.allowThis`

{% tabs %}
{% tab title="❌ Wrong" %}
```solidity
function deposit(externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    _balance = FHE.add(_balance, value);
    // Missing FHE.allowThis(_balance)!
}
```
{% endtab %}

{% tab title="✅ Correct" %}
```solidity
function deposit(externalEuint32 amount, bytes calldata proof) external {
    euint32 value = FHE.fromExternal(amount, proof);
    _balance = FHE.add(_balance, value);
    FHE.allowThis(_balance);  // Contract can use this later
    FHE.allow(_balance, msg.sender);
}
```
{% endtab %}
{% endtabs %}

**Why it fails:** New handles from FHE operations only have ephemeral permission. Without `allowThis`, the contract can't access the value in future transactions.

## Mistake 2: Granting Permission to Wrong Address

{% tabs %}
{% tab title="❌ Wrong" %}
```solidity
function transfer(address to, euint32 amount) external {
    _balances[to] = FHE.add(_balances[to], amount);
    FHE.allowThis(_balances[to]);
    FHE.allow(_balances[to], msg.sender);  // Wrong! Should be `to`
}
```
{% endtab %}

{% tab title="✅ Correct" %}
```solidity
function transfer(address to, euint32 amount) external {
    _balances[to] = FHE.add(_balances[to], amount);
    FHE.allowThis(_balances[to]);
    FHE.allow(_balances[to], to);  // Receiver can decrypt
}
```
{% endtab %}
{% endtabs %}

**Why it fails:** The receiver needs permission to decrypt their own balance.

## Mistake 3: Not Updating Permissions After Every Operation

<!-- TODO: Add more examples -->

---

**Next:** [Input Proof Mistakes](input-proof-mistakes.md)
