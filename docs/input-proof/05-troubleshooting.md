# 5. Troubleshooting & common pitfalls

## “It reverts, but I don’t know why”

When `FHE.fromExternal(...)` fails, it usually means one of these is wrong:

1. **Wrong sender**: the proof was generated for Alice, but Bob sent the transaction.
2. **Wrong contract address**: the proof was generated for contract A, but you called contract B.
3. **Wrong proof coverage**: you used a proof that does not include the handle you are importing.
4. **Missing proof**: you passed empty bytes.

The test suite in this example demonstrates all 4.

## “My computation works but user decryption fails”

This is almost always missing permissions.

For user decryption, the ciphertext must be authorized for the user:

```solidity
FHE.allow(out, msg.sender);
```

Most examples also keep `allowThis(out)` so the contract can store/use it.

## “Should I use one proof or two proofs?”

In the Hardhat plugin workflow, one `encrypt()` produces:

- many `handles[]`,
- one `inputProof` covering the whole set.

So for multi-parameter functions, prefer encrypting all parameters in one session and passing one proof.

If you encrypt parameters in multiple sessions, you will have multiple proofs, and you must keep their handles aligned
with the correct proof.

## “Why does the test refuse to run on Sepolia?”

These tests assert:

```ts
if (!hre.fhevm.isMock) throw new Error(...)
```

Because the mock environment gives fast and deterministic feedback for teaching purposes.

For a real-network flow, you typically:

- deploy to Sepolia,
- use the CLI tasks or a frontend with the relayer SDK,
- and accept slower execution.

## Input Proof vs Decryption Proof (quick mental model)

- **Input proof**: produced when encrypting inputs locally; used by `FHE.fromExternal` to validate encrypted inputs.
- **Decryption proof**: produced by KMS/relayer when revealing clear values; used by `FHE.checkSignatures` (or similar)
  to validate a decryption.
