# Access Control (Design B): ciphertext handles as capabilities

This chapter demonstrates a **production-leaning** access-control pattern for FHEVM:

- an on-chain encrypted value is a ciphertext **handle** (`euint32`, `ebool`, ...),
- permissions on that handle act like a **capability**: knowing the handle is not enough to decrypt/use it.

The example implements a safe call-chain pattern:

1. `CapabilityVault` stores **one encrypted secret per user**.
2. A trusted `CapabilityOperator` performs a computation **within the same transaction**.
3. Permissions are enforced via:
   - `FHE.allowThis(handle)` (contract persistent permission)
   - `FHE.allow(handle, user)` (user persistent permission for `userDecrypt`)
   - `FHE.allowTransient(handle, spender)` (same-tx call-chain permission)

{% hint style="warning" %} `allowTransient` is **not a sandbox**.

If you transiently authorize an operator, it can do anything it wants with the granted handle(s) **within that
transaction** (including composing further computations and re-authorizing other contracts).

Treat the operator as a **trusted component**: whitelist, version, and audit it. {% endhint %}

## Quickstart

### 1) Generate a standalone Hardhat repo

From this generator repo root:

```bash
npm run create-example access-control output/access-control
```

### 2) Compile + test + lint

Inside the generated repo:

```bash
cd output/access-control
npm install
npm run compile
npm run test
npm run lint
```

## Contract walkthrough

### Why both `allowThis` and `allow(user)`?

- `FHE.allowThis(handle)` gives the **contract** persistent permission to keep using the ciphertext across transactions.
  Forgetting it often leads to a confusing failure mode: the tx that produced the ciphertext succeeds, but later
  operations and/or decryption fail.
- `FHE.allow(handle, user)` gives the **user** permission to `userDecrypt`. Knowing the handle value is never
  sufficient.

### The safe call-chain pattern (Vault → Operator → Vault)

In `CapabilityVault.computeMySecretPlusOneViaOperator`:

1. Vault transiently authorizes the operator on the user's secret handle: `FHE.allowTransient(secret, operator)`
2. Vault calls the operator.
3. Operator checks it is allowed (`FHE.isAllowed`) and computes `out`.
4. Operator transiently authorizes the vault on `out`.
5. Vault persists permissions on `out` with `allowThis(out)` and grants the user with `allow(out, msg.sender)`.

This example also adds a guardrail:

> If the operator forgets to authorize the output handle back to the vault, the vault reverts with
> `OutputNotAllowedToVault`.

That turns a subtle permission failure into a stable, teachable error.

## Tests walkthrough (success + failure cases)

The test suite lives at:

- `src/access-control/test/CapabilityVault.ts`

It is designed to show both:

- ✅ what works,
- ❌ what fails (and why).

Covered cases:

- ✅ `setMySecret` grants `allowThis` + `allow(user)` (caller can `userDecrypt`).
- ✅ `computeMySecretPlusOneViaOperator` succeeds only when the same-tx transient call-chain is set up correctly.
- ❌ non-owner cannot call `registerOperator`.
- ❌ compute before `setMySecret` → `SecretNotSet`.
- ❌ operator not whitelisted → `OperatorNotWhitelisted`.
- ❌ missing transient authorization on input → operator reverts `NotAllowed`.
- ❌ transient authorization granted to the wrong address → operator reverts `NotAllowed`.
- ❌ transient permissions do not persist across transactions.
- ❌ different user cannot `userDecrypt` even if they know the handle.
- ❌ forgetting `allowThis` on an output: tx can succeed, but later `userDecrypt` fails.
- ❌ operator forgets to authorize output back to the vault → `OutputNotAllowedToVault`.

## Hardhat tasks (CLI)

Deploy first:

```bash
npx hardhat --network anvil deploy --tags AccessControl
```

Then try:

```bash
npx hardhat --network anvil access-control:address

npx hardhat --network anvil access-control:set-secret --value 123
npx hardhat --network anvil access-control:get-secret

npx hardhat --network anvil access-control:compute-plus-one
npx hardhat --network anvil access-control:get-last-result
```

## Troubleshooting

- **"I can read the handle but can't decrypt"**: you likely forgot `FHE.allow(handle, user)`.
- **"Tx succeeded but later decrypt failed"**: you likely forgot `FHE.allowThis(handle)` on an output.
- **"Operator NotAllowed"**: you likely forgot `allowTransient` on the input handle, or granted it to the wrong address.
- **"Transient doesn't work in the next tx"**: expected. `allowTransient` only lasts for the current transaction.
