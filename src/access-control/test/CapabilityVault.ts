import { expect } from "chai";
import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import {
  BadCapabilityOperator__factory,
  CapabilityOperator,
  CapabilityOperator__factory,
  CapabilityVault,
  CapabilityVault__factory,
} from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const vaultFactory = (await ethers.getContractFactory("CapabilityVault")) as CapabilityVault__factory;
  const vault = (await vaultFactory.deploy()) as CapabilityVault;
  const vaultAddress = await vault.getAddress();

  const operatorFactory = (await ethers.getContractFactory("CapabilityOperator")) as CapabilityOperator__factory;
  const operator = (await operatorFactory.deploy()) as CapabilityOperator;
  const operatorAddress = await operator.getAddress();

  const badOperatorFactory = (await ethers.getContractFactory(
    "BadCapabilityOperator",
  )) as BadCapabilityOperator__factory;
  const badOperator = await badOperatorFactory.deploy();
  const badOperatorAddress = await badOperator.getAddress();

  return { vault, vaultAddress, operator, operatorAddress, badOperatorAddress };
}

describe("CapabilityVault", function () {
  let signers: Signers;
  let vault: CapabilityVault;
  let vaultAddress: string;
  let operator: CapabilityOperator;
  let operatorAddress: string;
  let badOperatorAddress: string;

  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error("This hardhat test suite cannot run on Sepolia Testnet");
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = {
      deployer: ethSigners[0],
      alice: ethSigners[1],
      bob: ethSigners[2],
    };
  });

  beforeEach(async function () {
    ({ vault, vaultAddress, operator, operatorAddress, badOperatorAddress } = await deployFixture());

    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, true)).wait();
  });

  it("setMySecret grants allow + allowThis (caller can userDecrypt secret)", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 123;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    const secretHandle = await vault.connect(signers.alice).getMySecret();
    const decrypted = await fhevm.userDecryptEuint(FhevmType.euint32, secretHandle, vaultAddress, signers.alice);
    expect(decrypted).to.eq(clearSecret);
  });

  it("computeMySecretPlusOneViaOperator works with allowTransient in the same tx call chain", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 41;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await (await vault.connect(signers.alice).computeMySecretPlusOneViaOperator(operatorAddress)).wait();

    const outHandle = await vault.connect(signers.alice).getMyLastResult();
    const decrypted = await fhevm.userDecryptEuint(FhevmType.euint32, outHandle, vaultAddress, signers.alice);
    expect(decrypted).to.eq(clearSecret + 1);
  });

  it("reverts when operator is not whitelisted", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 1;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, false)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretPlusOneViaOperator(operatorAddress),
    ).to.be.revertedWithCustomError(vault, "OperatorNotWhitelisted");
  });

  it("reverts when calling operator without allowTransient", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 9;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretViaOperatorWithoutTransient(operatorAddress),
    ).to.be.revertedWithCustomError(operator, "NotAllowed");
  });

  it("computeMySecretViaOperatorWithoutTransient reverts when operator is not whitelisted", async function () {
    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, false)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretViaOperatorWithoutTransient(operatorAddress),
    ).to.be.revertedWithCustomError(vault, "OperatorNotWhitelisted");
  });

  it("computeMySecretViaOperatorWithoutTransient reverts with SecretNotSet when called before setMySecret", async function () {
    await expect(
      vault.connect(signers.alice).computeMySecretViaOperatorWithoutTransient(operatorAddress),
    ).to.be.revertedWithCustomError(vault, "SecretNotSet");
  });

  it("reverts when allowTransient is granted to the wrong address", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 7;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretViaOperatorWrongTransient(signers.bob.address, operatorAddress),
    ).to.be.revertedWithCustomError(operator, "NotAllowed");
  });

  it("computeMySecretViaOperatorWrongTransient reverts when operator is not whitelisted", async function () {
    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, false)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretViaOperatorWrongTransient(signers.bob.address, operatorAddress),
    ).to.be.revertedWithCustomError(vault, "OperatorNotWhitelisted");
  });

  it("computeMySecretViaOperatorWrongTransient reverts with SecretNotSet when called before setMySecret", async function () {
    await expect(
      vault.connect(signers.alice).computeMySecretViaOperatorWrongTransient(signers.bob.address, operatorAddress),
    ).to.be.revertedWithCustomError(vault, "SecretNotSet");
  });

  it("allowTransient does not persist across transactions (grant in tx1, use in tx2 fails)", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 5;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    // tx1: grant transient permission, but do not call the operator yet.
    await (await vault.connect(signers.alice).grantMySecretTransientToOperator(operatorAddress)).wait();

    // tx2: calling the operator directly must fail because transient permissions expired.
    const secretHandle = await vault.connect(signers.alice).getMySecret();
    await expect(operator.connect(signers.alice).addOne(secretHandle)).to.be.revertedWithCustomError(
      operator,
      "NotAllowed",
    );
  });

  it("grantMySecretTransientToOperator reverts when operator is not whitelisted", async function () {
    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, false)).wait();

    await expect(
      vault.connect(signers.alice).grantMySecretTransientToOperator(operatorAddress),
    ).to.be.revertedWithCustomError(vault, "OperatorNotWhitelisted");
  });

  it("grantMySecretTransientToOperator reverts with SecretNotSet when called before setMySecret", async function () {
    await expect(
      vault.connect(signers.alice).grantMySecretTransientToOperator(operatorAddress),
    ).to.be.revertedWithCustomError(vault, "SecretNotSet");
  });

  it("userDecrypt fails for a different user even if they know the handle", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 88;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    const secretHandle = await vault.connect(signers.alice).getMySecret();

    // Alice can decrypt (sanity check).
    const decryptedByAlice = await fhevm.userDecryptEuint(FhevmType.euint32, secretHandle, vaultAddress, signers.alice);
    expect(decryptedByAlice).to.eq(clearSecret);

    // Bob cannot decrypt Alice's handle.
    await expect(fhevm.userDecryptEuint(FhevmType.euint32, secretHandle, vaultAddress, signers.bob)).to.be.rejected;
  });

  it("badMissingAllowThisOnOutput: tx succeeds but userDecrypt must fail", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 77;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (
      await vault
        .connect(signers.alice)
        .badMissingAllowThisOnOutput(encryptedInput.handles[0], encryptedInput.inputProof)
    ).wait();

    const outHandle = await vault.connect(signers.alice).getMyLastResult();

    let failed = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint32, outHandle, vaultAddress, signers.alice);
    } catch {
      failed = true;
    }

    expect(failed).to.eq(true);
  });

  it("registerOperator reverts for non-owner", async function () {
    await expect(vault.connect(signers.alice).registerOperator(operatorAddress, true)).to.be.revertedWithCustomError(
      vault,
      "NotOwner",
    );
  });

  it("reverts with SecretNotSet when computing before setting a secret", async function () {
    await expect(
      vault.connect(signers.alice).computeMySecretPlusOneViaOperator(operatorAddress),
    ).to.be.revertedWithCustomError(vault, "SecretNotSet");
  });

  it("reverts when operator does not transiently authorize the output handle back to the vault", async function () {
    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const clearSecret = 2;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await (await vault.connect(signers.deployer).registerOperator(badOperatorAddress, true)).wait();

    await expect(
      vault.connect(signers.alice).computeMySecretPlusOneViaOperator(badOperatorAddress),
    ).to.be.revertedWithCustomError(vault, "OutputNotAllowedToVault");
  });
});
