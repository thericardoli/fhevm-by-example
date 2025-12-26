# Confidential Vesting

> Linear vesting for ERC7984-style confidential tokens, keeping allocation and released amounts encrypted.

{% hint style="info" %}
**Concepts covered:** encrypted arithmetic, vesting schedules, ACL (who can decrypt which ciphertexts).
{% endhint %}

## Why this example exists

Vesting schedules are often public, but the **allocation size** (and release amounts over time) can be sensitive:

- employee compensation,
- token grants for partners,
- private allocations in protocols.

This example keeps the amounts confidential while still enforcing standard linear vesting.

## High-level flow

1. Deploy a confidential token (`ExampleERC7984Token`) and the vesting wallet (`ConfidentialVestingWallet`).
2. Fund the vesting wallet with confidential tokens (mint or transfer).
3. Initialize the encrypted total allocation with an input proof.
4. Anyone can call `release()`, which computes the current vested amount on ciphertexts and transfers to the beneficiary.

{% hint style="warning" %}
**Funding is required.**

The vesting wallet can only release what it holds. Allocation and funding are separate steps in this example.
{% endhint %}

## Key contract mechanics

{% code title="contracts/ConfidentialVestingWallet.sol" lineNumbers="true" %}
```solidity
// releasable = max(vested - released, 0)
euint64 vested = _vestedAmount();
ebool ok = FHE.le(_released, vested);
euint64 releasable = FHE.select(ok, FHE.sub(vested, _released), FHE.asEuint64(0));

_released = FHE.add(_released, releasable);
FHE.allowThis(_released);
FHE.allow(_released, _beneficiary);
```
{% endcode %}

The contract allows the beneficiary to decrypt:

- the encrypted total allocation
- the encrypted released amount

but **contract-owned token balances are not user-decryptable** (there is no private key for a contract address).

## Deploy

{% tabs %}
{% tab title="Localhost" %}
```bash
npm run chain
npx hardhat --network localhost deploy --tags ConfidentialVesting
```
{% endtab %}

{% tab title="Sepolia" %}
```bash
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY

npx hardhat --network sepolia deploy --tags ConfidentialVesting
```
{% endtab %}
{% endtabs %}

## Interact (tasks)

```bash
npx hardhat --network localhost vesting:address

# This task mints tokens to the vesting wallet and initializes the encrypted allocation
npx hardhat --network localhost vesting:initialize --amount 100

npx hardhat --network localhost vesting:status
npx hardhat --network localhost vesting:release
npx hardhat --network localhost vesting:beneficiary-balance
```

## Anti-patterns & pitfalls

- **Allocating without funding**: releases will transfer 0 if the wallet has no balance.
- **Trying to decrypt a contract balance**: show the ciphertext handle instead, or implement explicit public reveal logic.

## Next steps

- [ERC7984 Basic](erc7984-basic.md)
- [Permission System (ACL)](../learn/permissions/README.md)
- [Decryption](../learn/decryption/README.md)

