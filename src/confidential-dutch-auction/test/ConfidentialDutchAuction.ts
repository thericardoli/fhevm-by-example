/**
 * @title Confidential Dutch Auction
 * @chapter confidential-dutch-auction
 * @category ERC7984 (Confidential Tokens)
 * @repo confidential-dutch-auction
 * @order 60
 * @description Time-based Dutch auction: price decreases over time while payments/amounts remain encrypted.
 *
 * @doc Core idea
 * Keep pricing public (clear) and settlement private (encrypted): fill = min(amountIn / price, remainingOut).
 */
import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers as EthersT } from "ethers";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import {
  ConfidentialDutchAuction,
  ConfidentialDutchAuction__factory,
  ExampleERC7984Token,
  ExampleERC7984Token__factory,
} from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function mintTo(
  token: ExampleERC7984Token,
  tokenAddress: string,
  minter: HardhatEthersSigner,
  to: string,
  amount: number,
) {
  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
  const encryptedInput = await fhevm.createEncryptedInput(tokenAddress, minter.address).add64(amount).encrypt();
  await (await token.connect(minter).mint(to, encryptedInput.handles[0], encryptedInput.inputProof)).wait();
}

async function buy(
  tokenIn: ExampleERC7984Token,
  tokenInAddress: string,
  buyer: HardhatEthersSigner,
  auction: ConfidentialDutchAuction,
  auctionAddress: string,
  amountIn: number,
) {
  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
  const encryptedInput = await fhevm.createEncryptedInput(tokenInAddress, buyer.address).add64(amountIn).encrypt();
  const receipt = await (
    await tokenIn
      .connect(buyer)
      [
        "confidentialTransferAndCall(address,bytes32,bytes,bytes)"
      ](auctionAddress, encryptedInput.handles[0], encryptedInput.inputProof, "0x")
  ).wait();

  if (!receipt) {
    throw new Error("Missing transaction receipt");
  }

  const events = await auction.queryFilter(
    auction.filters.Bought(buyer.address),
    receipt.blockNumber,
    receipt.blockNumber,
  );
  if (events.length !== 1) {
    throw new Error(`Expected exactly 1 Bought event, got ${events.length}`);
  }
  return Number(events[0].args.price);
}

async function increaseToAtLeast(targetTimestamp: number) {
  const latest = await time.latest();
  if (latest < targetTimestamp) {
    await time.increaseTo(targetTimestamp);
  }
}

async function deployFixture(options?: {
  durationSeconds?: number;
  startPrice?: number;
  endPrice?: number;
  inventoryOut?: number;
}) {
  const [deployer, alice, bob] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const tokenIn = (await tokenFactory.deploy("Confidential Payment Token", "cIN")) as ExampleERC7984Token;
  const tokenOut = (await tokenFactory.deploy("Confidential Sold Token", "cOUT")) as ExampleERC7984Token;
  const tokenInAddress = await tokenIn.getAddress();
  const tokenOutAddress = await tokenOut.getAddress();

  const latest = await ethers.provider.getBlock("latest");
  const start = BigInt(latest?.timestamp ?? Math.floor(Date.now() / 1000));
  const durationSeconds = BigInt(options?.durationSeconds ?? 3600);
  const end = start + durationSeconds;

  const startPrice = BigInt(options?.startPrice ?? 10);
  const endPrice = BigInt(options?.endPrice ?? 2);

  const auctionFactory = (await ethers.getContractFactory(
    "ConfidentialDutchAuction",
  )) as ConfidentialDutchAuction__factory;
  const auction = (await auctionFactory.deploy(
    tokenInAddress,
    tokenOutAddress,
    deployer.address,
    start,
    end,
    startPrice,
    endPrice,
  )) as ConfidentialDutchAuction;
  const auctionAddress = await auction.getAddress();

  const inventoryOut = options?.inventoryOut ?? 1000;
  await mintTo(tokenOut, tokenOutAddress, deployer, auctionAddress, inventoryOut);

  return {
    signers: { deployer, alice, bob } satisfies Signers,
    tokenIn,
    tokenInAddress,
    tokenOut,
    tokenOutAddress,
    auction,
    auctionAddress,
    start: Number(start),
    end: Number(end),
  };
}

