# Input Proofs: why `FHE.fromExternal` needs proofs

A hands-on tutorial: what input proofs protect, how to generate them, and how failures look in practice.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example input-proofs output/input-proofs
```

Then inside the generated repo:

```bash
cd output/input-proofs
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## Overview

When a user sends encrypted inputs to an FHEVM smart contract, the contract must answer:

> “Is this ciphertext a valid encryption created by the right user for this contract?”

**Input proofs** are the mechanism that enforces this binding when importing ciphertexts via:

```solidity
euint32 x = FHE.fromExternal(externalX, inputProof);
```

## What You'll Learn

- what an input proof is and what it protects against
- how `(handles[], inputProof)` are produced by the Hardhat plugin
- why `FHE.fromExternal` reverts for wrong sender / wrong contract / wrong handle set

{% hint style="info" %}
Input Proofs validate **encrypted inputs**.
Do not confuse them with **decryption proofs** used when revealing clear values on-chain.
{% endhint %}

## Where the Code Lives

- `src/input-proofs/contracts/ProofVerifier.sol`
- `src/input-proofs/test/InputProofs.ts`
- `src/input-proofs/tasks/InputProofs.ts`

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="ProofVerifier.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @custom:chapter input-proofs
 */
/// @title ProofVerifier
/// @author Zama
/// @notice Demonstrates why Input Proofs are mandatory when importing external ciphertexts with
///         FHE.fromExternal.
/// @dev Stores the last encrypted sum per user so they can decrypt it later.
contract ProofVerifier is ZamaEthereumConfig {
    error MissingInputProof();

    mapping(address account => euint32 sum) private _lastSumOf;

    /// @notice Returns the last encrypted sum computed for the caller.
    /// @return sum The last encrypted sum for msg.sender.
    function getMyLastSum() external view returns (euint32) {
        return _lastSumOf[msg.sender];
    }

    /// @notice Verifies two external ciphertexts using the provided input proof, adds them,
    ///         and stores the encrypted sum.
    /// @param a External encrypted uint32, produced off-chain for this contract and this caller.
    /// @param b External encrypted uint32, produced off-chain for this contract and this caller.
    /// @param inputProof Zero-knowledge proof generated alongside `a` and `b` that binds them to
    ///                  (address(this), msg.sender).
    function verifyAddition(externalEuint32 a, externalEuint32 b, bytes calldata inputProof) external {
        if (inputProof.length == 0) revert MissingInputProof();

        euint32 aa = FHE.fromExternal(a, inputProof);
        euint32 bb = FHE.fromExternal(b, inputProof);

        euint32 sum = FHE.add(aa, bb);

        // Persist permissions: contract keeps it, caller can decrypt.
        FHE.allowThis(sum);
        FHE.allow(sum, msg.sender);

        _lastSumOf[msg.sender] = sum;
    }
}

```

{% endtab %}

{% tab title="InputProofs.ts" %}

```typescript
/**
 * @chapter input-proofs
 */
import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment } from "hardhat/types";
import type { TaskArguments } from "hardhat/types";

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the ProofVerifier address").setAction(async function (
  _taskArguments: TaskArguments,
  hre: HardhatRuntimeEnvironment,
) {
  const { deployments } = hre;
  const deployment = await deployments.get("ProofVerifier");
  console.log("ProofVerifier address is " + deployment.address);
});

/**
 * Encrypts two uint32 values and calls ProofVerifier.verifyAddition.
 *
 * Example:
 *   - npx hardhat --network localhost task:verify-addition --a 10 --b 32
 *   - npx hardhat --network sepolia task:verify-addition --a 10 --b 32
 */
task("task:verify-addition", "Encrypts (a,b) and calls ProofVerifier.verifyAddition")
  .addOptionalParam("address", "Optionally specify the ProofVerifier contract address")
  .addParam("a", "First clear uint32")
  .addParam("b", "Second clear uint32")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { deployments, ethers, fhevm } = hre;

    const a = Number.parseInt(taskArguments.a, 10);
    const b = Number.parseInt(taskArguments.b, 10);
    if (!Number.isInteger(a) || a < 0 || !Number.isInteger(b) || b < 0) {
      throw new Error("Arguments --a and --b must be non-negative integers");
    }

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("ProofVerifier");

    const signers = await ethers.getSigners();
    const caller = signers[0];

    console.log(`ProofVerifier: ${deployment.address}`);

    const contract = await ethers.getContractAt("ProofVerifier", deployment.address);

    const encryptedInput = await fhevm
      .createEncryptedInput(deployment.address, caller.address)
      .add32(a)
      .add32(b)
      .encrypt();

    const tx = await contract
      .connect(caller)
      .verifyAddition(encryptedInput.handles[0], encryptedInput.handles[1], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Decrypts the caller's last encrypted sum.
 *
 * Example:
 *   - npx hardhat --network localhost task:decrypt-last-sum
 *   - npx hardhat --network sepolia task:decrypt-last-sum
 */
task("task:decrypt-last-sum", "Calls getMyLastSum() and user-decrypts it")
  .addOptionalParam("address", "Optionally specify the ProofVerifier contract address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { deployments, ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address
      ? { address: taskArguments.address as string }
      : await deployments.get("ProofVerifier");

    const signers = await ethers.getSigners();
    const caller = signers[0];

    console.log(`ProofVerifier: ${deployment.address}`);

    const contract = await ethers.getContractAt("ProofVerifier", deployment.address);

    const encrypted = await contract.connect(caller).getMyLastSum();
    if (encrypted === ethers.ZeroHash) {
      console.log(`Encrypted value: ${encrypted}`);
      console.log("Clear value    : 0 (uninitialized)");
      return;
    }

    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, encrypted, deployment.address, caller);
    console.log(`Encrypted value: ${encrypted}`);
    console.log(`Clear value    : ${clear}`);
  });

