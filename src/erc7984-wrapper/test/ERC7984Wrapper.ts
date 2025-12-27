import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import {
  ERC20ToERC7984Wrapper,
  ERC20ToERC7984Wrapper__factory,
  ExampleERC20Token,
  ExampleERC20Token__factory,
  MockERC20Behavior,
  MockERC20Behavior__factory,
} from "../types";

const TOKEN_DECIMALS = 18;

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC20Token")) as ExampleERC20Token__factory;
  const token = (await tokenFactory
    .connect(deployer)
    .deploy("Example ERC20", "TKN", TOKEN_DECIMALS)) as ExampleERC20Token;
  const tokenAddr = await token.getAddress();

  const wrapperFactory = (await ethers.getContractFactory("ERC20ToERC7984Wrapper")) as ERC20ToERC7984Wrapper__factory;
  const wrapper = (await wrapperFactory
    .connect(deployer)
    .deploy(tokenAddr, "Confidential Wrapped TKN", "cwTKN")) as ERC20ToERC7984Wrapper;
  const wrapperAddr = await wrapper.getAddress();

  return { signers: { deployer, alice, bob }, token, tokenAddr, wrapper, wrapperAddr };
}

describe("ERC20 to ERC7984 Wrapper", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should wrap ERC20 into a confidential ERC7984 balance (single-step)", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const hundred = ethers.parseUnits("100", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, hundred)).wait();

    const ten = ethers.parseUnits("10", TOKEN_DECIMALS);
    await (await token.connect(signers.alice).approve(wrapperAddr, ten)).wait();
    await (await wrapper.connect(signers.alice).wrap(ten)).wait();

    expect(await token.balanceOf(wrapperAddr)).to.eq(ten);

    const encryptedBal = await wrapper.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBal, wrapperAddr, signers.alice);

    const rate: bigint = await wrapper.rate();
    expect(clearBal).to.eq(ten / rate);
  });

  it("should unwrap back to ERC20 (2-step: request + finalize)", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const hundred = ethers.parseUnits("100", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, hundred)).wait();

    const ten = ethers.parseUnits("10", TOKEN_DECIMALS);
    await (await token.connect(signers.alice).approve(wrapperAddr, ten)).wait();
    await (await wrapper.connect(signers.alice).wrap(ten)).wait();

    const rate: bigint = await wrapper.rate();
    const underlyingUnwrap = ethers.parseUnits("4", TOKEN_DECIMALS);
    const wrappedUnwrap = underlyingUnwrap / rate;

    const unwrapInput = await fhevm
      .createEncryptedInput(wrapperAddr, signers.alice.address)
      .add64(Number(wrappedUnwrap))
      .encrypt();

    await (await wrapper.connect(signers.alice).requestUnwrap(unwrapInput.handles[0], unwrapInput.inputProof)).wait();

    const [, encryptedAmount] = await wrapper.pendingUnwrap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([encryptedAmount]);
    await (
      await wrapper
        .connect(signers.alice)
        .finalizeUnwrap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof)
    ).wait();

    expect(await token.balanceOf(wrapperAddr)).to.eq(ten - underlyingUnwrap);
    expect(await token.balanceOf(signers.alice.address)).to.eq(hundred - ten + underlyingUnwrap);

    const encryptedBal = await wrapper.confidentialBalanceOf(signers.alice.address);
    const clearBal = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedBal, wrapperAddr, signers.alice);
    expect(clearBal).to.eq((ten - underlyingUnwrap) / rate);
  });

  it("should reject finalize unwrap from non-owner", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const hundred = ethers.parseUnits("100", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, hundred)).wait();

    const ten = ethers.parseUnits("10", TOKEN_DECIMALS);
    await (await token.connect(signers.alice).approve(wrapperAddr, ten)).wait();
    await (await wrapper.connect(signers.alice).wrap(ten)).wait();

    const rate: bigint = await wrapper.rate();
    const underlyingUnwrap = ethers.parseUnits("4", TOKEN_DECIMALS);
    const wrappedUnwrap = underlyingUnwrap / rate;

    const unwrapInput = await fhevm
      .createEncryptedInput(wrapperAddr, signers.alice.address)
      .add64(Number(wrappedUnwrap))
      .encrypt();

    await (await wrapper.connect(signers.alice).requestUnwrap(unwrapInput.handles[0], unwrapInput.inputProof)).wait();

    const [, encryptedAmount] = await wrapper.pendingUnwrap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([encryptedAmount]);

    await expect(
      wrapper
        .connect(signers.bob)
        .finalizeUnwrap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(wrapper, "NotUnwrapOwner");
  });

  it("should reject double finalize unwrap", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const hundred = ethers.parseUnits("100", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, hundred)).wait();

    const ten = ethers.parseUnits("10", TOKEN_DECIMALS);
    await (await token.connect(signers.alice).approve(wrapperAddr, ten)).wait();
    await (await wrapper.connect(signers.alice).wrap(ten)).wait();

    const rate: bigint = await wrapper.rate();
    const underlyingUnwrap = ethers.parseUnits("4", TOKEN_DECIMALS);
    const wrappedUnwrap = underlyingUnwrap / rate;

    const unwrapInput = await fhevm
      .createEncryptedInput(wrapperAddr, signers.alice.address)
      .add64(Number(wrappedUnwrap))
      .encrypt();

    await (await wrapper.connect(signers.alice).requestUnwrap(unwrapInput.handles[0], unwrapInput.inputProof)).wait();

    const [, encryptedAmount] = await wrapper.pendingUnwrap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([encryptedAmount]);

    await (
      await wrapper
        .connect(signers.alice)
        .finalizeUnwrap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof)
    ).wait();

    await expect(
      wrapper
        .connect(signers.alice)
        .finalizeUnwrap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(wrapper, "UnwrapAlreadyFinalized");
  });

  it("should reject wrap amounts not divisible by rate", async function () {
    const { signers, token, wrapper, wrapperAddr } = await deployFixture();

    const one = ethers.parseUnits("1", TOKEN_DECIMALS);
    await (await token.connect(signers.deployer).mint(signers.alice.address, one + 1n)).wait();
    await (await token.connect(signers.alice).approve(wrapperAddr, one + 1n)).wait();

    await expect(wrapper.connect(signers.alice).wrap(one + 1n)).to.be.revertedWithCustomError(
      wrapper,
      "InvalidUnderlyingAmount",
    );
  });

  it("should expose wrapper config", async function () {
    const { tokenAddr, wrapper } = await deployFixture();

    expect(await wrapper.underlying()).to.eq(tokenAddr);

    const rate = await wrapper.rate();
    expect(rate).to.eq(10n ** BigInt(TOKEN_DECIMALS - 6));
  });

  it("should implement minimal ERC20 semantics (ExampleERC20)", async function () {
    const { signers, token } = await deployFixture();

    expect(await token.owner()).to.eq(signers.deployer.address);

    await expect(token.connect(signers.alice).mint(signers.alice.address, 1)).to.be.revertedWithCustomError(
      token,
      "NotOwner",
    );

    await (await token.connect(signers.deployer).mint(signers.alice.address, 100)).wait();
    expect(await token.totalSupply()).to.eq(100);
    expect(await token.balanceOf(signers.alice.address)).to.eq(100);
    expect(await token.name()).to.eq("Example ERC20");
    expect(await token.symbol()).to.eq("TKN");
    expect(await token.decimals()).to.eq(TOKEN_DECIMALS);

    await expect(token.connect(signers.alice).approve(ethers.ZeroAddress, 1)).to.be.revertedWithCustomError(
      token,
      "ERC20ZeroAddress",
    );
    await (await token.connect(signers.alice).approve(signers.bob.address, 10)).wait();
    expect(await token.allowance(signers.alice.address, signers.bob.address)).to.eq(10);

    await (await token.connect(signers.bob).transferFrom(signers.alice.address, signers.bob.address, 6)).wait();
    expect(await token.balanceOf(signers.alice.address)).to.eq(94);
    expect(await token.balanceOf(signers.bob.address)).to.eq(6);
    expect(await token.allowance(signers.alice.address, signers.bob.address)).to.eq(4);

    await expect(
      token.connect(signers.bob).transferFrom(signers.alice.address, signers.bob.address, 10),
    ).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");

    await expect(
      token.connect(signers.bob).transferFrom(ethers.ZeroAddress, signers.bob.address, 0),
    ).to.be.revertedWithCustomError(token, "ERC20ZeroAddress");

    await (await token.connect(signers.bob).burnFrom(signers.alice.address, 1)).wait();
    expect(await token.totalSupply()).to.eq(99);
    expect(await token.balanceOf(signers.alice.address)).to.eq(93);
    expect(await token.allowance(signers.alice.address, signers.bob.address)).to.eq(3);

    await expect(token.connect(signers.bob).burnFrom(signers.alice.address, 10)).to.be.revertedWithCustomError(
      token,
      "ERC20InsufficientAllowance",
    );
    await expect(token.connect(signers.bob).burnFrom(ethers.ZeroAddress, 0)).to.be.revertedWithCustomError(
      token,
      "ERC20ZeroAddress",
    );

    await expect(token.connect(signers.alice).transfer(ethers.ZeroAddress, 1)).to.be.revertedWithCustomError(
      token,
      "ERC20ZeroAddress",
    );
    await expect(token.connect(signers.bob).transfer(signers.alice.address, 100)).to.be.revertedWithCustomError(
      token,
      "ERC20InsufficientBalance",
    );

    await expect(token.connect(signers.deployer).mint(ethers.ZeroAddress, 1)).to.be.revertedWithCustomError(
      token,
      "ERC20ZeroAddress",
    );

    await (await token.connect(signers.bob).burn(1)).wait();
    expect(await token.totalSupply()).to.eq(98);
    expect(await token.balanceOf(signers.bob.address)).to.eq(5);

    await expect(token.connect(signers.bob).burn(100)).to.be.revertedWithCustomError(token, "ERC20InsufficientBalance");
  });

  it("should reject wrapper deployment with <6 decimals underlying", async function () {
    const [deployer] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

    const tokenFactory = (await ethers.getContractFactory("ExampleERC20Token")) as ExampleERC20Token__factory;
    const token = (await tokenFactory.connect(deployer).deploy("Low Decimals Token", "LOW", 5)) as ExampleERC20Token;

    const wrapperFactory = (await ethers.getContractFactory("ERC20ToERC7984Wrapper")) as ERC20ToERC7984Wrapper__factory;
    await expect(
      wrapperFactory.connect(deployer).deploy(await token.getAddress(), "cwLOW", "cwLOW"),
    ).to.be.revertedWithCustomError(wrapperFactory, "UnsupportedUnderlyingDecimals");
  });

  it("should reject wrap when wrapped amount exceeds uint64 max", async function () {
    const { signers, wrapper } = await deployFixture();

    const rate = await wrapper.rate();
    const u64Max = (1n << 64n) - 1n;
    const tooLargeUnderlying = (u64Max + 1n) * rate;

    await expect(wrapper.connect(signers.alice).wrap(tooLargeUnderlying)).to.be.revertedWithCustomError(
      wrapper,
      "AmountTooLarge",
    );
  });

  it("should reject finalize for an unknown unwrap id", async function () {
    const { signers, wrapper } = await deployFixture();
    await expect(wrapper.connect(signers.alice).finalizeUnwrap(1, "0x", "0x")).to.be.revertedWithCustomError(
      wrapper,
      "InvalidUnwrapId",
    );
  });

  it("should revert when underlying transferFrom returns false", async function () {
    const [deployer, alice] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

    const mockFactory = (await ethers.getContractFactory("MockERC20Behavior")) as MockERC20Behavior__factory;
    const mock = (await mockFactory.connect(deployer).deploy(18, false, true)) as MockERC20Behavior;
    await mock.balanceOf(alice.address);

    const wrapperFactory = (await ethers.getContractFactory("ERC20ToERC7984Wrapper")) as ERC20ToERC7984Wrapper__factory;
    const wrapper = (await wrapperFactory
      .connect(deployer)
      .deploy(await mock.getAddress(), "Confidential Wrapped Mock", "cwMOCK")) as ERC20ToERC7984Wrapper;

    const rate = await wrapper.rate();
    await expect(wrapper.connect(alice).wrap(rate)).to.be.revertedWithCustomError(wrapper, "ERC20TransferFailed");
  });

  it("should revert when underlying transfer returns false during finalize", async function () {
    const { signers } = await deployFixture();

    const mockFactory = (await ethers.getContractFactory("MockERC20Behavior")) as MockERC20Behavior__factory;
    const mock = (await mockFactory.connect(signers.deployer).deploy(18, true, false)) as MockERC20Behavior;
    await mock.balanceOf(signers.alice.address);

    const wrapperFactory = (await ethers.getContractFactory("ERC20ToERC7984Wrapper")) as ERC20ToERC7984Wrapper__factory;
    const wrapper = (await wrapperFactory
      .connect(signers.deployer)
      .deploy(await mock.getAddress(), "Confidential Wrapped Mock", "cwMOCK")) as ERC20ToERC7984Wrapper;
    const wrapperAddr = await wrapper.getAddress();

    const rate: bigint = await wrapper.rate();
    await (await wrapper.connect(signers.alice).wrap(rate)).wait();

    const unwrapInput = await fhevm.createEncryptedInput(wrapperAddr, signers.alice.address).add64(1).encrypt();
    await (await wrapper.connect(signers.alice).requestUnwrap(unwrapInput.handles[0], unwrapInput.inputProof)).wait();

    const [, encryptedAmount] = await wrapper.pendingUnwrap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([encryptedAmount]);

    await expect(
      wrapper
        .connect(signers.alice)
        .finalizeUnwrap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(wrapper, "ERC20TransferFailed");
  });
});