describe("ConfidentialDutchAuction", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("gives later buyers more tokenOut for the same tokenIn amount (price decreases over time)", async function () {
    const { signers, tokenIn, tokenInAddress, tokenOut, tokenOutAddress, auction, auctionAddress, start, end } =
      await deployFixture({ startPrice: 10, endPrice: 2, durationSeconds: 3600, inventoryOut: 1000 });

    await mintTo(tokenIn, tokenInAddress, signers.deployer, signers.alice.address, 100);
    await mintTo(tokenIn, tokenInAddress, signers.deployer, signers.bob.address, 100);

    await increaseToAtLeast(start + 1);
    const priceEarly = await buy(tokenIn, tokenInAddress, signers.alice, auction, auctionAddress, 20);

    await increaseToAtLeast(end - 2);
    const priceLate = await buy(tokenIn, tokenInAddress, signers.bob, auction, auctionAddress, 20);

    expect(priceLate).to.be.lessThan(priceEarly);

    const aliceOutEnc = await tokenOut.confidentialBalanceOf(signers.alice.address);
    const bobOutEnc = await tokenOut.confidentialBalanceOf(signers.bob.address);

    const aliceOut = await hre.fhevm.userDecryptEuint(FhevmType.euint64, aliceOutEnc, tokenOutAddress, signers.alice);
    const bobOut = await hre.fhevm.userDecryptEuint(FhevmType.euint64, bobOutEnc, tokenOutAddress, signers.bob);

    expect(aliceOut).to.eq(Math.floor(20 / priceEarly));
    expect(bobOut).to.eq(Math.floor(20 / priceLate));
    expect(bobOut).to.be.greaterThan(aliceOut);
  });

  it("exposes configuration getters and price clamping", async function () {
    const { signers, tokenInAddress, tokenOutAddress, auction, start, end } = await deployFixture({
      startPrice: 10,
      endPrice: 2,
      durationSeconds: 3600,
      inventoryOut: 1000,
    });

    expect(await auction.tokenIn()).to.eq(tokenInAddress);
    expect(await auction.tokenOut()).to.eq(tokenOutAddress);
    expect(await auction.seller()).to.eq(signers.deployer.address);
    expect(await auction.start()).to.eq(BigInt(start));
    expect(await auction.end()).to.eq(BigInt(end));
    expect(await auction.startPrice()).to.eq(10n);
    expect(await auction.endPrice()).to.eq(2n);
    expect(await auction.isClosed()).to.eq(false);

    await increaseToAtLeast(start);
    expect(await auction.currentPrice()).to.eq(10n);

    await increaseToAtLeast(end - 1);
    expect(await auction.currentPrice()).to.eq(2n);
  });

  it("reverts on invalid constructor config", async function () {
    const [deployer] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

    const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
    const tokenIn = (await tokenFactory.deploy("Confidential Payment Token", "cIN")) as ExampleERC7984Token;
    const tokenOut = (await tokenFactory.deploy("Confidential Sold Token", "cOUT")) as ExampleERC7984Token;
    const tokenInAddress = await tokenIn.getAddress();
    const tokenOutAddress = await tokenOut.getAddress();

    const latest = await ethers.provider.getBlock("latest");
    const start = BigInt(latest?.timestamp ?? Math.floor(Date.now() / 1000));
    const end = start + 10n;

    const factory = (await ethers.getContractFactory("ConfidentialDutchAuction")) as ConfidentialDutchAuction__factory;

    const cases: Array<[string, string, string, string, bigint, bigint, bigint, bigint]> = [
      ["zero tokenIn", ethers.ZeroAddress, tokenOutAddress, deployer.address, start, end, 10n, 2n],
      ["zero tokenOut", tokenInAddress, ethers.ZeroAddress, deployer.address, start, end, 10n, 2n],
      ["zero seller", tokenInAddress, tokenOutAddress, ethers.ZeroAddress, start, end, 10n, 2n],
      ["end < start", tokenInAddress, tokenOutAddress, deployer.address, start, start - 1n, 10n, 2n],
      ["end == start", tokenInAddress, tokenOutAddress, deployer.address, start, start, 10n, 2n],
      ["startPrice < endPrice", tokenInAddress, tokenOutAddress, deployer.address, start, end, 1n, 2n],
      ["endPrice == 0", tokenInAddress, tokenOutAddress, deployer.address, start, end, 10n, 0n],
    ];

    for (const [label, tIn, tOut, seller, s, e, sp, ep] of cases) {
      await expect(factory.deploy(tIn, tOut, seller, s, e, sp, ep), label).to.be.revertedWithCustomError(
        factory,
        "InvalidAuctionConfig",
      );
    }
  });

  it("enforces inventory caps with partial fill + encrypted refund", async function () {
    const { signers, tokenIn, tokenInAddress, tokenOut, tokenOutAddress, auction, auctionAddress, start } =
      await deployFixture({
        startPrice: 2,
        endPrice: 2,
        durationSeconds: 3600,
        inventoryOut: 5,
      });

    await mintTo(tokenIn, tokenInAddress, signers.deployer, signers.alice.address, 50);

    await increaseToAtLeast(start + 1);
    await buy(tokenIn, tokenInAddress, signers.alice, auction, auctionAddress, 50);

    const aliceOutEnc = await tokenOut.confidentialBalanceOf(signers.alice.address);
    const aliceInEnc = await tokenIn.confidentialBalanceOf(signers.alice.address);

    const aliceOut = await hre.fhevm.userDecryptEuint(FhevmType.euint64, aliceOutEnc, tokenOutAddress, signers.alice);
    const aliceIn = await hre.fhevm.userDecryptEuint(FhevmType.euint64, aliceInEnc, tokenInAddress, signers.alice);

    expect(aliceOut).to.eq(5);
    expect(aliceIn).to.eq(40); // spent 10 at price=2 for 5 out, refunded 40
  });

  it("closes, records remaining inventory, and seller claims proceeds", async function () {
    const { signers, tokenIn, tokenInAddress, tokenOut, tokenOutAddress, auction, auctionAddress, start, end } =
      await deployFixture({
        startPrice: 2,
        endPrice: 2,
        durationSeconds: 3600,
        inventoryOut: 10,
      });

    await mintTo(tokenIn, tokenInAddress, signers.deployer, signers.alice.address, 100);

    await increaseToAtLeast(start + 1);
    await buy(tokenIn, tokenInAddress, signers.alice, auction, auctionAddress, 11);

    const aliceOutEnc = await tokenOut.confidentialBalanceOf(signers.alice.address);
    const aliceInEnc = await tokenIn.confidentialBalanceOf(signers.alice.address);

    const aliceOut = await hre.fhevm.userDecryptEuint(FhevmType.euint64, aliceOutEnc, tokenOutAddress, signers.alice);
    const aliceIn = await hre.fhevm.userDecryptEuint(FhevmType.euint64, aliceInEnc, tokenInAddress, signers.alice);

    expect(aliceOut).to.eq(5);
    expect(aliceIn).to.eq(90); // spent 10, refunded 1

    await increaseToAtLeast(end + 1);

    await expect(auction.connect(signers.alice).claimProceeds()).to.be.revertedWithCustomError(auction, "NotSeller");
    await expect(auction.recordAndVerifyRemainingOut("0x", "0x")).to.be.revertedWithCustomError(
      auction,
      "AuctionNotClosed",
    );

    await (await auction.close()).wait();
    expect(await auction.isClosed()).to.eq(true);

    await expect(auction.close()).to.be.revertedWithCustomError(auction, "AuctionAlreadyClosed");

    const encRemaining = await auction.encryptedRemainingOutAtClose();
    const results = await hre.fhevm.publicDecrypt([encRemaining]);

    const decoded = EthersT.AbiCoder.defaultAbiCoder().decode(["uint64"], results.abiEncodedClearValues)[0] as bigint;
    expect(decoded).to.eq(5n);

    await (await auction.recordAndVerifyRemainingOut(results.abiEncodedClearValues, results.decryptionProof)).wait();
    expect(await auction.remainingOutRecorded()).to.eq(5n);

    await expect(
      auction.recordAndVerifyRemainingOut(results.abiEncodedClearValues, results.decryptionProof),
    ).to.be.revertedWithCustomError(auction, "RemainingAlreadyRecorded");

    await (await auction.claimProceeds()).wait();

    const sellerBalEnc = await tokenIn.confidentialBalanceOf(signers.deployer.address);
    const sellerBal = await hre.fhevm.userDecryptEuint(
      FhevmType.euint64,
      sellerBalEnc,
      tokenInAddress,
      signers.deployer,
    );
    expect(sellerBal).to.eq(10);

    await expect(auction.claimProceeds()).to.be.revertedWithCustomError(auction, "ProceedsAlreadyClaimed");

    // After close, buying should revert as already closed.
    await expect(buy(tokenIn, tokenInAddress, signers.alice, auction, auctionAddress, 1)).to.be.revertedWithCustomError(
      auction,
      "AuctionAlreadyClosed",
    );
  });

  it("reverts on buy outside the auction window", async function () {
    const { signers, tokenIn, tokenInAddress, auction, auctionAddress, end } = await deployFixture({
      startPrice: 10,
      endPrice: 2,
      durationSeconds: 3600,
      inventoryOut: 1000,
    });

    await mintTo(tokenIn, tokenInAddress, signers.deployer, signers.alice.address, 100);

    await increaseToAtLeast(end + 1);
    await expect(
      buy(tokenIn, tokenInAddress, signers.alice, auction, auctionAddress, 10),
    ).to.be.revertedWithCustomError(auction, "AuctionNotOpen");
  });

  it("reverts when the wrong token calls the transfer-and-call hook (illustrative failure)", async function () {
    const { signers, tokenOut, tokenOutAddress, auction, auctionAddress } = await deployFixture({
      startPrice: 10,
      endPrice: 2,
      durationSeconds: 3600,
      inventoryOut: 1000,
    });

    await mintTo(tokenOut, tokenOutAddress, signers.deployer, signers.alice.address, 1);

    const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
    const encryptedInput = await fhevm.createEncryptedInput(tokenOutAddress, signers.alice.address).add64(1).encrypt();

    await expect(
      tokenOut
        .connect(signers.alice)
        [
          "confidentialTransferAndCall(address,bytes32,bytes,bytes)"
        ](auctionAddress, encryptedInput.handles[0], encryptedInput.inputProof, "0x"),
    ).to.be.revertedWithCustomError(auction, "NotTokenIn");
  });

  it("reverts when recording remaining inventory with a forged proof", async function () {
    const { signers, tokenIn, tokenInAddress, auction, auctionAddress, start, end } = await deployFixture({
      startPrice: 2,
      endPrice: 2,
      durationSeconds: 3600,
      inventoryOut: 10,
    });

    await mintTo(tokenIn, tokenInAddress, signers.deployer, signers.alice.address, 10);
    await increaseToAtLeast(start + 1);
    await buy(tokenIn, tokenInAddress, signers.alice, auction, auctionAddress, 2);

    await increaseToAtLeast(end + 1);
    await (await auction.close()).wait();

    const encRemaining = await auction.encryptedRemainingOutAtClose();
    const results = await hre.fhevm.publicDecrypt([encRemaining]);

    await expect(
      auction.recordAndVerifyRemainingOut(results.abiEncodedClearValues, results.decryptionProof + "dead"),
    ).to.be.revertedWithCustomError(
      { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
      "KMSInvalidSigner",
    );
  });
});
