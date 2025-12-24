# Input Proofs: why `FHE.fromExternal` needs proofs

This chapter is a hands-on tutorial about **Input Proofs** in FHEVM.

You will learn:

- what an Input Proof is and what it protects against,
- how to generate `(handles, inputProof)` locally with the Hardhat plugin,
- how to import ciphertexts on-chain with `FHE.fromExternal`,
- how and why things fail when the proof is missing, mismatched, or bound to a different sender/contract.

{% hint style="info" %}
This tutorial focuses on **Input Proofs** (proofs attached to encrypted inputs).

Do not confuse them with **Decryption Proofs** (KMS/relayer proofs used when you reveal clear values on-chain).
{% endhint %}

## Where the code lives

- Example template sources (this repo):
  - `src/input-proofs/contracts/ProofVerifier.sol`
  - `src/input-proofs/test/InputProofs.ts`
  - `src/input-proofs/tasks/InputProofs.ts`

## Quickstart

### 1) Generate a standalone Hardhat repo

From this generator repo root:

```bash
npm run create-example input-proofs
```

This creates something like:

```text
output/fhevm-example-input-proofs/
```

### 2) Compile + test + lint

Inside the generated repo:

```bash
npm install
npm run compile
npm run test
npm run lint
```

### 3) Try the tasks (optional)

```bash
npx hardhat deploy --tags InputProofs

npx hardhat task:verify-addition --a 10 --b 32
npx hardhat task:decrypt-last-sum
```

## Next

Proceed in order:

1. [What is an Input Proof?](01-what-is-input-proof.md)
2. [Contract walkthrough](02-contract-walkthrough.md)
3. [Tests walkthrough](03-tests-walkthrough.md)
4. [Hardhat tasks walkthrough](04-tasks-walkthrough.md)
5. [Troubleshooting](05-troubleshooting.md)
