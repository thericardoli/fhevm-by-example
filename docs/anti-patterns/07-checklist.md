# 7. FHE Contract Security Checklist

Use this checklist when writing or reviewing FHE contracts. Each item corresponds to an anti-pattern covered in this
guide.

---

## View Functions and State Reads

- [ ] **I understand that `euint*` / `ebool` return values are handles, not plaintext**
  - A `view` returning `euint32` gives you a 32-byte reference, not the decrypted value
  - See [Chapter 1: Ciphertext Handles in Views](01-ciphertext-handles-in-views.md)

- [ ] **I've evaluated whether my handle-returning functions could be misused**
  - Who can call these functions?
  - Should access be restricted to specific users?

---

## ACL Permissions

- [ ] **Every output ciphertext has both `allowThis(out)` AND `allow(out, user)`**
  - `allowThis()` — authorizes the contract to operate on the ciphertext
  - `allow(user)` — authorizes the user to decrypt
  - Both are required for user decryption to work
  - See [Chapter 2: ACL Permission Mistakes](02-acl-mistakes.md)

- [ ] **Cross-contract ciphertext passing uses appropriate permissions**
  - `FHE.allow(out, targetContract)` — permanent permission to another contract
  - `FHE.allowTransient(out, targetContract)` — same-transaction permission only

---

## Input Proofs

- [ ] **I ensure `FHE.fromExternal(x, proof)` is called by the proof's bound sender**
  - The proof is cryptographically bound to `(contractAddress, userAddress)`
  - A different `msg.sender` will cause the transaction to revert
  - See [Chapter 3: Cross-User Proof Binding](03-cross-user-proof-binding.md)

- [ ] **I don't treat `(handle, proof)` as reusable parameters**
  - Each encrypted input is bound to a specific user and contract
  - Delegation requires explicit authorization design, not proof passing

---

## State Variable Visibility

- [ ] **Encrypted state variables are `private` or `internal`, not `public`**
  - `public` auto-generates a getter that anyone can call
  - Even though ACL protects decryption, public handles expand your attack surface
  - See [Chapter 4: Public State and Surface Area](04-public-state-and-surface-area.md)

- [ ] **Handle exposure is controlled through explicit, access-controlled functions**
  - Only return handles to users who should have them
  - Consider adding `require(msg.sender == user)` checks

---

## Public Decryption

- [ ] **I ALWAYS call `FHE.checkSignatures()` when processing public decrypt results**
  - Without verification, anyone can submit fake plaintext values
  - See [Chapter 5: Public Decrypt Pitfalls](05-public-decrypt-pitfalls.md)

- [ ] **I've audited where decrypted plaintext is used**
  - Storing in public state? (intentional or leak?)
  - Emitting in events? (intentional or leak?)
  - Used in branch conditions? (may create observable side effects)
  - Used in loop bounds? (gas consumption reveals the value)

- [ ] **I prefer `FHE.select()` over decrypting and branching**
  - Keeping operations in the encrypted domain avoids information leakage
  - Example: `euint32 result = FHE.select(condition, valueIfTrue, valueIfFalse)`

---

## Quick Reference Table

| Category         | Requirement                                                           | Chapter |
| ---------------- | --------------------------------------------------------------------- | ------- |
| Views            | Understand that returns are handles, not plaintext                    | 1       |
| ACL              | Use both `allowThis()` AND `allow(user)` for user-decryptable outputs | 2       |
| Input Proofs     | Only the bound sender can submit an encrypted input                   | 3       |
| State Visibility | Keep encrypted state `private`/`internal`                             | 4       |
| Public Decrypt   | Always verify proofs with `checkSignatures()`                         | 5       |
| Public Decrypt   | Audit plaintext usage for unintended leakage                          | 5       |

---

## Before Deployment

1. Run all tests: `npm run test`
2. Run linting: `npm run lint`
3. Review each item in this checklist
4. Consider a security audit for production contracts

{% hint style="success" %} **Congratulations!** You've completed the FHE Anti-Patterns guide. For more examples, see the
[main documentation](../README.md). {% endhint %}
