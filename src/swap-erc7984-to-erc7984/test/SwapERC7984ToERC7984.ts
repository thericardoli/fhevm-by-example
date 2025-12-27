import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import * as hre from "hardhat";

import {
  ExampleERC7984Token,
  ExampleERC7984Token__factory,
  SwapERC7984ToERC7984,
  SwapERC7984ToERC7984__factory,
} from "../types";

async function deployFixture() {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const tokenA = (await tokenFactory.connect(deployer).deploy("Confidential Token A", "cTKA")) as ExampleERC7984Token;
  const tokenB = (await tokenFactory.connect(deployer).deploy("Confidential Token B", "cTKB")) as ExampleERC7984Token;

  const tokenAAddr = await tokenA.getAddress();
  const tokenBAddr = await tokenB.getAddress();

  const swapFactory = (await ethers.getContractFactory("SwapERC7984ToERC7984")) as SwapERC7984ToERC7984__factory;
  const swap = (await swapFactory.connect(deployer).deploy(tokenAAddr, tokenBAddr)) as SwapERC7984ToERC7984;
  const swapAddr = await swap.getAddress();

  return { signers: { deployer, alice, bob }, tokenA, tokenAAddr, tokenB, tokenBAddr, swap, swapAddr };
}

describe("Swap ERC7984 to ERC7984", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("should expose swap configuration and restrict mint", async function () {
    const { signers, tokenA, tokenAAddr, tokenBAddr, swap } = await deployFixture();

    expect(await swap.tokenIn()).to.eq(tokenAAddr);
    expect(await swap.tokenOut()).to.eq(tokenBAddr);
    expect(await tokenA.owner()).to.eq(signers.deployer.address);

    await expect(
      tokenA.connect(signers.alice).mint(signers.alice.address, ethers.ZeroHash, "0x"),
    ).to.be.revertedWithCustomError(tokenA, "NotOwner");
  });

  it("should swap ERC7984 to ERC7984 (1:1, atomic, no decryption)", async function () {
    const { signers, tokenA, tokenAAddr, tokenB, tokenBAddr, swapAddr } = await deployFixture();

    // Mint 100 Token A to Alice
    const mintInputA = await fhevm.createEncryptedInput(tokenAAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await tokenA.connect(signers.deployer).mint(signers.alice.address, mintInputA.handles[0], mintInputA.inputProof)
    ).wait();

    // Fund swap contract with 100 Token B
    const mintInputB = await fhevm.createEncryptedInput(tokenBAddr, signers.deployer.address).add64(100).encrypt();
    await (await tokenB.connect(signers.deployer).mint(swapAddr, mintInputB.handles[0], mintInputB.inputProof)).wait();

    // Alice swaps 3 Token A for Token B
    const enc3 = await fhevm.createEncryptedInput(tokenAAddr, signers.alice.address).add64(3).encrypt();
    await (
      await tokenA
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc3.handles[0], enc3.inputProof, "0x")
    ).wait();

    // Check Alice's Token A balance (100 - 3 = 97)
    const aBalEnc = await tokenA.confidentialBalanceOf(signers.alice.address);
    const aBal = await fhevm.userDecryptEuint(FhevmType.euint64, aBalEnc, tokenAAddr, signers.alice);
    expect(aBal).to.eq(97);

    // Check Alice's Token B balance (0 + 3 = 3)
    const bBalEnc = await tokenB.confidentialBalanceOf(signers.alice.address);
    const bBal = await fhevm.userDecryptEuint(FhevmType.euint64, bBalEnc, tokenBAddr, signers.alice);
    expect(bBal).to.eq(3);
  });

  it("should handle multiple swaps", async function () {
    const { signers, tokenA, tokenAAddr, tokenB, tokenBAddr, swapAddr } = await deployFixture();

    // Mint 100 Token A to Alice
    const mintInputA = await fhevm.createEncryptedInput(tokenAAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await tokenA.connect(signers.deployer).mint(signers.alice.address, mintInputA.handles[0], mintInputA.inputProof)
    ).wait();

    // Fund swap contract with 100 Token B
    const mintInputB = await fhevm.createEncryptedInput(tokenBAddr, signers.deployer.address).add64(100).encrypt();
    await (await tokenB.connect(signers.deployer).mint(swapAddr, mintInputB.handles[0], mintInputB.inputProof)).wait();

    // Swap 10
    const enc10 = await fhevm.createEncryptedInput(tokenAAddr, signers.alice.address).add64(10).encrypt();
    await (
      await tokenA
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc10.handles[0], enc10.inputProof, "0x")
    ).wait();

    // Swap 20 more
    const enc20 = await fhevm.createEncryptedInput(tokenAAddr, signers.alice.address).add64(20).encrypt();
    await (
      await tokenA
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc20.handles[0], enc20.inputProof, "0x")
    ).wait();

    // Check Alice's Token A balance (100 - 10 - 20 = 70)
    const aBalEnc = await tokenA.confidentialBalanceOf(signers.alice.address);
    const aBal = await fhevm.userDecryptEuint(FhevmType.euint64, aBalEnc, tokenAAddr, signers.alice);
    expect(aBal).to.eq(70);

    // Check Alice's Token B balance (0 + 10 + 20 = 30)
    const bBalEnc = await tokenB.confidentialBalanceOf(signers.alice.address);
    const bBal = await fhevm.userDecryptEuint(FhevmType.euint64, bBalEnc, tokenBAddr, signers.alice);
    expect(bBal).to.eq(30);
  });

  it("should reject swap from wrong token", async function () {
    const { signers, tokenB, tokenBAddr, swap, swapAddr } = await deployFixture();

    // Mint Token B to Alice (instead of Token A)
    const mintInputB = await fhevm.createEncryptedInput(tokenBAddr, signers.deployer.address).add64(100).encrypt();
    await (
      await tokenB.connect(signers.deployer).mint(signers.alice.address, mintInputB.handles[0], mintInputB.inputProof)
    ).wait();

    // Fund swap with Token B
    const fundB = await fhevm.createEncryptedInput(tokenBAddr, signers.deployer.address).add64(100).encrypt();
    await (await tokenB.connect(signers.deployer).mint(swapAddr, fundB.handles[0], fundB.inputProof)).wait();

    // Alice tries to swap Token B (but swap expects Token A)
    const enc5 = await fhevm.createEncryptedInput(tokenBAddr, signers.alice.address).add64(5).encrypt();

    await expect(
      tokenB
        .connect(signers.alice)
        ["confidentialTransferAndCall(address,bytes32,bytes,bytes)"](swapAddr, enc5.handles[0], enc5.inputProof, "0x"),
    )
      .to.be.revertedWithCustomError(swap, "InvalidToken")
      .withArgs(tokenBAddr);
  });
});
