# FHEVM Anti-Patterns: Common Mistakes and How to Avoid Them

A deliberately broken example: learn FHEVM by reproducing mistakes and understanding why they fail.

{% hint style="info" %}
Run this example by generating the corresponding Hardhat repo:

```bash
npm run create-example anti-patterns output/anti-patterns
```

Then inside the generated repo:

```bash
cd output/anti-patterns
npm install
npm run compile
npm run test
npm run lint
```
{% endhint %}

## Overview

This chapter is a **"deliberately broken" teaching example**. Each anti-pattern:
1) shows code that looks reasonable but is subtly wrong
2) includes tests that reproduce the failure mode
3) explains the correct mental model / fix

## What You'll Learn

- `view` functions return **ciphertext handles**, not plaintext
- why missing `allowThis` / `allow` causes "tx succeeds but decrypt fails"
- why you can't reuse encrypted inputs across users
- why making encrypted state `public` expands your attack surface
- public decryption pitfalls (proof verification + leakage)

## Source Code

<details>
<summary>Show full source</summary>

{% tabs %}

{% tab title="BadPractices.sol" %}

```solidity
// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @custom:chapter anti-patterns
 */

/**
 * @title BadPractices
 * @author Zama
 * @notice A deliberately flawed contract that demonstrates common FHEVM anti-patterns.
 */
contract BadPractices is ZamaEthereumConfig {
    /// @notice Per-user secret (ciphertext handle). Returning this from a view does NOT reveal plaintext.
    mapping(address user => euint32 secret) private _secretOf;

    /// @notice Anti-pattern outputs for permission mistakes.
    euint32 private _badNoAllowThisOut;
    euint32 private _badNoAllowUserOut;

    /// @notice ❌ Anti-pattern: encrypted state marked `public` (increases exposure surface).
    euint32 public publicSecret;

    /// @notice Last publicly-decryptable random bool handle.
    ebool private _publicBool;

    /// @notice Public plaintext derived from a decrypted value (used to demonstrate leakage).
    bool public lastRevealedBool;
    /// @notice Branch identifier derived from a decrypted value (1/2).
    uint256 public lastBranch;

    /// @notice Publicly decryptable random bounded uint8 used for the loop anti-pattern.
    euint8 private _loopSecret;
    /// @notice Iterations executed in `badLoopDependsOnClear` (leaks the decrypted value).
    uint256 public lastLoopIters;

    /**
     * @notice Stores the caller's secret with the correct permissions.
     * @param inputEncrypted The caller-encrypted value (handle).
     * @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
     */
    function setMySecret(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 secret = FHE.fromExternal(inputEncrypted, inputProof);
        FHE.allowThis(secret);
        FHE.allow(secret, msg.sender);
        _secretOf[msg.sender] = secret;
    }

    /**
     * @notice ❌ Anti-pattern: expecting a view to return a plaintext.
     * @dev This returns a ciphertext handle (still encrypted); without permissions you cannot decrypt it.
     * @return The encrypted handle for the caller's secret.
     */
    function badView() external view returns (euint32) {
        return _secretOf[msg.sender];
    }

    /**
     * @notice ❌ Anti-pattern: forget `allowThis` on an output ciphertext.
     * @dev The tx can succeed, but user-decryption will fail because the contract lacks permission.
     * @param inputEncrypted The caller-encrypted value (handle).
     * @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
     */
    function badMissingAllowThisOnOutput(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 a = FHE.fromExternal(inputEncrypted, inputProof);
        euint32 out = FHE.add(a, FHE.asEuint32(1));
        FHE.allow(out, msg.sender);
        _badNoAllowThisOut = out;
    }

    /**
     * @notice Returns the last output handle from `bad_missingAllowThisOnOutput`.
     * @return Encrypted handle.
     */
    function badNoAllowThisOut() external view returns (euint32) {
        return _badNoAllowThisOut;
    }

    /**
     * @notice ❌ Anti-pattern: forget `allow(user)` on an output ciphertext.
     * @dev The contract can keep using it, but the user cannot user-decrypt.
     * @param inputEncrypted The caller-encrypted value (handle).
     * @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
     */
    function badMissingAllowUserOnOutput(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 a = FHE.fromExternal(inputEncrypted, inputProof);
        euint32 out = FHE.add(a, FHE.asEuint32(1));
        FHE.allowThis(out);
        _badNoAllowUserOut = out;
    }

    /**
     * @notice Returns the last output handle from `bad_missingAllowUserOnOutput`.
     * @return Encrypted handle.
     */
    function badNoAllowUserOut() external view returns (euint32) {
        return _badNoAllowUserOut;
    }

    /**
     * @notice ❌ Anti-pattern: cross-user ciphertext usage.
     * @dev If a different msg.sender tries to submit someone else's (handle, proof), the call should revert.
     * @param inputEncrypted The user-encrypted value (handle).
     * @param inputProof Proof bound to a specific sender.
     */
    function crossUserDecrypt(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 a = FHE.fromExternal(inputEncrypted, inputProof);
        euint32 out = FHE.add(a, FHE.asEuint32(1));
        FHE.allowThis(out);
        FHE.allow(out, msg.sender);
        _secretOf[msg.sender] = out;
    }

    /**
     * @notice ❌ Anti-pattern: public encrypted state variable.
     * @dev Anyone can read the ciphertext handle via the auto-generated getter.
     * @param inputEncrypted The caller-encrypted value (handle).
     * @param inputProof Proof binding the ciphertext to (address(this), msg.sender).
     */
    function setPublicSecret(externalEuint32 inputEncrypted, bytes calldata inputProof) external {
        euint32 secret = FHE.fromExternal(inputEncrypted, inputProof);
        FHE.allowThis(secret);
        FHE.allow(secret, msg.sender);
        publicSecret = secret;
    }

    /**
     * @notice Creates a publicly decryptable random bool.
     * @dev This is used to demonstrate how public decryption can leak data if misused.
     * @return The encrypted handle.
     */
    function createPublicBool() external returns (ebool) {
        ebool v = FHE.randEbool();
        _publicBool = v;
        FHE.makePubliclyDecryptable(v);
        return v;
    }

    /**
     * @notice Returns the last publicly decryptable bool handle.
     * @return The encrypted handle.
     */
    function publicBool() external view returns (ebool) {
        return _publicBool;
    }

    /**
     * @notice ❌ Anti-pattern: accept public-decrypt results without verifying the proof.
     * @param abiEncodedClearBool ABI-encoded clear bool.
     * @param decryptionProof Unused.
     */
    function badFinalizePublicBoolNoProofCheck(
        bytes calldata abiEncodedClearBool,
        bytes calldata decryptionProof
    ) external {
        decryptionProof;
        bool clear = abi.decode(abiEncodedClearBool, (bool));
        lastRevealedBool = clear;
        lastBranch = clear ? 1 : 2;
    }

    /**
     * @notice Verifies the public-decrypt proof for the stored bool.
     * @param abiEncodedClearBool ABI-encoded clear bool.
     * @param decryptionProof Proof that `abiEncodedClearBool` matches `_publicBool`.
     */
    function goodFinalizePublicBoolWithProofCheck(
        bytes calldata abiEncodedClearBool,
        bytes calldata decryptionProof
    ) external {
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(_publicBool);
        FHE.checkSignatures(cts, abiEncodedClearBool, decryptionProof);

        bool clear = abi.decode(abiEncodedClearBool, (bool));
        lastRevealedBool = clear;
        lastBranch = clear ? 1 : 2;
    }

    /**
     * @notice Creates a publicly decryptable random bounded uint8.
     * @dev The mock RNG requires `upperBound` to be a power of two.
     * @param upperBound Exclusive upper bound (power of two, must be > 0).
     * @return The encrypted handle.
     */
    function createLoopSecret(uint8 upperBound) external returns (euint8) {
        euint8 v = FHE.randEuint8(upperBound);
        _loopSecret = v;
        FHE.makePubliclyDecryptable(v);
        return v;
    }

    /**
     * @notice Returns the last loop secret handle.
     * @return The encrypted handle.
     */
    function loopSecret() external view returns (euint8) {
        return _loopSecret;
    }

    /**
     * @notice ❌ Anti-pattern: loop iteration count depends on a revealed value.
     * @dev Even if the proof is valid, the execution path (and gas) depends on the clear value.
     * @param abiEncodedClearUint8 ABI-encoded clear uint8.
     * @param decryptionProof Proof that `abiEncodedClearUint8` matches `_loopSecret`.
     */
    function badLoopDependsOnClear(bytes calldata abiEncodedClearUint8, bytes calldata decryptionProof) external {
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(_loopSecret);
        FHE.checkSignatures(cts, abiEncodedClearUint8, decryptionProof);

        uint8 clear = abi.decode(abiEncodedClearUint8, (uint8));

        uint256 i = 0;
        for (; i < 255; ++i) {
            if (i == clear) break;
        }
        lastLoopIters = i;
    }
}

```

