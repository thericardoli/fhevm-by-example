# 3. Tests walkthrough (success + failure cases)

The test suite lives at:

- `src/input-proofs/test/InputProofs.ts`

It is designed to teach _why_ input proofs exist by showing both:

- ✅ what works,
- ❌ what fails (and why).

{% hint style="info" %}
These tests are meant to run in the **mock FHEVM Hardhat environment**
(`hre.fhevm.isMock === true`).

They are not intended to run directly on Sepolia as-is.
{% endhint %}

## Test 1 (✅): correct proof → correct sum

We encrypt both values in the **same encryption session**:

```ts
const enc = await fhevm.createEncryptedInput(contractAddress, alice.address).add32(10).add32(32).encrypt();
```

Then we call the contract using **the same signer** (`alice`) that was bound into the proof:

```ts
await contract.connect(alice).verifyAddition(enc.handles[0], enc.handles[1], enc.inputProof);
```

Finally we read the stored ciphertext and user-decrypt it:

```ts
const encryptedSum = await contract.connect(alice).getMyLastSum();
const clearSum = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedSum, contractAddress, alice);
expect(clearSum).to.equal(42);
```

## Test 2 (❌): missing proof

If you pass `"0x"` as the proof, the contract rejects immediately:

```ts
await expect(contract.connect(alice).verifyAddition(..., "0x"))
  .to.be.revertedWithCustomError(contract, "MissingInputProof");
```

This is a teaching choice: we want a stable, explicit failure mode.

## Test 3 (❌): proof does not include all handles

We encrypt `a` and `b` in two separate sessions:

```ts
const encA = await fhevm.createEncryptedInput(contractAddress, alice.address).add32(7).encrypt();
const encB = await fhevm.createEncryptedInput(contractAddress, alice.address).add32(8).encrypt();
```

Each `encrypt()` returns a proof that covers **only** the handles in that session.

So this must fail:

```ts
await expect(contract.connect(alice).verifyAddition(encA.handles[0], encB.handles[0], encA.inputProof)).to.be.reverted;
```

The important lesson:

> One proof cannot be reused for handles it did not cover.

## Test 4 (❌): proof is bound to `msg.sender`

Alice generates `(handles, proof)`, but Bob tries to send the transaction:

```ts
await expect(contract.connect(bob).verifyAddition(enc.handles[0], enc.handles[1], enc.inputProof)).to.be.reverted;
```

Lesson:

> A ciphertext can be valid _and still_ be unusable if the caller is not the bound user.

## Test 5 (❌): proof is bound to `address(this)`

We deploy two contracts A and B.

We bind encryption to contract A’s address, then try to submit to contract B:

```ts
const enc = await fhevm.createEncryptedInput(contractA, alice.address).add32(1).add32(1).encrypt();
await expect(contractB.connect(alice).verifyAddition(enc.handles[0], enc.handles[1], enc.inputProof)).to.be.reverted;
```

Lesson:

> Proofs are not “generic”; they are specific to the contract instance.
