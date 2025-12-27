import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers as EthersT } from "ethers";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import {
  ExampleERC7984Token,
  ExampleERC7984Token__factory,
  ExamplePaymentERC20,
  ExamplePaymentERC20__factory,
  SwapERC7984ToERC20,
  SwapERC7984ToERC20__factory,
} from "../types";

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const token = (await tokenFactory.connect(deployer).deploy("Confidential Token", "cTKN")) as ExampleERC7984Token;
  const tokenAddr = await token.getAddress();

  const payFactory = (await ethers.getContractFactory("ExamplePaymentERC20")) as ExamplePaymentERC20__factory;
  const pay = (await payFactory.connect(deployer).deploy()) as ExamplePaymentERC20;
  const payAddr = await pay.getAddress();

  const swapFactory = (await ethers.getContractFactory("SwapERC7984ToERC20")) as SwapERC7984ToERC20__factory;
  const swap = (await swapFactory.connect(deployer).deploy(tokenAddr, payAddr)) as SwapERC7984ToERC20;
  const swapAddr = await swap.getAddress();

  return { signers: { deployer, alice, bob }, token, tokenAddr, pay, payAddr, swap, swapAddr };
}

describe("Swap ERC7984 to ERC20", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should expose swap configuration", async function () {
    const { tokenAddr, payAddr, swap } = await deployFixture();

    expect(await swap.tokenIn()).to.eq(tokenAddr);
    expect(await swap.tokenOut()).to.eq(payAddr);
  });

  it("should validate callback token and swap ids, and restrict mints", async function () {
    const { signers, token, pay, swap } = await deployFixture();

    expect(await token.owner()).to.eq(signers.deployer.address);
    expect(await pay.owner()).to.eq(signers.deployer.address);

    await expect(
      token.connect(signers.alice).mint(signers.alice.address, ethers.ZeroHash, "0x"),
    ).to.be.revertedWithCustomError(token, "NotOwner");
    await expect(pay.connect(signers.alice).mint(signers.alice.address, 1)).to.be.revertedWithCustomError(
      pay,
      "NotOwner",
    );

    await expect(swap.connect(signers.alice).finalizeSwap(1, "0x", "0x")).to.be.revertedWithCustomError(
      swap,
      "InvalidSwapId",
    );

    await expect(
      swap
        .connect(signers.alice)
        .onConfidentialTransferReceived(signers.alice.address, signers.alice.address, ethers.ZeroHash, "0x"),
    )
      .to.be.revertedWithCustomError(swap, "InvalidToken")
      .withArgs(signers.alice.address);
  });

  it("should implement minimal ERC20 semantics (ExampleERC20 via payment token)", async function () {
    const { signers, pay } = await deployFixture();

    await (await pay.connect(signers.deployer).mint(signers.alice.address, 100)).wait();
    expect(await pay.totalSupply()).to.eq(100);
    expect(await pay.balanceOf(signers.alice.address)).to.eq(100);
    expect(await pay.name()).to.eq("Example Payment Token");
    expect(await pay.symbol()).to.eq("PAY");
    expect(await pay.decimals()).to.eq(6);

    await expect(pay.connect(signers.alice).approve(ethers.ZeroAddress, 1)).to.be.revertedWithCustomError(
      pay,
      "ERC20ZeroAddress",
    );
    await (await pay.connect(signers.alice).approve(signers.bob.address, 10)).wait();
    await (await pay.connect(signers.bob).transferFrom(signers.alice.address, signers.bob.address, 6)).wait();
    expect(await pay.balanceOf(signers.bob.address)).to.eq(6);
    expect(await pay.allowance(signers.alice.address, signers.bob.address)).to.eq(4);

    await expect(
      pay.connect(signers.bob).transferFrom(signers.alice.address, signers.bob.address, 10),
    ).to.be.revertedWithCustomError(pay, "ERC20InsufficientAllowance");

    await (await pay.connect(signers.bob).burnFrom(signers.alice.address, 1)).wait();
    expect(await pay.totalSupply()).to.eq(99);
    expect(await pay.allowance(signers.alice.address, signers.bob.address)).to.eq(3);

    await expect(pay.connect(signers.bob).burnFrom(signers.alice.address, 10)).to.be.revertedWithCustomError(
      pay,
      "ERC20InsufficientAllowance",
    );
    await expect(pay.connect(signers.bob).burnFrom(ethers.ZeroAddress, 0)).to.be.revertedWithCustomError(
      pay,
      "ERC20ZeroAddress",
    );

    await expect(pay.connect(signers.bob).transfer(ethers.ZeroAddress, 1)).to.be.revertedWithCustomError(
      pay,
      "ERC20ZeroAddress",
    );
    await expect(pay.connect(signers.bob).transfer(signers.alice.address, 100)).to.be.revertedWithCustomError(
      pay,
      "ERC20InsufficientBalance",
    );

    await expect(
      pay.connect(signers.bob).transferFrom(ethers.ZeroAddress, signers.bob.address, 0),
    ).to.be.revertedWithCustomError(pay, "ERC20ZeroAddress");

    await expect(pay.connect(signers.deployer).mint(ethers.ZeroAddress, 1)).to.be.revertedWithCustomError(
      pay,
      "ERC20ZeroAddress",
    );

    await (await pay.connect(signers.bob).burn(1)).wait();
    expect(await pay.totalSupply()).to.eq(98);
    expect(await pay.balanceOf(signers.bob.address)).to.eq(5);

    await expect(pay.connect(signers.bob).burn(100)).to.be.revertedWithCustomError(pay, "ERC20InsufficientBalance");
  });

  it("should swap ERC7984 to ERC20 (request + finalize)", async function () {
    const { signers, token, tokenAddr, pay, swap, swapAddr } = await deployFixture();

    // Mint 100 cTKN to Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();

    // Fund swap contract with PAY tokens
    await (await pay.connect(signers.deployer).mint(swapAddr, 1_000)).wait();

    // Step 1: Alice requests swap by transferring 7 cTKN to swap contract
    const enc7 = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(7).encrypt();
    await (
      await token
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc7.handles[0], enc7.inputProof, "0x")
    ).wait();

    // Check pending swap
    const [swapUser, swapEncryptedAmount] = await swap.pendingSwap(1);
    expect(swapUser).to.eq(signers.alice.address);

    // Step 2: Finalize with public decryption proof
    const publicDecryptResults = await fhevm.publicDecrypt([swapEncryptedAmount]);
    await (
      await swap
        .connect(signers.alice)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof)
    ).wait();

    // Check Alice received 7 PAY tokens
    expect(await pay.balanceOf(signers.alice.address)).to.eq(7);
  });

  it("should reject swap with invalid decryption proof", async function () {
    const { signers, token, tokenAddr, pay, swap, swapAddr } = await deployFixture();

    // Mint and request swap
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();
    await (await pay.connect(signers.deployer).mint(swapAddr, 1_000)).wait();

    const enc7 = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(7).encrypt();
    await (
      await token
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc7.handles[0], enc7.inputProof, "0x")
    ).wait();

    const [, swapEncryptedAmount] = await swap.pendingSwap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([swapEncryptedAmount]);

    // Tamper with the proof
    await expect(
      swap
        .connect(signers.alice)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof + "dead"),
    ).to.be.revertedWithCustomError(
      { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
      "KMSInvalidSigner",
    );
  });

  it("should reject finalize from non-owner", async function () {
    const { signers, token, tokenAddr, pay, swap, swapAddr } = await deployFixture();

    // Mint and request swap as Alice
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();
    await (await pay.connect(signers.deployer).mint(swapAddr, 1_000)).wait();

    const enc7 = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(7).encrypt();
    await (
      await token
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc7.handles[0], enc7.inputProof, "0x")
    ).wait();

    const [, swapEncryptedAmount] = await swap.pendingSwap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([swapEncryptedAmount]);

    // Bob tries to finalize Alice's swap (should fail)
    await expect(
      swap
        .connect(signers.bob)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(swap, "NotSwapOwner");
  });

  it("should reject double finalize", async function () {
    const { signers, token, tokenAddr, pay, swap, swapAddr } = await deployFixture();

    // Mint and request swap
    const mintInput = await fhevm.createEncryptedInput(tokenAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await token.connect(signers.deployer).mint(signers.alice.address, mintInput.handles[0], mintInput.inputProof)
    ).wait();
    await (await pay.connect(signers.deployer).mint(swapAddr, 1_000)).wait();

    const enc7 = await fhevm.createEncryptedInput(tokenAddr, signers.alice.address).add64(7).encrypt();
    await (
      await token
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc7.handles[0], enc7.inputProof, "0x")
    ).wait();

    const [, swapEncryptedAmount] = await swap.pendingSwap(1);
    const publicDecryptResults = await fhevm.publicDecrypt([swapEncryptedAmount]);

    // First finalize succeeds
    await (
      await swap
        .connect(signers.alice)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof)
    ).wait();

    // Second finalize should fail
    await expect(
      swap
        .connect(signers.alice)
        .finalizeSwap(1, publicDecryptResults.abiEncodedClearValues, publicDecryptResults.decryptionProof),
    ).to.be.revertedWithCustomError(swap, "SwapAlreadyFinalized");
  });
});