{% endtab %}

{% tab title="AntiPatterns.ts" %}

```typescript
/**
 * @chapter anti-patterns
 */
import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment, TaskArguments } from "hardhat/types";

async function resolveDeploymentAddress(
  hre: HardhatRuntimeEnvironment,
  name: string,
  explicit?: string,
): Promise<string> {
  if (explicit) return explicit;
  const deployment = await hre.deployments.get(name);
  return deployment.address;
}

task("antipatterns:address", "Prints the BadPractices address")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    console.log("BadPractices address is " + address);
  });

task("antipatterns:set-my-secret", "Encrypts --value and calls setMySecret")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .addParam("value", "The clear uint32 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) throw new Error("Argument --value must be a non-negative integer");

    await fhevm.initializeCLIApi();

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    const encryptedInput = await fhevm.createEncryptedInput(address, caller.address).add32(value).encrypt();
    const tx = await contract.connect(caller).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("antipatterns:decrypt-my-secret", "Calls badView() and user-decrypts the returned handle")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    const encrypted = await contract.connect(caller).badView();
    const clear = await fhevm.userDecryptEuint(FhevmType.euint32, encrypted, address, caller);

    console.log(`Encrypted handle: ${encrypted}`);
    console.log(`Clear value     : ${clear}`);
  });

task("antipatterns:bad-missing-allow-this", "Calls bad_missingAllowThisOnOutput and then attempts user-decrypt")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .addParam("value", "The clear uint32 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) throw new Error("Argument --value must be a non-negative integer");

    await fhevm.initializeCLIApi();

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    const encryptedInput = await fhevm.createEncryptedInput(address, caller.address).add32(value).encrypt();
    const tx = await contract
      .connect(caller)
      .badMissingAllowThisOnOutput(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();

    const out = await contract.badNoAllowThisOut();
    console.log(`Output handle: ${out}`);

    try {
      const clear = await fhevm.userDecryptEuint(FhevmType.euint32, out, address, caller);
      console.log(`Unexpectedly decrypted: ${clear}`);
    } catch (err) {
      console.log(`Expected failure when user-decrypting (missing allowThis).`);
      console.log(String(err));
    }
  });

task("antipatterns:bad-missing-allow-user", "Calls bad_missingAllowUserOnOutput and then attempts user-decrypt")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .addParam("value", "The clear uint32 value")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const value = Number.parseInt(taskArguments.value, 10);
    if (!Number.isInteger(value) || value < 0) throw new Error("Argument --value must be a non-negative integer");

    await fhevm.initializeCLIApi();

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    const encryptedInput = await fhevm.createEncryptedInput(address, caller.address).add32(value).encrypt();
    const tx = await contract
      .connect(caller)
      .badMissingAllowUserOnOutput(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();

    const out = await contract.badNoAllowUserOut();
    console.log(`Output handle: ${out}`);

    try {
      const clear = await fhevm.userDecryptEuint(FhevmType.euint32, out, address, caller);
      console.log(`Unexpectedly decrypted: ${clear}`);
    } catch (err) {
      console.log(`Expected failure when user-decrypting (missing allow(user)).`);
      console.log(String(err));
    }
  });

task("antipatterns:public-decrypt-demo", "Creates a publicly decryptable bool and finalizes it (good + bad)")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    await (await contract.connect(caller).createPublicBool()).wait();
    const handle = await contract.publicBool();
    console.log(`Public bool handle: ${handle}`);

    const results = await fhevm.publicDecrypt([handle]);
    const clear = results.clearValues[handle] as boolean;
    console.log(`Relayer clear value: ${clear}`);

    await (
      await contract.goodFinalizePublicBoolWithProofCheck(results.abiEncodedClearValues, results.decryptionProof)
    ).wait();
    console.log(`On-chain lastRevealedBool: ${await contract.lastRevealedBool()}`);
    console.log(`On-chain lastBranch      : ${await contract.lastBranch()}`);

    const forgedAbi = ethers.AbiCoder.defaultAbiCoder().encode(["bool"], [!clear]);
    await (await contract.badFinalizePublicBoolNoProofCheck(forgedAbi, "0x")).wait();
    console.log(`After BAD finalize (no proof check), lastRevealedBool: ${await contract.lastRevealedBool()}`);
  });

task("antipatterns:loop-demo", "Creates a publicly decryptable bounded uint8 and runs the loop anti-pattern")
  .addOptionalParam("address", "Optionally specify the BadPractices address")
  .addOptionalParam("upper", "Upper bound (exclusive, power of two)", "8")
  .setAction(async function (taskArguments: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, fhevm } = hre;

    const upper = Number.parseInt(taskArguments.upper, 10);
    const isPowerOfTwo = Number.isInteger(upper) && upper > 0 && (upper & (upper - 1)) === 0;
    if (!Number.isInteger(upper) || upper <= 0 || upper > 255 || !isPowerOfTwo) {
      throw new Error("Argument --upper must be a power of two in [1, 255]");
    }

    await fhevm.initializeCLIApi();

    const address = await resolveDeploymentAddress(hre, "BadPractices", taskArguments.address);
    const [caller] = await ethers.getSigners();
    const contract = await ethers.getContractAt("BadPractices", address);

    await (await contract.connect(caller).createLoopSecret(upper)).wait();
    const handle = await contract.loopSecret();
    console.log(`Loop secret handle: ${handle}`);

    const results = await fhevm.publicDecrypt([handle]);
    const clear = results.clearValues[handle] as bigint;
    console.log(`Relayer clear value: ${clear}`);

    await (
      await contract.connect(caller).badLoopDependsOnClear(results.abiEncodedClearValues, results.decryptionProof)
    ).wait();
    console.log(`On-chain lastLoopIters: ${await contract.lastLoopIters()}`);
  });

```

