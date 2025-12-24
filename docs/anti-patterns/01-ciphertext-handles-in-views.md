# 1. Ciphertext Handles in Views: The Plaintext Misconception

## The Misconception

Many developers treat FHE contracts like an "encrypted database on-chain" and intuitively write:

> "I'll create a `view` function that returns `encryptedValue`, and the frontend will get the plaintext."

**This is fundamentally wrong in FHEVM.**

## What You Actually Get from the Chain

In the `@fhevm/solidity` interface, encrypted types like `euint32` and `ebool` are **ciphertext handles**—essentially
`bytes32` references to encrypted data.

When a `view` returns `euint32`, you get:

- A **ciphertext reference** (handle), not plaintext
- Whether you can decrypt this handle depends on ACL permissions (see [Chapter 2](02-acl-mistakes.md))

## The Anti-Pattern Code

```solidity
function badView() external view returns (euint32) {
  return _secretOf[msg.sender];
}
```

This is called `badView` not because "returning `euint32` is illegal", but because **treating it as plaintext is the
wrong mental model**.

## Test: Proving It's Not Plaintext

The test `badView: view returns a ciphertext handle (only authorized user can decrypt)` demonstrates:

1. Alice correctly sets her secret (both contract and Alice are authorized)
2. Bob can read the **same handle**, but his `userDecrypt` attempt fails

```typescript
it("badView: view returns a ciphertext handle (only authorized user can decrypt)", async function () {
  const { contract, contractAddress } = await deployFixture();
  const clear = 123;

  // Alice sets her secret with correct permissions
  const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();
  await contract.connect(signers.alice).setMySecret(enc.handles[0], enc.inputProof);

  // Alice reads the handle
  const handle = await contract.connect(signers.alice).badView();

  // Alice CAN decrypt (she has permission)
  const aliceClear = await fhevm.userDecryptEuint(FhevmType.euint32, handle, contractAddress, signers.alice);
  expect(aliceClear).to.eq(clear); // ✓ Works

  // Bob CANNOT decrypt (no permission)
  let failed = false;
  try {
    await fhevm.userDecryptEuint(FhevmType.euint32, handle, contractAddress, signers.bob);
  } catch {
    failed = true;
  }
  expect(failed).to.eq(true); // ✓ Fails as expected
});
```

## The Correct Mental Model

```text
┌─────────────────────────────────────────────────────────────────┐
│ On-Chain Storage                                                │
│                                                                 │
│   _secretOf[alice] = 0xabc123...  ← This is a HANDLE            │
│                                     (32-byte reference)         │
│                                                                 │
│   The actual ciphertext lives in the FHE coprocessor,           │
│   NOT in contract storage.                                      │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ Decryption Options                                              │
│                                                                 │
│   Option 1: User Decrypt                                        │
│   - Requires ACL: allowThis() + allow(user)                     │
│   - Only authorized user sees plaintext                         │
│                                                                 │
│   Option 2: Public Decrypt                                      │
│   - Requires: makePubliclyDecryptable()                         │
│   - Anyone can see plaintext (intentional reveal)               │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Key Points

| What you might think                    | What actually happens                              |
| --------------------------------------- | -------------------------------------------------- |
| `view` returns plaintext                | `view` returns a handle (reference)                |
| Anyone reading the handle gets the data | Handle is useless without ACL permission           |
| The contract "decrypts" on read         | Decryption is a separate, permission-gated process |

## Why This Matters

If you design your frontend expecting `badView()` to return plaintext:

1. Your UI will display garbage (a hex string like `0xabc123...`)
2. You'll need to add a user decryption flow
3. Your security model may be fundamentally broken

{% hint style="warning" %}
**Next:** The most common and subtle bug is forgetting permissions. See
[Chapter 2: ACL Permission Mistakes](02-acl-mistakes.md).
{% endhint %}