```

{% endtab %}

{% tab title="InputProofs.ts" %}

```typescript
/**
 * @title Input Proofs: why `FHE.fromExternal` needs proofs
 * @chapter input-proofs
 * @category Input Proofs
 * @repo input-proofs
 * @order 10
 * @description A hands-on tutorial: what input proofs protect, how to generate them, and how failures look in practice.
 *
 * @doc Overview
 * When a user sends encrypted inputs to an FHEVM smart contract, the contract must answer:
 *
 * > “Is this ciphertext a valid encryption created by the right user for this contract?”
 *
 * **Input proofs** are the mechanism that enforces this binding when importing ciphertexts via:
 *
 * ```solidity
 * euint32 x = FHE.fromExternal(externalX, inputProof);
 * ```
 *
 * @doc What You'll Learn
 * - what an input proof is and what it protects against
 * - how `(handles[], inputProof)` are produced by the Hardhat plugin
 * - why `FHE.fromExternal` reverts for wrong sender / wrong contract / wrong handle set
 *
 * {% hint style="info" %}
 * Input Proofs validate **encrypted inputs**.
 * Do not confuse them with **decryption proofs** used when revealing clear values on-chain.
 * {% endhint %}
 *
 * @doc Where the Code Lives
 * - `src/input-proofs/contracts/ProofVerifier.sol`
 * - `src/input-proofs/test/InputProofs.ts`
 * - `src/input-proofs/tasks/InputProofs.ts`
 */
import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import { ProofVerifier, ProofVerifier__factory } from "../types";

type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("ProofVerifier")) as ProofVerifier__factory;
  const contract = (await factory.deploy()) as ProofVerifier;
  const contractAddress = await contract.getAddress();
  return { contract, contractAddress };
}

describe("Input proofs (FHE.fromExternal)", function () {
  let signers: Signers;

  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error("This hardhat test suite cannot run on Sepolia Testnet");
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { owner: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  // ✅ Test should succeed
  it("should accept ciphertexts only when inputProof matches (contract, sender) and includes all handles", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const { contract, contractAddress } = await deployFixture();

    const a = 10;
    const b = 32;

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(a).add32(b).encrypt();

    await (await contract.connect(signers.alice).verifyAddition(enc.handles[0], enc.handles[1], enc.inputProof)).wait();

    const encryptedSum = await contract.connect(signers.alice).getMyLastSum();
    const clearSum = await fhevm.userDecryptEuint(FhevmType.euint32, encryptedSum, contractAddress, signers.alice);
    expect(clearSum).to.equal(a + b);
  });

  // ❌ Proof must be present
  it("should revert with MissingInputProof when inputProof is empty", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const { contract, contractAddress } = await deployFixture();

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(1).add32(2).encrypt();

    await expect(
      contract.connect(signers.alice).verifyAddition(enc.handles[0], enc.handles[1], "0x"),
    ).to.be.revertedWithCustomError(contract, "MissingInputProof");
  });

  // ❌ Proof must include ALL handles used by FHE.fromExternal
  it("should revert when using a proof that does not include all ciphertext handles", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const { contract, contractAddress } = await deployFixture();

    // Encrypt inputs in two separate sessions, producing two different proofs.
    const encA = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(7).encrypt();
    const encB = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(8).encrypt();

    // Use `encA.inputProof` for both `a` and `b`: it should fail because `b` is not part of that proof.
    await expect(contract.connect(signers.alice).verifyAddition(encA.handles[0], encB.handles[0], encA.inputProof)).to
      .be.reverted;
  });

  // ❌ Proof is bound to msg.sender
  it("should revert when the transaction sender is not the user bound to the proof", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const { contract, contractAddress } = await deployFixture();

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(3).add32(4).encrypt();

    await expect(contract.connect(signers.bob).verifyAddition(enc.handles[0], enc.handles[1], enc.inputProof)).to.be
      .reverted;
  });

  // ❌ Proof is bound to address(this)
  it("should revert when ciphertexts/proof are bound to a different contract address", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;

    const deploymentA = await deployFixture();
    const deploymentB = await deployFixture();

    const enc = await fhevm
      .createEncryptedInput(deploymentA.contractAddress, signers.alice.address)
      .add32(1)
      .add32(1)
      .encrypt();

    await expect(
      deploymentB.contract.connect(signers.alice).verifyAddition(enc.handles[0], enc.handles[1], enc.inputProof),
    ).to.be.reverted;
  });
});

```

{% endtab %}

{% endtabs %}

</details>