{% endtab %}

{% tab title="BadPractices.ts" %}

```typescript
/**
 * @title FHEVM Anti-Patterns: Common Mistakes and How to Avoid Them
 * @chapter anti-patterns
 * @category Anti-Patterns
 * @repo anti-patterns
 * @order 10
 * @description A deliberately broken example: learn FHEVM by reproducing mistakes and understanding why they fail.
 *
 * @doc Overview
 * This chapter is a **"deliberately broken" teaching example**. Each anti-pattern:
 * 1) shows code that looks reasonable but is subtly wrong
 * 2) includes tests that reproduce the failure mode
 * 3) explains the correct mental model / fix
 *
 * @doc What You'll Learn
 * - `view` functions return **ciphertext handles**, not plaintext
 * - why missing `allowThis` / `allow` causes "tx succeeds but decrypt fails"
 * - why you can't reuse encrypted inputs across users
 * - why making encrypted state `public` expands your attack surface
 * - public decryption pitfalls (proof verification + leakage)
 */
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers as EthersT } from "ethers";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import { FhevmType } from "@fhevm/hardhat-plugin";
import { BadPractices, BadPractices__factory } from "../types";

type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("BadPractices")) as BadPractices__factory;
  const contract = (await factory.deploy()) as BadPractices;
  const contractAddress = await contract.getAddress();
  return { contract, contractAddress };
}

describe("BadPractices (anti-patterns)", function () {
  let signers: Signers;

  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error("This hardhat test suite cannot run on Sepolia Testnet");
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { owner: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  it("badView: view returns a ciphertext handle (only authorized user can decrypt)", async function () {
    const { contract, contractAddress } = await deployFixture();
    const clear = 123;

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();
    await (await contract.connect(signers.alice).setMySecret(enc.handles[0], enc.inputProof)).wait();

    const handle = await contract.connect(signers.alice).badView();

    const aliceClear = await fhevm.userDecryptEuint(FhevmType.euint32, handle, contractAddress, signers.alice);
    expect(aliceClear).to.eq(clear);

    let failed = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint32, handle, contractAddress, signers.bob);
    } catch {
      failed = true;
    }
    expect(failed).to.eq(true);
  });

  it("bad_missingAllowThisOnOutput: tx succeeds but userDecrypt must fail", async function () {
    const { contract, contractAddress } = await deployFixture();
    const clear = 77;

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();
    await (await contract.connect(signers.alice).badMissingAllowThisOnOutput(enc.handles[0], enc.inputProof)).wait();

    const outHandle = await contract.badNoAllowThisOut();

    let failed = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint32, outHandle, contractAddress, signers.alice);
    } catch {
      failed = true;
    }
    expect(failed).to.eq(true);
  });

  it("bad_missingAllowUserOnOutput: tx succeeds but userDecrypt must fail", async function () {
    const { contract, contractAddress } = await deployFixture();
    const clear = 55;

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();
    await (await contract.connect(signers.alice).badMissingAllowUserOnOutput(enc.handles[0], enc.inputProof)).wait();

    const outHandle = await contract.badNoAllowUserOut();

    let failed = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint32, outHandle, contractAddress, signers.alice);
    } catch {
      failed = true;
    }
    expect(failed).to.eq(true);
  });

  it("crossUserDecrypt: using Alice's (handle, proof) from Bob should revert", async function () {
    const { contract, contractAddress } = await deployFixture();
    const clear = 9;

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();

    await expect(contract.connect(signers.bob).crossUserDecrypt(enc.handles[0], enc.inputProof)).to.be.reverted;
  });

  it("public encrypted state: everyone can read the handle; only allowed user can decrypt", async function () {
    const { contract, contractAddress } = await deployFixture();
    const clear = 321;

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();
    await (await contract.connect(signers.alice).setPublicSecret(enc.handles[0], enc.inputProof)).wait();

    const handleSeenByAlice = await contract.connect(signers.alice).publicSecret();
    const handleSeenByBob = await contract.connect(signers.bob).publicSecret();
    expect(handleSeenByBob).to.eq(handleSeenByAlice);

    const aliceClear = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      handleSeenByAlice,
      contractAddress,
      signers.alice,
    );
    expect(aliceClear).to.eq(clear);

    let failed = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint32, handleSeenByBob, contractAddress, signers.bob);
    } catch {
      failed = true;
    }
    expect(failed).to.eq(true);
  });

  it("unverified public decrypt: forged clear value should succeed (bad) but revert when verified (good)", async function () {
    const { contract } = await deployFixture();

    await (await contract.connect(signers.owner).createPublicBool()).wait();
    const handle = await contract.publicBool();

    const publicDecryptResults = await fhevm.publicDecrypt([handle]);
    const clear = publicDecryptResults.clearValues[handle] as boolean;

    const forgedAbi = EthersT.AbiCoder.defaultAbiCoder().encode(["bool"], [!clear]);

    await (await contract.badFinalizePublicBoolNoProofCheck(forgedAbi, "0x")).wait();
    expect(await contract.lastRevealedBool()).to.eq(!clear);

    await expect(
      contract.goodFinalizePublicBoolWithProofCheck(forgedAbi, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(
      { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
      "KMSInvalidSigner",
    );
  });

  it("loop depending on revealed value: the plaintext drives the loop (leak)", async function () {
    const { contract } = await deployFixture();

    await (await contract.createLoopSecret(8)).wait();
    const handle = await contract.loopSecret();

    const publicDecryptResults = await fhevm.publicDecrypt([handle]);
    const clear = publicDecryptResults.clearValues[handle] as bigint;

    await (
      await contract.badLoopDependsOnClear(
        publicDecryptResults.abiEncodedClearValues,
        publicDecryptResults.decryptionProof,
      )
    ).wait();
    expect(await contract.lastLoopIters()).to.eq(clear);
  });
});

```

{% endtab %}

{% endtabs %}

</details>
