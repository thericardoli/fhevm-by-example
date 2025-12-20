## Access control: ciphertext handles as capabilities

This example demonstrates a **production-leaning** way to think about FHEVM permissions:

- An encrypted value on-chain is represented by a ciphertext **handle** (`euint32`, `ebool`, ...).
- Whoever is allowed to use/decrypt that handle effectively owns a **capability**.

In this design:

- `CapabilityVault` stores one encrypted secret per user.
- A trusted `CapabilityOperator` performs a computation in the **same transaction**.
- Access is enforced through a combination of:
  - `FHE.allowThis(handle)` (persistent contract permission)
  - `FHE.allow(handle, user)` (persistent user permission)
  - `FHE.allowTransient(handle, spender)` (same-tx permission for call chains)

### Threat model (important)

- `allowTransient` is **not** a sandbox. If you transiently authorize an operator, it can do anything it wants **within
  that transaction** with the handles you granted.
- Therefore the operator must be a **trusted component** (whitelisted, versioned, audited).

### The safe call-chain pattern

1. The vault transiently authorizes the operator on the user secret handle.
2. The operator verifies it is allowed (`FHE.isAllowed`) and computes an output handle.
3. The operator transiently authorizes the vault on the output handle.
4. The vault persists the output handle with `allowThis` and grants user permission with `allow`.

### Common pitfalls shown by tests

- Calling an operator without transient authorization.
- Transiently authorizing the wrong address.
- Forgetting `allowThis` on outputs (transaction succeeds, but `userDecrypt` fails).
