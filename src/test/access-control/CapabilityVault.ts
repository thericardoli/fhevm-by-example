import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";
import type { Contract } from "ethers";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const vaultFactory = await ethers.getContractFactory("CapabilityVault");
  const vault = await vaultFactory.deploy();
  const vaultAddress = await vault.getAddress();

  const operatorFactory = await ethers.getContractFactory("CapabilityOperator");
  const operator = await operatorFactory.deploy();
  const operatorAddress = await operator.getAddress();

  return { vault, vaultAddress, operator, operatorAddress };
}

async function expectRevert(promise: Promise<unknown>) {
  let reverted = false;
  try {
    await promise;
  } catch {
    reverted = true;
  }
  expect(reverted).to.eq(true);
}

describe("CapabilityVault (access-control design B)", function () {
  let signers: Signers;
  let vault: Contract;
  let vaultAddress: string;
  let _operator: Contract;
  let operatorAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = {
      deployer: ethSigners[0],
      alice: ethSigners[1],
      bob: ethSigners[2],
    };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    ({ vault, vaultAddress, operator: _operator, operatorAddress } = await deployFixture());

    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, true)).wait();
  });

  it("setMySecret grants allow + allowThis (caller can user-decrypt secret)", async function () {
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

  it("computeMySecretPlusOneViaOperator: operator call-chain works, output decryptable by user", async function () {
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

  it("reverts for non-whitelisted operator", async function () {
    const clearSecret = 1;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await (await vault.connect(signers.deployer).registerOperator(operatorAddress, false)).wait();

    await expectRevert(vault.connect(signers.alice).computeMySecretPlusOneViaOperator(operatorAddress));
  });

  it("reverts when calling operator without allowTransient", async function () {
    const clearSecret = 9;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await expectRevert(vault.connect(signers.alice).computeMySecretViaOperatorWithoutTransient(operatorAddress));
  });

  it("reverts when allowTransient is granted to the wrong address", async function () {
    const clearSecret = 7;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (await vault.connect(signers.alice).setMySecret(encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await expectRevert(
      vault.connect(signers.alice).computeMySecretViaOperatorWrongTransient(signers.bob.address, operatorAddress),
    );
  });

  it("bad_missingAllowThisOnOutput: tx succeeds but userDecrypt must fail", async function () {
    const clearSecret = 77;

    const encryptedInput = await fhevm
      .createEncryptedInput(vaultAddress, signers.alice.address)
      .add32(clearSecret)
      .encrypt();

    await (
      await vault
        .connect(signers.alice)
        .bad_missingAllowThisOnOutput(encryptedInput.handles[0], encryptedInput.inputProof)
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
});
