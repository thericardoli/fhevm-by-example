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

  it("crossUserDecrypt succeeds when sender matches the input proof binding", async function () {
    const { contract, contractAddress } = await deployFixture();
    const clear = 9;

    const enc = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add32(clear).encrypt();
    await (await contract.connect(signers.alice).crossUserDecrypt(enc.handles[0], enc.inputProof)).wait();

    const handle = await contract.connect(signers.alice).badView();
    const aliceClear = await fhevm.userDecryptEuint(FhevmType.euint32, handle, contractAddress, signers.alice);
    expect(aliceClear).to.eq(clear + 1);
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

    await (await contract.connect(signers.owner).createPublicBoolFromClear(true)).wait();
    const handle = await contract.publicBool();

    const publicDecryptResults = await fhevm.publicDecrypt([handle]);
    const clear = publicDecryptResults.clearValues[handle] as boolean;
    expect(clear).to.eq(true);

    const forgedAbi = EthersT.AbiCoder.defaultAbiCoder().encode(["bool"], [!clear]);

    await (await contract.badFinalizePublicBoolNoProofCheck(forgedAbi, "0x")).wait();
    expect(await contract.lastRevealedBool()).to.eq(!clear);
    expect(await contract.lastBranch()).to.eq(2);

    await expect(
      contract.goodFinalizePublicBoolWithProofCheck(forgedAbi, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(
      { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
      "KMSInvalidSigner",
    );

    await (
      await contract.badFinalizePublicBoolNoProofCheck(
        EthersT.AbiCoder.defaultAbiCoder().encode(["bool"], [true]),
        "0x",
      )
    ).wait();
    expect(await contract.lastBranch()).to.eq(1);
  });

  it("verified public decrypt: correct clear value + proof updates on-chain state", async function () {
    const { contract } = await deployFixture();

    for (const expected of [true, false]) {
      await (await contract.connect(signers.owner).createPublicBoolFromClear(expected)).wait();
      const handle = await contract.publicBool();

      const publicDecryptResults = await fhevm.publicDecrypt([handle]);
      const clear = publicDecryptResults.clearValues[handle] as boolean;
      expect(clear).to.eq(expected);

      await (
        await contract.goodFinalizePublicBoolWithProofCheck(
          publicDecryptResults.abiEncodedClearValues,
          publicDecryptResults.decryptionProof,
        )
      ).wait();

      expect(await contract.lastRevealedBool()).to.eq(expected);
      expect(await contract.lastBranch()).to.eq(expected ? 1 : 2);
    }
  });

  it("createPublicBool: RNG-based helper is callable (non-deterministic)", async function () {
    const { contract } = await deployFixture();

    await (await contract.createPublicBool()).wait();
    const handle = await contract.publicBool();
    expect(handle).to.not.eq(0n);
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
