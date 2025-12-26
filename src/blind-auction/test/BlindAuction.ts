/**
 * @title Blind Auction
 * @chapter blind-auction
 * @category ERC7984 (Confidential Tokens)
 * @repo blind-auction
 * @order 50
 * @description Sealed encrypted bids on-chain, public winner reveal, and confidential settlement.
 *
 * @doc Key Constraint
 * You cannot homomorphically select an `address`; select an encrypted winner identifier instead, then reveal it.
 */
import { FhevmType, HardhatFhevmRuntimeEnvironment } from "@fhevm/hardhat-plugin";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers as EthersT } from "ethers";
import { ethers } from "hardhat";
import * as hre from "hardhat";

import {
  ConfidentialBlindAuction,
  ConfidentialBlindAuction__factory,
  ExampleERC7984Token,
  ExampleERC7984Token__factory,
} from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
  carol: HardhatEthersSigner;
};

async function deployFixture(durationSeconds: number = 60) {
  const [deployer, alice, bob, carol] = (await ethers.getSigners()) as unknown as HardhatEthersSigner[];

  const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
  const token = (await tokenFactory.deploy("Confidential Bid Token", "cBID")) as ExampleERC7984Token;
  const tokenAddress = await token.getAddress();

  const latest = await ethers.provider.getBlock("latest");
  const start = BigInt(latest?.timestamp ?? Math.floor(Date.now() / 1000));
  const end = start + BigInt(durationSeconds);

  const auctionFactory = (await ethers.getContractFactory(
    "ConfidentialBlindAuction",
  )) as ConfidentialBlindAuction__factory;
  const auction = (await auctionFactory.deploy(tokenAddress, deployer.address, start, end)) as ConfidentialBlindAuction;
  const auctionAddress = await auction.getAddress();

  return {
    signers: { deployer, alice, bob, carol } satisfies Signers,
    token,
    tokenAddress,
    auction,
    auctionAddress,
    start: Number(start),
    end: Number(end),
  };
}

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

async function bid(
  token: ExampleERC7984Token,
  tokenAddress: string,
  bidder: HardhatEthersSigner,
  auctionAddress: string,
  amount: number,
) {
  const fhevm: HardhatFhevmRuntimeEnvironment = hre.fhevm;
  const encryptedInput = await fhevm.createEncryptedInput(tokenAddress, bidder.address).add64(amount).encrypt();
  await (
    await token
      .connect(bidder)
      [
        "confidentialTransferAndCall(address,bytes32,bytes,bytes)"
      ](auctionAddress, encryptedInput.handles[0], encryptedInput.inputProof, "0x")
  ).wait();
}

