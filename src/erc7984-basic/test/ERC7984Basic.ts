import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import { ExampleERC7984Token, ExampleERC7984Token__factory } from "../types";

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN", "")) as ExampleERC7984Token;
  const tokenAddr = await token.getAddress();

  return { signers: { deployer, alice, bob }, token, tokenAddr };
}

describe("ERC7984 Basic", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should mint confidential tokens", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 100 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Check Alice's balance
    const encBal = await token.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.eq(100);
  });

  it("should expose owner and restrict mint", async function () {
    const { signers, token } = await deployFixture();

    expect(await token.owner()).to.eq(signers.deployer.address);

    await expect(
      token.connect(signers.alice).mint(signers.alice.address, ethers.ZeroHash, "0x"),
    ).to.be.revertedWithCustomError(token, "NotOwner");
  });

  it("should transfer confidential tokens", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 100 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Alice transfers 30 tokens to Bob
    const transferInput = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(30).encrypt();
    await (
      await token
        .connect(signers.alice)
        [
          "confidentialTransfer(address,bytes32,bytes)"
        ](signers.bob.address, transferInput.handles[0], transferInput.inputProof)
    ).wait();

    // Check balances
    const aliceEncBal = await token.confidentialBalanceOf(signers.alice.address);
    const aliceClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, aliceEncBal, tokenAddr, signers.alice);
    expect(aliceClearBal).to.eq(70);

    const bobEncBal = await token.confidentialBalanceOf(signers.bob.address);
    const bobClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, bobEncBal, tokenAddr, signers.bob);
    expect(bobClearBal).to.eq(30);
  });

  it("should handle insufficient balance (transfer amount > balance)", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 50 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(50).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Alice tries to transfer 100 tokens to Bob (more than she has)
    const transferInput = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(100).encrypt();
    await (
      await token
        .connect(signers.alice)
        [
          "confidentialTransfer(address,bytes32,bytes)"
        ](signers.bob.address, transferInput.handles[0], transferInput.inputProof)
    ).wait();

    // Alice's balance should remain 50 (transfer silently fails due to FHE.select)
    const aliceEncBal = await token.confidentialBalanceOf(signers.alice.address);
    const aliceClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, aliceEncBal, tokenAddr, signers.alice);
    expect(aliceClearBal).to.eq(50);

    // Bob's balance should be 0
    const bobEncBal = await token.confidentialBalanceOf(signers.bob.address);
    const bobClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, bobEncBal, tokenAddr, signers.bob);
    expect(bobClearBal).to.eq(0);
  });

  it("should set and use operator", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 100 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Alice authorizes Bob as operator until far future
    const futureTimestamp = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now
    await (await token.connect(signers.alice).setOperator(signers.bob.address, futureTimestamp)).wait();

    expect(await token.isOperator(signers.alice.address, signers.bob.address)).to.equal(true);

    // Bob transfers 20 tokens from Alice to himself
    const transferInput = await fhevm.createEncryptedInput(tokenAddr, signers.bob.address).add64(20).encrypt();
    await (
      await token
        .connect(signers.bob)
        [
          "confidentialTransferFrom(address,address,bytes32,bytes)"
        ](signers.alice.address, signers.bob.address, transferInput.handles[0], transferInput.inputProof)
    ).wait();

    // Check balances
    const aliceEncBal = await token.confidentialBalanceOf(signers.alice.address);
    const aliceClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, aliceEncBal, tokenAddr, signers.alice);
    expect(aliceClearBal).to.eq(80);

    const bobEncBal = await token.confidentialBalanceOf(signers.bob.address);
    const bobClearBal = await fhevm.userDecryptEuint(FhevmType.euint64, bobEncBal, tokenAddr, signers.bob);
    expect(bobClearBal).to.eq(20);
  });

  it("should reject unauthorized operator", async function () {
    const { signers, token, tokenAddr } = await deployFixture();

    // Mint 100 tokens to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Bob is not authorized
    expect(await token.isOperator(signers.alice.address, signers.bob.address)).to.equal(false);

    // Bob tries to transfer from Alice (should fail)
    const transferInput = await fhevm.createEncryptedInput(tokenAddr, signers.bob.address).add64(20).encrypt();
    await expect(
      token
        .connect(signers.bob)
        [
          "confidentialTransferFrom(address,address,bytes32,bytes)"
        ](signers.alice.address, signers.bob.address, transferInput.handles[0], transferInput.inputProof),
    ).to.be.revertedWithCustomError(token, "ERC7984UnauthorizedSpender");
  });
});
