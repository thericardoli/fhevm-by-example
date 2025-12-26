# FHE Counter

> Your first FHEVM contract: an encrypted counter demonstrating input proofs and the permission system.

{% hint style="info" %}
**Concepts covered:** `euint32`, `FHE.fromExternal`, `FHE.add`, `FHE.sub`, `FHE.allowThis`, `FHE.allow`
{% endhint %}

## Overview

<!-- TODO: Add detailed content -->

This example demonstrates:
- Encrypted state variables
- Input proof verification
- FHE arithmetic operations
- Permission management

## Contract

{% code title="contracts/FHECounter.sol" %}
```solidity
// TODO: Add contract code
```
{% endcode %}

## Test

{% code title="test/FHECounter.ts" %}
```typescript
// TODO: Add test code
```
{% endcode %}

## Deploy & Interact

{% tabs %}
{% tab title="Localhost" %}
```bash
npm run chain
npx hardhat --network localhost deploy
npx hardhat --network localhost task:increment --value 5
```
{% endtab %}

{% tab title="Sepolia" %}
```bash
npx hardhat vars set MNEMONIC
npx hardhat vars set INFURA_API_KEY
npx hardhat --network sepolia deploy
```
{% endtab %}
{% endtabs %}

## Key Concepts

<!-- TODO: Add detailed explanations -->

---

**Next:** [FHE Add](fhe-add.md)
