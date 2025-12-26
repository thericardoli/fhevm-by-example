/**
 * @title Confidential Vesting Wallet
 * @chapter confidential-vesting
 * @category ERC7984 (Confidential Tokens)
 * @repo confidential-vesting
 * @order 45
 * @description Linear vesting where allocations and released amounts remain encrypted.
 *
 * @doc Key Idea
 * You can compute vesting math on ciphertexts with clear constants, then only reveal what the beneficiary is allowed to decrypt.
 */
import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import {
  ConfidentialVestingWallet,
  ConfidentialVestingWallet__factory,
  ExampleERC7984Token,
  ExampleERC7984Token__factory,
} from "../types";

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN")) as ExampleERC7984Token;
  const tokenAddr = await token.getAddress();

  const now = await time.latest();
  const nowBn = typeof now === "bigint" ? now : BigInt(now);
  const start = nowBn + 1n;
  const duration = 100n;

  const vestingFactory = (await ethers.getContractFactory(
    "ConfidentialVestingWallet",
  )) as ConfidentialVestingWallet__factory;
  const vesting = (await vestingFactory
    .connect(deployer)
    .deploy(tokenAddr, alice.address, start, duration)) as ConfidentialVestingWallet;
  const vestingAddr = await vesting.getAddress();

  return { signers: { deployer, alice, bob }, token, tokenAddr, vesting, vestingAddr, start, duration };
}

