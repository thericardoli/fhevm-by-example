# 6. How to Run Tests and Tasks

This repository is an **example generator**. To run tests and tasks, you first generate a standalone repository.

## Generate the Anti-Patterns Example

From the generator repo root:

```bash
npm run create-example anti-patterns output/anti-patterns
```

## Install, Compile, and Test

```bash
cd output/anti-patterns
npm install
npm run compile
npm run test
npm run lint
```

The test file `test/BadPractices.ts` contains all the anti-pattern demonstrations covered in this guide.

---

## Hardhat Tasks Reference

After deploying the contract, you can interact with it using Hardhat tasks.

### Deploy the Contract

```bash
npx hardhat deploy --network anvil --tags BadPractices
```

### Query Contract Address

```bash
npx hardhat --network anvil antipatterns:address
```

---

## Task: Set and Decrypt Your Secret

This demonstrates the **correct** flow: setting a secret with proper permissions and decrypting it.

```bash
# Set a secret value (encrypts client-side, submits to contract)
npx hardhat --network anvil antipatterns:set-my-secret --value 123

# Decrypt your secret (user decrypt flow)
npx hardhat --network anvil antipatterns:decrypt-my-secret
```

**Expected output:**

```
Encrypted handle: 0x...
Clear value     : 123
```

---

## Task: Demonstrate ACL Permission Errors

These tasks show what happens when you forget `allowThis` or `allow(user)`.

### Missing `allowThis`

```bash
npx hardhat --network anvil antipatterns:bad-missing-allow-this --value 77
```

**Expected output:**

```
Wait for tx:0x...
Output handle: 0x...
Expected failure when user-decrypting (missing allowThis).
Error: ...
```

The transaction succeeds, but decryption fails because the contract wasn't authorized.

### Missing `allow(user)`

```bash
npx hardhat --network anvil antipatterns:bad-missing-allow-user --value 55
```

**Expected output:**

```
Wait for tx:0x...
Output handle: 0x...
Expected failure when user-decrypting (missing allow(user)).
Error: ...
```

The transaction succeeds, but decryption fails because the user wasn't authorized.

---

## Task: Public Decrypt Demo

Demonstrates both correct proof verification and the vulnerability of skipping it.

```bash
npx hardhat --network anvil antipatterns:public-decrypt-demo
```

**Expected output:**

```
Public bool handle: 0x...
Relayer clear value: true
On-chain lastRevealedBool: true
On-chain lastBranch      : 1
After BAD finalize (no proof check), lastRevealedBool: false
```

Notice how:

1. The **good** finalize correctly processes the real value (`true`)
2. The **bad** finalize accepts a **forged** value (`false`)—this is the vulnerability

---

## Task: Loop Anti-Pattern Demo

Demonstrates how plaintext-dependent loops leak information.

```bash
npx hardhat --network anvil antipatterns:loop-demo --upper 8
```

{% hint style="info" %} The `--upper` argument must be a power of two (e.g., 8, 16, 32) due to mock RNG constraints.
{% endhint %}

**Expected output:**

```
Loop secret handle: 0x...
Relayer clear value: 5
On-chain lastLoopIters: 5
```

The `lastLoopIters` value **equals the secret**—demonstrating the information leak.

---

## Tasks Summary

| Task                                  | Description                                                  | Arguments              |
| ------------------------------------- | ------------------------------------------------------------ | ---------------------- |
| `antipatterns:address`                | Print the deployed contract address                          | `--address` (optional) |
| `antipatterns:set-my-secret`          | Set a secret with correct permissions                        | `--value` (required)   |
| `antipatterns:decrypt-my-secret`      | Decrypt your secret via user decrypt                         | —                      |
| `antipatterns:bad-missing-allow-this` | Demo: transaction succeeds but decrypt fails (no allowThis)  | `--value` (required)   |
| `antipatterns:bad-missing-allow-user` | Demo: transaction succeeds but decrypt fails (no allow user) | `--value` (required)   |
| `antipatterns:public-decrypt-demo`    | Demo: good vs bad public decrypt finalization                | —                      |
| `antipatterns:loop-demo`              | Demo: loop iteration count leaks plaintext                   | `--upper` (default: 8) |

---

## Running Individual Tests

To run a specific test:

```bash
npx hardhat test --grep "badView"
npx hardhat test --grep "missingAllowThis"
npx hardhat test --grep "crossUserDecrypt"
npx hardhat test --grep "public encrypted state"
npx hardhat test --grep "unverified public decrypt"
npx hardhat test --grep "loop depending"
```

{% hint style="warning" %} **Next:** Use the security checklist to audit your own FHE contracts. See
[Chapter 7: Security Checklist](07-checklist.md). {% endhint %}
