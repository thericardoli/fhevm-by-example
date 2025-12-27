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
