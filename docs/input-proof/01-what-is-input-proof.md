# 1. What is an Input Proof?

When a user sends encrypted data to an FHEVM smart contract, the contract must be able to answer a basic question:

> “Is this ciphertext a _valid_ encryption created by the _right user_ for _this contract_?”

An **Input Proof** is a (zero-knowledge) proof generated alongside the encrypted input that lets the chain verify
exactly that.

## Why do we need it?

In FHEVM, encrypted values are represented on-chain as **handles** (think: `bytes32` identifiers pointing to encrypted
payloads managed by the FHEVM runtime).

If contracts blindly accepted arbitrary handles, attackers could:

- submit handles they are **not allowed** to use,
- replay inputs bound to a **different contract**,
- or mix ciphertexts from different encryption sessions in a way that breaks correctness or permissions.

So, the contract imports external ciphertexts using:

```solidity
euint32 x = FHE.fromExternal(externalX, inputProof);
```

The proof is how the runtime checks that the ciphertexts:

- were created for **`address(this)`** (this contract), and
- were created for **`msg.sender`** (this transaction sender), and
- match the **set of handles** expected by that proof.

{% hint style="warning" %}
Input Proofs are about **validating encrypted inputs**.

They are different from **decryption proofs**, which are used when you want to reveal clear values on-chain.
{% endhint %}

## How you generate it (Hardhat plugin mental model)

The Hardhat plugin exposes a simple workflow:

1. Create an encryption session bound to `(contractAddress, userAddress)`.
2. Add values to encrypt (e.g. `add32(...)`).
3. Call `encrypt()` once.

That returns:

- `handles[]`: one handle per encrypted value (ordered), and
- `inputProof`: one proof covering that exact ordered list.

Example:

```ts
const enc = await hre.fhevm.createEncryptedInput(contractAddress, user.address).add32(10).add32(32).encrypt();

// enc.handles[0] -> ciphertext handle for 10
// enc.handles[1] -> ciphertext handle for 32
// enc.inputProof  -> proof that binds BOTH handles to (contractAddress, user)
```

This is why a common best practice is:

- if your contract function needs multiple external encrypted parameters, **encrypt them together** so you can pass one
  `inputProof`.
