# 2. Contract walkthrough (ProofVerifier)

Our teaching contract is intentionally small:

- it imports 2 encrypted inputs (`a`, `b`) using `FHE.fromExternal`,
- adds them homomorphically,
- stores the encrypted result so the caller can decrypt it.

## The contract

The Solidity source lives at:

- `src/input-proofs/contracts/ProofVerifier.sol`

Key parts:

### 1) Reject empty proofs early

```solidity
error MissingInputProof();

function verifyAddition(..., bytes calldata inputProof) external {
  if (inputProof.length == 0) revert MissingInputProof();
  ...
}
```

Why do this instead of “let `FHE.fromExternal` revert”?

- It makes the failure **predictable and testable** (`revertedWithCustomError`).
- It teaches beginners that proofs are not optional.

### 2) Import ciphertexts with `FHE.fromExternal`

```solidity
euint32 aa = FHE.fromExternal(a, inputProof);
euint32 bb = FHE.fromExternal(b, inputProof);
```

This is the core moment: if the proof is wrong, the transaction **reverts**.

What can be “wrong”?

- proof is for a different `msg.sender`,
- proof is for a different `address(this)`,
- proof does not include the handle you’re trying to import.

### 3) Compute without decrypting

```solidity
euint32 sum = FHE.add(aa, bb);
```

The chain never sees the clear values of `a` or `b`.

### 4) Make the result decryptable by the user

```solidity
FHE.allowThis(sum);
FHE.allow(sum, msg.sender);
```

Why both?

- `allowThis` lets the contract keep using/storing the ciphertext handle.
- `allow(sum, msg.sender)` lets the caller request **user decryption** off-chain.

If you forget the second line, your test might compute the sum successfully but **fail to decrypt** it.

### 5) Persist in state so tests (and users) can read it later

```solidity
_lastSumOf[msg.sender] = sum;
```

Storing the ciphertext in state is the simplest way to make it accessible for:

- tests (`getMyLastSum()` then user-decrypt),
- CLI tasks (`task:decrypt-last-sum`).