describe("BlindAuction", function () {
  before(async function () {
    if (!hre.fhevm.isMock) {
      throw new Error(`This hardhat test suite cannot run on Sepolia Testnet`);
    }
  });

  it("selects the highest encrypted bid and refunds losers", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await (await auction.connect(signers.bob).register()).wait();
    await (await auction.connect(signers.carol).register()).wait();

    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await mintTo(token, tokenAddress, signers.deployer, signers.bob.address, 100);
    await mintTo(token, tokenAddress, signers.deployer, signers.carol.address, 100);

    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);
    await bid(token, tokenAddress, signers.bob, auctionAddress, 42);
    await bid(token, tokenAddress, signers.carol, auctionAddress, 30);

    await time.increaseTo(end + 1);
    await (await auction.close()).wait();

    const encryptedWinnerId = await auction.encryptedWinnerId();
    const results = await hre.fhevm.publicDecrypt([encryptedWinnerId]);
    await (await auction.recordAndVerifyWinner(results.abiEncodedClearValues, results.decryptionProof)).wait();

    expect(await auction.winner()).to.eq(signers.bob.address);

    await (await auction.connect(signers.deployer).claimProceeds()).wait();

    await (await auction.connect(signers.alice).claimRefund()).wait();
    await (await auction.connect(signers.carol).claimRefund()).wait();

    const aliceBalEnc = await token.confidentialBalanceOf(signers.alice.address);
    const bobBalEnc = await token.confidentialBalanceOf(signers.bob.address);
    const carolBalEnc = await token.confidentialBalanceOf(signers.carol.address);
    const sellerBalEnc = await token.confidentialBalanceOf(signers.deployer.address);

    const aliceBal = await hre.fhevm.userDecryptEuint(FhevmType.euint64, aliceBalEnc, tokenAddress, signers.alice);
    const bobBal = await hre.fhevm.userDecryptEuint(FhevmType.euint64, bobBalEnc, tokenAddress, signers.bob);
    const carolBal = await hre.fhevm.userDecryptEuint(FhevmType.euint64, carolBalEnc, tokenAddress, signers.carol);
    const sellerBal = await hre.fhevm.userDecryptEuint(FhevmType.euint64, sellerBalEnc, tokenAddress, signers.deployer);

    expect(aliceBal).to.eq(100);
    expect(carolBal).to.eq(100);
    expect(bobBal).to.eq(100 - 42);
    expect(sellerBal).to.eq(42);
  });

  it("exposes view getters", async function () {
    const { signers, tokenAddress, auction, start, end } = await deployFixture(3600);

    expect(await auction.token()).to.eq(tokenAddress);
    expect(await auction.seller()).to.eq(signers.deployer.address);
    expect(await auction.start()).to.eq(BigInt(start));
    expect(await auction.end()).to.eq(BigInt(end));
    expect(await auction.isClosed()).to.eq(false);
    expect(await auction.encryptedWinnerId()).to.be.a("string");
    expect(await auction.encryptedHighestBid()).to.be.a("string");
    expect(await auction.winner()).to.eq(ethers.ZeroAddress);
  });

  it("reverts on invalid constructor config", async function () {
    const tokenFactory = (await ethers.getContractFactory("ExampleERC7984Token")) as ExampleERC7984Token__factory;
    const token = (await tokenFactory.deploy("Confidential Bid Token", "cBID")) as ExampleERC7984Token;
    const tokenAddress = await token.getAddress();

    const latest = await ethers.provider.getBlock("latest");
    const start = BigInt(latest?.timestamp ?? Math.floor(Date.now() / 1000));
    const end = start + 60n;

    const auctionFactory = (await ethers.getContractFactory(
      "ConfidentialBlindAuction",
    )) as ConfidentialBlindAuction__factory;

    await expect(
      auctionFactory.deploy(ethers.ZeroAddress, ethers.ZeroAddress, start, end),
    ).to.be.revertedWithCustomError(auctionFactory, "InvalidAuctionConfig");
    await expect(auctionFactory.deploy(tokenAddress, ethers.ZeroAddress, start, end)).to.be.revertedWithCustomError(
      auctionFactory,
      "InvalidAuctionConfig",
    );
    await expect(
      auctionFactory.deploy(tokenAddress, (await ethers.getSigners())[0].address, start, start),
    ).to.be.revertedWithCustomError(auctionFactory, "InvalidAuctionConfig");
  });

  it("reverts on registering twice", async function () {
    const { signers, auction } = await deployFixture(3600);
    await (await auction.connect(signers.alice).register()).wait();
    await expect(auction.connect(signers.alice).register()).to.be.revertedWithCustomError(auction, "AlreadyRegistered");
  });

  it("reverts on bidding without registration", async function () {
    const { signers, token, tokenAddress, auctionAddress } = await deployFixture(3600);

    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);

    await expect(bid(token, tokenAddress, signers.alice, auctionAddress, 10)).to.be.revertedWithCustomError(
      await ethers.getContractAt("ConfidentialBlindAuction", auctionAddress),
      "NotRegistered",
    );
  });

  it("reverts on bidding after the auction end time (AuctionNotOpen)", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(30);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);

    await time.increaseTo(end + 1);
    await expect(bid(token, tokenAddress, signers.alice, auctionAddress, 10)).to.be.revertedWithCustomError(
      auction,
      "AuctionNotOpen",
    );
  });

  it("reverts on bidding before the auction start time (AuctionNotOpen)", async function () {
    const { signers, token, tokenAddress } = await deployFixture(3600);

    const latest = await ethers.provider.getBlock("latest");
    const start = BigInt(latest?.timestamp ?? Math.floor(Date.now() / 1000)) + 3600n;
    const end = start + 3600n;

    const auctionFactory = (await ethers.getContractFactory(
      "ConfidentialBlindAuction",
    )) as ConfidentialBlindAuction__factory;
    const auction = (await auctionFactory.deploy(
      tokenAddress,
      signers.deployer.address,
      start,
      end,
    )) as ConfidentialBlindAuction;
    const auctionAddress = await auction.getAddress();

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);

    await expect(bid(token, tokenAddress, signers.alice, auctionAddress, 10)).to.be.revertedWithCustomError(
      auction,
      "AuctionNotOpen",
    );
  });

  it("reverts on double bid from the same bidder", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);

    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);
    await expect(bid(token, tokenAddress, signers.alice, auctionAddress, 11)).to.be.revertedWithCustomError(
      auction,
      "AlreadyBid",
    );
  });

  it("reverts on close before end time", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);

    await expect(auction.close()).to.be.revertedWithCustomError(auction, "AuctionNotClosed");
  });

  it("reverts on close when there are no bids", async function () {
    const { auction, end } = await deployFixture(60);
    await time.increaseTo(end + 1);
    await expect(auction.close()).to.be.revertedWithCustomError(auction, "NoBids");
  });

  it("reverts on close twice", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(60);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);

    await time.increaseTo(end + 1);
    await (await auction.close()).wait();

    await expect(auction.close()).to.be.revertedWithCustomError(auction, "AuctionAlreadyClosed");
  });

  it("reverts on bidding after close (AuctionAlreadyClosed)", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(60);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);

    await time.increaseTo(end + 1);
    await (await auction.close()).wait();

    await (await auction.connect(signers.bob).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.bob.address, 100);

    await expect(bid(token, tokenAddress, signers.bob, auctionAddress, 1)).to.be.revertedWithCustomError(
      auction,
      "AuctionAlreadyClosed",
    );
  });

  it("reverts when calling the transfer-and-call hook directly (NotToken)", async function () {
    const { signers, auction } = await deployFixture(3600);

    await expect(
      auction.onConfidentialTransferReceived(signers.alice.address, signers.alice.address, ethers.ZeroHash, "0x"),
    ).to.be.revertedWithCustomError(auction, "NotToken");
  });

  it("reverts when recording winner before close", async function () {
    const { auction } = await deployFixture(3600);
    await expect(auction.recordAndVerifyWinner("0x", "0x")).to.be.revertedWithCustomError(auction, "AuctionNotClosed");
  });

  it("reverts on recording winner twice", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);

    await time.increaseTo(end + 1);
    await (await auction.close()).wait();

    const encryptedWinnerId = await auction.encryptedWinnerId();
    const results = await hre.fhevm.publicDecrypt([encryptedWinnerId]);
    await (await auction.recordAndVerifyWinner(results.abiEncodedClearValues, results.decryptionProof)).wait();

    await expect(
      auction.recordAndVerifyWinner(results.abiEncodedClearValues, results.decryptionProof),
    ).to.be.revertedWithCustomError(auction, "WinnerAlreadyRecorded");
  });

  it("reverts on claiming proceeds as non-seller and when claiming twice", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);

    await time.increaseTo(end + 1);
    await (await auction.close()).wait();

    await expect(auction.connect(signers.alice).claimProceeds()).to.be.revertedWithCustomError(auction, "NotSeller");

    await (await auction.connect(signers.deployer).claimProceeds()).wait();
    await expect(auction.connect(signers.deployer).claimProceeds()).to.be.revertedWithCustomError(
      auction,
      "ProceedsAlreadyClaimed",
    );
  });

  it("reverts on claiming refund without having bid and on double refund claim", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await (await auction.connect(signers.bob).register()).wait();

    await mintTo(token, tokenAddress, signers.deployer, signers.bob.address, 100);
    await bid(token, tokenAddress, signers.bob, auctionAddress, 10);

    await time.increaseTo(end + 1);
    await (await auction.close()).wait();

    await expect(auction.connect(signers.alice).claimRefund()).to.be.revertedWithCustomError(auction, "NoBid");

    await (await auction.connect(signers.bob).claimRefund()).wait();
    await expect(auction.connect(signers.bob).claimRefund()).to.be.revertedWithCustomError(
      auction,
      "RefundAlreadyClaimed",
    );
  });

  it("reverts when recording winner with a forged proof", async function () {
    const { signers, token, tokenAddress, auction, auctionAddress, end } = await deployFixture(3600);

    await (await auction.connect(signers.alice).register()).wait();
    await mintTo(token, tokenAddress, signers.deployer, signers.alice.address, 100);
    await bid(token, tokenAddress, signers.alice, auctionAddress, 10);

    await time.increaseTo(end + 1);
    await (await auction.close()).wait();

    const encryptedWinnerId = await auction.encryptedWinnerId();
    const results = await hre.fhevm.publicDecrypt([encryptedWinnerId]);

    await expect(
      auction.recordAndVerifyWinner(results.abiEncodedClearValues, results.decryptionProof + "dead"),
    ).to.be.revertedWithCustomError(
      { interface: new EthersT.Interface(["error KMSInvalidSigner(address invalidSigner)"]) },
      "KMSInvalidSigner",
    );
  });
});
