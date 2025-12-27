# FHE Overview

FHEVM lets contracts store and compute on encrypted values. The key idea is that contracts operate on ciphertexts, and
the plaintext is never revealed on-chain unless you intentionally use **public decryption**.

## Mental model

1. **Encrypted types are handles**
   - `euint32`, `ebool`, … are _not_ numbers/bools.
   - They are 32-byte handles that point to ciphertext stored/managed by the FHE backend.
2. **Operations return new handles**
   - `FHE.add(a, b)` returns a brand-new handle.
   - Handles are immutable references; you replace state with the new handle.
3. **Permissions are explicit**
   - New handles start with only ephemeral permissions.
   - To keep using a handle later, the contract must call `FHE.allowThis(handle)`.
   - To let a user decrypt, the contract must call `FHE.allow(handle, user)`.
4. **Inputs are proof-bound**
   - Users typically send encrypted inputs via `FHE.fromExternal(handle, proof)`.
   - The proof is coprocessor-signed and binds ciphertext handles to an intended
     `(contractAddress, msg.sender, chainId)` context, preventing forwarding/substitution to different
     senders/contracts/chains.
   - The proof does **not** provide “one-time use” semantics by itself; add application-layer replay protection if
     needed.

## Recommended learning order

- [FHE Counter](fhe-counter.md) (encrypted state + input proofs + permissions)
- [FHE Add](fhe-add.md) (operations produce new handles; caller doesn’t need input permissions)
- [FHE Select](fhe-select.md) (`FHE.select` for encrypted branching)