describe("Confidential Vesting Wallet", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should release tokens linearly over time (at half duration)", async function () {
    const { signers, token, tokenAddr, vesting, vestingAddr, start, duration } = await deployFixture();

    // Fund vesting wallet with 100 tokens
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (await token.connect(signers.deployer).mint(vestingAddr, mintInput.handles[0], mintInput.inputProof)).wait();

    // Initialize allocation = 100
    const allocInput = await fhevm.createEncryptedInput(vestingAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await vesting.connect(signers.deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)
    ).wait();

    await vesting.totalAllocation();
    await vesting.released();

    // Move to half duration
    await time.increaseTo(start + duration / 2n);

    // Release
    const tx = await vesting.connect(signers.bob).release();
    const receipt = await tx.wait();
    const block = await ethers.provider.getBlock(receipt!.blockNumber);
    const ts = BigInt(block!.timestamp);

    // Check Alice's balance
    const encBal = await token.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);

    // Calculate expected: (100 * elapsed) / duration
    const elapsed = ts > start ? ts - start : 0n;
    const expected = elapsed >= duration ? 100n : (100n * elapsed) / duration;
    expect(clearBal).to.eq(Number(expected));

    await vesting.released();
  });

  it("reverts on invalid constructor config (zero address)", async function () {
    const [deployer, alice] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

    const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
    const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN")) as ExampleERC7984Token;
    const tokenAddr = await token.getAddress();

    const now = await time.latest();
    const nowBn = typeof now === "bigint" ? now : BigInt(now);
    const start = nowBn + 1n;

    const vestingFactory = (await ethers.getContractFactory(
      "ConfidentialVestingWallet",
    )) as ConfidentialVestingWallet__factory;

    await expect(
      vestingFactory.connect(deployer).deploy(ethers.ZeroAddress, alice.address, start, 1n),
    ).to.be.revertedWithCustomError(vestingFactory, "ZeroAddress");
    await expect(
      vestingFactory.connect(deployer).deploy(tokenAddr, ethers.ZeroAddress, start, 1n),
    ).to.be.revertedWithCustomError(vestingFactory, "ZeroAddress");
  });

  it("exposes configuration getters", async function () {
    const { signers, tokenAddr, vesting, start, duration } = await deployFixture();
    expect(await vesting.token()).to.eq(tokenAddr);
    expect(await vesting.owner()).to.eq(signers.deployer.address);
    expect(await vesting.beneficiary()).to.eq(signers.alice.address);
    expect(await vesting.start()).to.eq(start);
    expect(await vesting.duration()).to.eq(duration);
  });

  it("reverts on release before allocation is initialized", async function () {
    const { signers, vesting } = await deployFixture();
    await expect(vesting.connect(signers.bob).release()).to.be.revertedWithCustomError(
      vesting,
      "AllocationNotInitialized",
    );
  });

  it("should release all tokens after full duration", async function () {
    const { signers, token, tokenAddr, vesting, vestingAddr, start, duration } = await deployFixture();

    // Fund and initialize
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (await token.connect(signers.deployer).mint(vestingAddr, mintInput.handles[0], mintInput.inputProof)).wait();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await vesting.connect(signers.deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)
    ).wait();

    // Move past end of vesting
    await time.increaseTo(start + duration + 10n);

    // Release
    await (await vesting.connect(signers.bob).release()).wait();

    // Check Alice's balance - should be 100 (fully vested)
    const encBal = await token.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.eq(100);
  });

  it("should release nothing before start time", async function () {
    const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

    const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
    const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN")) as ExampleERC7984Token;
    const tokenAddr = await token.getAddress();

    // Set start time far in the future (1 hour from now)
    const now = await time.latest();
    const nowBn = typeof now === "bigint" ? now : BigInt(now);
    const futureStart = nowBn + 3600n; // 1 hour in the future
    const duration = 100n;

    const vestingFactory = (await ethers.getContractFactory(
      "ConfidentialVestingWallet",
    )) as ConfidentialVestingWallet__factory;
    const vesting = (await vestingFactory
      .connect(deployer)
      .deploy(tokenAddr, alice.address, futureStart, duration)) as ConfidentialVestingWallet;
    const vestingAddr = await vesting.getAddress();

    // Fund and initialize
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, deployer.address).add64(100).encrypt();
    await (await token.connect(deployer).mint(vestingAddr, mintInput.handles[0], mintInput.inputProof)).wait();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, deployer.address).add64(100).encrypt();
    await (await vesting.connect(deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)).wait();

    // Release before start time
    await (await vesting.connect(bob).release()).wait();

    // Check Alice's balance - should be 0
    const encBal = await token.confidentialBalanceOf(alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, alice);
    expect(clearBal).to.eq(0);
  });

  it("should handle multiple releases", async function () {
    const { signers, token, tokenAddr, vesting, vestingAddr, start, duration } = await deployFixture();

    // Fund and initialize
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (await token.connect(signers.deployer).mint(vestingAddr, mintInput.handles[0], mintInput.inputProof)).wait();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await vesting.connect(signers.deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)
    ).wait();

    // First release at 25%
    await time.increaseTo(start + duration / 4n);
    await (await vesting.connect(signers.bob).release()).wait();

    let encBal = await token.confidentialBalanceOf(signers.alice.address);
    let clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.be.gte(20); // ~25 tokens

    // Second release at 75%
    await time.increaseTo(start + (duration * 3n) / 4n);
    await (await vesting.connect(signers.bob).release()).wait();

    encBal = await token.confidentialBalanceOf(signers.alice.address);
    clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.be.gte(70); // ~75 tokens

    // Final release at 100%+
    await time.increaseTo(start + duration + 10n);
    await (await vesting.connect(signers.bob).release()).wait();

    encBal = await token.confidentialBalanceOf(signers.alice.address);
    clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, signers.alice);
    expect(clearBal).to.eq(100);
  });

  it("should reject initializeAllocation from non-owner", async function () {
    const { signers, vesting, vestingAddr } = await deployFixture();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, signers.alice.address).add64(100).encrypt();

    await expect(
      vesting.connect(signers.alice).initializeAllocation(allocInput.handles[0], allocInput.inputProof),
    ).to.be.revertedWithCustomError(vesting, "NotOwner");
  });

  it("reverts on initializing allocation twice", async function () {
    const { signers, vesting, vestingAddr } = await deployFixture();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await vesting.connect(signers.deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)
    ).wait();

    await expect(
      vesting.connect(signers.deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof),
    ).to.be.revertedWithCustomError(vesting, "AllocationAlreadyInitialized");
  });

  it("releases everything immediately when duration is zero", async function () {
    const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

    const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
    const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN")) as ExampleERC7984Token;
    const tokenAddr = await token.getAddress();

    const start = 0n;

    const vestingFactory = (await ethers.getContractFactory(
      "ConfidentialVestingWallet",
    )) as ConfidentialVestingWallet__factory;
    const vesting = (await vestingFactory
      .connect(deployer)
      .deploy(tokenAddr, alice.address, start, 0n)) as ConfidentialVestingWallet;
    const vestingAddr = await vesting.getAddress();

    const mintInput = await fhevm.createEncryptedInput(tokenAddr, deployer.address).add64(100).encrypt();
    await (await token.connect(deployer).mint(vestingAddr, mintInput.handles[0], mintInput.inputProof)).wait();

    const allocInput = await fhevm.createEncryptedInput(vestingAddr, deployer.address).add64(100).encrypt();
    await (await vesting.connect(deployer).initializeAllocation(allocInput.handles[0], allocInput.inputProof)).wait();

    await (await vesting.connect(bob).release()).wait();

    const encBal = await token.confidentialBalanceOf(alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encBal, tokenAddr, alice);
    expect(clearBal).to.eq(100);
  });
});
